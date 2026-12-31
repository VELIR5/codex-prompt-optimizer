import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, readFile, writeFile, rm, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  parsePack,
  validatePack,
  MAX_PACK_BYTES,
  compareTemplates,
  fieldsFor,
  renderFields,
  inspectChange,
  releasePlan,
} from '../src/pack.mjs';
import { run } from '../scripts/team.mjs';
import { readState, update, describe, readPack } from '../scripts/team-store.mjs';
import { loadTemplate } from '../scripts/optimize-cli.mjs';
import { optimizePrompt, matchTemplate } from '../src/optimizer.mjs';

const file = fileURLToPath(new URL('../packs/engineering.json', import.meta.url));
const service = fileURLToPath(new URL('../packs/service.json', import.meta.url));
const { pack, sha256 } = await readPack(file);
const sample = { file, sha256 };

test('local instruction corruption is detected independently of the original file digest', async (t) => {
  const dir = await fixture(t);
  await update(dir, 'apply', sample);
  const path = join(dir, 'team-state.json');
  const state = JSON.parse(await readFile(path, 'utf8'));
  state.current.pack.templates[0].instruction += ' unexpected change';
  await writeFile(path, JSON.stringify(state));
  await assert.rejects(readState(dir), /verified backup/);
});

test('only named fields expand once, including after Unicode, with bounded input', () => {
  const instruction = '✨🚀 {{field:项目}} {{id}} {{field:项目}}';
  assert.equal(fieldsFor(instruction).length, 2);
  assert.equal(
    renderFields(instruction, new Map([['项目', '$&{{field:other}}']])),
    '✨🚀 $&{{field:other}} {{id}} $&{{field:other}}',
  );
  assert.throws(() => renderFields(instruction, new Map()));
  assert.throws(() => fieldsFor('{{field:}}'));
  assert.throws(() => fieldsFor(Array.from({ length: 7 }, (_, i) => '{{field:v' + i + '}}').join(' ')));
});
const fixture = async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'lens 中文 '));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
};
test('both packs validate, exercise two languages and produce a deployment digest', async () => {
  for (const path of [file, service]) {
    const result = await run(['validate', path, '--cases', path.replace('.json', '.cases.json')]);
    assert.equal(result.cases.length, result.templates * 2);
    assert.match(result.sha256, /^[a-f0-9]{64}$/);
    assert.ok(result.templates >= 3);
  }
});
test('failed acceptance reports only IDs and does not match against the supplied draft', async (t) => {
  const dir = await fixture(t);
  const cases = join(dir, 'cases.json');
  await writeFile(
    cases,
    JSON.stringify([
      {
        id: 'sample-1',
        language: 'zh',
        template: 'triage',
        draft: 'secret draft',
        includes: ['secret'],
      },
    ]),
  );
  await assert.rejects(
    run(['validate', file, '--cases', cases]),
    (e) => e.message === 'Failed cases: sample-1',
  );
});
test('approved deployment can select a template before first launch', async (t) => {
  const dir = await fixture(t);
  const args = ['apply', file, '--dir', dir, '--sha256', sha256, '--activate'];
  await assert.rejects(run([...args, 'invalid']), /Unknown template/);
  assert.deepEqual(await readdir(dir), []);
  await run([...args, 'triage']);
  assert.equal((await loadTemplate(join(dir, 'templates.json'))).name, 'team/triage');
  assert.equal((await run([...args, 'triage'])).change, 'unchanged');
});
test('rejects malformed packs before any installation', () => {
  for (const value of [
    null,
    {},
    [],
    { ...pack, format: 'wrong' },
    { ...pack, version: '1.2' },
    { ...pack, templates: [] },
    { ...pack, templates: Array(51).fill(pack.templates[0]) },
    { ...pack, code: 'bad' },
    { ...pack, id: 'constructor' },
    { ...pack, templates: [pack.templates[0], pack.templates[0]] },
  ])
    assert.throws(() => validatePack(value));
  for (const change of [
    { id: '../file' },
    { id: '__proto__' },
    { name: '\t' },
    { name: 'foo\u202ebar' },
    { nameEn: 2 },
    { instruction: ' ' },
    { instruction: 'a'.repeat(4001) },
    { instructionEn: '\0' },
    { action: 'run' },
  ]) {
    assert.throws(() => validatePack({ ...pack, templates: [{ ...pack.templates[0], ...change }] }));
  }
  assert.throws(() => parsePack('!'.repeat(MAX_PACK_BYTES + 1)));
  assert.throws(
    () => parsePack('{ private contents'),
    (e) => !e.message.includes('private'),
  );
  assert.deepEqual(parsePack('\ufeff' + JSON.stringify(pack)), pack);
});
test('review does not write settings, mismatched checksums fail closed', async (t) => {
  const dir = await fixture(t);
  const info = await run(['preview', file, '--dir', dir]);
  assert.equal(info.change, 'install');
  assert.equal(info.rows[0].after.id, 'triage');
  await assert.rejects(update(dir, 'apply', { file }), /sha256/);
  await assert.rejects(update(dir, 'apply', { file, sha256: 'wrong' }), /checksum/);
  assert.deepEqual(await readdir(dir), []);
});
test('replaying a stale preview cannot overwrite local changes', async (t) => {
  const dir = await fixture(t);
  const { revision } = await update(dir, 'preview', { file });
  await update(dir, 'language', { language: 'en' });
  await assert.rejects(update(dir, 'apply', { ...sample, revision }), /changed/);
  assert.equal((await readState(dir)).current.language, 'en');
});
test('team templates are opt-in, survive restart and roll back as one snapshot', async (t) => {
  const dir = await fixture(t);
  const config = join(dir, 'templates.json');
  const personal = '{"activeTemplate":"personal","templates":{"personal":"Keep me"}}';
  await writeFile(config, personal);
  await run(['apply', file, '--dir', dir, '--sha256', sha256]);
  assert.equal((await loadTemplate(config)).instruction, 'Keep me');
  await run(['select', 'team/triage', '--dir', dir]);
  await run(['language', 'en', '--dir', dir]);
  const active = await loadTemplate(config);
  assert.match(optimizePrompt('draft', active.template, active), /reproducible failure/);
  const replacement = { file: service, sha256: (await readPack(service)).sha256 };
  await assert.rejects(update(dir, 'apply', replacement), /replace/);
  await update(dir, 'apply', { ...replacement, replace: true });
  assert.equal((await loadTemplate(config)).instruction, 'Keep me');
  const status = await describe(dir, config);
  assert.equal(status.previous.id, 'engineering');
  assert.equal(status.current.id, 'service');
  assert.ok(!JSON.stringify(status).includes('Keep me'));
  await update(dir, 'rollback');
  assert.deepEqual(await loadTemplate(config), active);
  await assert.rejects(update(dir, 'rollback'), /previous/);
  assert.equal(await readFile(config, 'utf8'), personal);
});
test('same version is idempotent, changed content requires a higher numeric version', async (t) => {
  const dir = await fixture(t);
  await update(dir, 'apply', sample);
  const original = await readState(dir);
  assert.equal((await update(dir, 'apply', sample)).change, 'unchanged');
  assert.deepEqual(await readState(dir), original);
  assert.throws(() => inspectChange(pack, { ...pack, name: 'different' }), /newer/);
  assert.throws(() => inspectChange(pack, { ...pack, version: '0.9.9' }), /newer/);
  assert.equal(inspectChange({ ...pack, version: '1.9.9' }, { ...pack, version: '1.10.0' }), 'upgrade');
  const altered = {
    ...pack,
    templates: [
      pack.templates[0],
      { ...pack.templates[1], name: 'changed' },
      { ...pack.templates[2], id: 'new' },
    ],
  };
  assert.deepEqual(
    compareTemplates(pack, altered).map((r) => r.change),
    ['same', 'changed', 'added', 'removed', 'removed'],
  );
});
test('concurrent deployments from the same revision cannot both win', async (t) => {
  const dir = await fixture(t);
  const changes = await Promise.allSettled(
    ['en', 'zh'].map((language) => update(dir, 'language', { language, revision: 'empty' })),
  );
  assert.equal(changes.filter((c) => c.status === 'fulfilled').length, 1);
  assert.deepEqual(await readdir(dir), ['team-state.json']);
});
test('unreadable state is never silently replaced, invalid selection leaves state alone', async (t) => {
  const dir = await fixture(t);
  await assert.rejects(update(dir, 'select', { template: 'team/missing' }));
  await assert.rejects(update(dir, 'language', { language: 'xxx' }));
  const target = join(dir, 'team-state.json');
  await writeFile(target, 'broken');
  await assert.rejects(update(dir, 'apply', sample), /restore/);
  assert.equal(await readFile(target, 'utf8'), 'broken');
});
test('auto routing preserves scope, whitespace and placeholders and avoids nesting', () => {
  for (const [text, key] of [
    ['只给方案，如何实现登录', 'plan'],
    ['排查登录失败', 'debug'],
    ['写单元测试', 'test'],
    ['润色这段话', 'writing'],
    ['Review this code', 'review'],
    ['Explain this', 'explain'],
    ['Build a game', 'coding'],
    ['hello\nfix login', 'task'],
  ]) {
    assert.equal(matchTemplate(text), key);
    const input = text + '\n    {{id}}  ';
    const optimized = optimizePrompt(input, 'auto');
    assert.ok(optimized.endsWith(input));
    assert.equal(optimizePrompt(optimized, 'review', { language: 'en' }), optimized);
  }
});
test('CLI rejects accidental or extra arguments', async () => {
  await assert.rejects(run(['status']), /dir/);
  await assert.rejects(run(['validate', file, '--extra', 'x']));
  await assert.rejects(run(['validate', file, '--dir', 'a', '--dir', 'b']));
});

test('re-serialized content refreshes the receipt and preserves selection and rollback', async (t) => {
  const dir = await fixture(t);
  await update(dir, 'apply', { ...sample, activate: 'change' });
  const path = join(dir, 'compact.json');
  await writeFile(path, JSON.stringify(pack));
  const next = await update(dir, 'preview', { file: path });
  assert.equal(next.change, 'refresh');
  assert.notEqual(next.sha256, sha256);
  const saved = await update(dir, 'apply', { file: path, sha256: next.sha256, revision: next.revision });
  assert.equal(saved.current.sha256, next.sha256);
  assert.equal(saved.current.selected, 'team/change');
  assert.equal((await update(dir, 'rollback')).current.selected, null);
});

test('release suggestions use numeric version order and handle exhausted components', () => {
  for (const [version, suggested] of [
    ['1.2.9', '1.2.10'],
    ['1.2.999999', '1.3.0'],
    ['999999.999999.999999', null],
  ]) {
    const before = { ...pack, version };
    const plan = releasePlan(before, { ...before, name: 'Renamed' });
    assert.ok(plan.needsVersion);
    assert.equal(plan.suggested, suggested);
    if (suggested) assert.equal(inspectChange(before, { ...before, version: suggested }), 'upgrade');
  }
});
test('a failed field case stops deployment and never prints the example or the field value', async (t) => {
  const dir = await fixture(t);
  const path = join(dir, 'pack.json');
  await writeFile(
    path,
    JSON.stringify({
      ...pack,
      templates: [{ id: 'demo', name: 'Test', instruction: 'For {{field:id}}' }],
    }),
  );
  const value = 'not-for-logs';
  const cases = join(dir, 'cases.json');
  const example = {
    id: 'filled',
    template: 'demo',
    language: 'zh',
    fields: { id: value },
    draft: 'sample draft',
    includes: ['missing'],
  };
  await writeFile(cases, JSON.stringify([example]));
  const args = [
    'apply',
    path,
    '--sha256',
    (await readPack(path)).sha256,
    '--dir',
    dir,
    '--cases',
    cases,
  ];
  await assert.rejects(run(args), (e) => e.message === 'Failed cases: filled');
  assert.equal((await readState(dir)).revision, 'empty');
  await writeFile(
    cases,
    JSON.stringify([{ ...example, includes: ['For ' + value], excludes: ['{{field:id}}'] }]),
  );
  assert.equal((await run(args)).change, 'install');
  assert.ok(!(await readFile(join(dir, 'team-state.json'), 'utf8')).includes(value));
});
