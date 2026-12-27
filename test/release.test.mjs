import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, access, readdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { parse } from 'yaml';
const text = (path) => readFile(path, 'utf8');

test('team intake has a privacy notice, fixed choices and explicit acknowledgement', async () => {
  const names = new Set();
  for (const file of ['bug.yml', 'team.yml']) {
    const schema = parse(await text('.github/ISSUE_TEMPLATE/' + file));
    assert.ok(schema.name && schema.description && schema.title && !names.has(schema.name));
    names.add(schema.name);
    const ids = new Set();
    const labels = new Set();
    assert.ok(schema.body.length > 1);
    for (const item of schema.body) {
      if (item.type === 'markdown') {
        if (file === 'team.yml') assert.match(item.attributes.value, /public.*\n[\s\S]*公开/u);
        continue;
      }
      assert.match(item.id, /^[a-z0-9_-]+$/);
      assert.ok(item.attributes.label && !ids.has(item.id) && !labels.has(item.attributes.label));
      ids.add(item.id);
      labels.add(item.attributes.label);
      if (file !== 'team.yml') continue;
      assert.ok(['dropdown', 'checkboxes'].includes(item.type));
      const options = item.attributes.options;
      assert.ok(options.length > 0);
      if (item.type === 'dropdown') {
        assert.ok(item.validations.required);
        assert.ok(options.every((value) => typeof value === 'string' && value.trim()));
        assert.equal(options.length, new Set(options).size);
      } else assert.ok(options.every((option) => option.required && option.label));
    }
    if (file === 'team.yml')
      assert.deepEqual([...ids], ['service', 'workflow', 'scale', 'channel', 'language', 'public']);
  }
});

test('localized readmes link to shipped assets and to the team inquiry, local documentation resolves', async () => {
  const version = JSON.parse(await text('package.json')).version;
  const workflow = parse(await text('.github/workflows/release.yml'));
  const command = workflow.jobs.publish.steps.at(-1).run;
  const assets = [...command.matchAll(/output\/dist\/([\w.-]+)/g)].map((m) => m[1]);
  assert.equal(assets.length, 4);
  assert.ok((await text('RELEASE.md')).includes(version));
  assert.ok((await text('src/panel.html')).includes(version));
  const files = [
    'README.md',
    'README.zh-CN.md',
    'PRIVACY.md',
    'SECURITY.md',
    'CONTRIBUTING.md',
    ...(await readdir('docs')).filter((name) => name.endsWith('.md')).map((name) => 'docs/' + name),
  ];
  for (const file of files) {
    const content = await text(file);
    if (file.startsWith('README')) {
      for (const asset of assets) assert.ok(content.includes('releases/latest/download/' + asset));
      assert.ok(content.includes('issues/new?template=team.yml'));
    }
    for (const [, href] of content.matchAll(/\]\(([^)\s]+)\)/g)) {
      if (!/^https?:\/\//.test(href) && !href.startsWith('#'))
        await access(join(dirname(file), href.split('#')[0]));
    }
  }
});
