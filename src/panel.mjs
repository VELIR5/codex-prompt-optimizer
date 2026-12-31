import { optimizePrompt, TEMPLATES, matchTemplate } from './optimizer.mjs';
import {
  PACK_FORMAT,
  MAX_PACK_BYTES,
  parsePack,
  validatePack,
  serializePack,
  fieldsFor,
  renderFields,
  releasePlan,
} from './pack.mjs';
import { messages } from './messages.mjs';
import engineering from '../packs/engineering.json' with { type: 'json' };
import service from '../packs/service.json' with { type: 'json' };
import engineeringCases from '../packs/engineering.cases.json' with { type: 'json' };
import serviceCases from '../packs/service.cases.json' with { type: 'json' };
import { evaluateCases, MAX_CASE_BYTES } from './cases.mjs';

const $ = (id) => document.getElementById(id);
const draft = $('input');
const output = $('output');
function read(key) {
  try {
    return localStorage.getItem('prompt-lens-' + key);
  } catch {
    return null;
  }
}
function save(key, value) {
  try {
    localStorage.setItem('prompt-lens-' + key, value);
  } catch {
    /* Optional. */
  }
}
let lang = read('language') === 'en' ? 'en' : 'zh';
const t = (key) => messages[lang][key];
let active = Object.hasOwn(TEMPLATES, read('template')) ? read('template') : 'task';
let revision = 0;
let dirty = false;
let editing = 0;
let baseline = null;
let pending = null;
let readTicket = 0;
let removed = null;
let report = null;
let checkTicket = 0;
const newEntry = (n) => ({ id: 'template-' + n, name: t('entryDefault') + ' ' + n, instruction: '' });
const newPack = () => ({
  format: PACK_FORMAT,
  id: 'my-team',
  name: t('packDefault'),
  version: '1.0.0',
  templates: [newEntry(1)],
});
let pack = newPack();
let team = null;
const displayName = (entry) => (lang === 'en' && entry.nameEn) || entry.name;
const builtIn = (key) => (lang === 'en' ? TEMPLATES[key].en : TEMPLATES[key].label);
const builtInGuide = (key) => (lang === 'en' ? TEMPLATES[key].promptEn : TEMPLATES[key].prompt);
function teamTemplate() {
  return team?.templates.find((e) => 'team/' + e.id === active);
}
const variables = new Map();
function fieldInputs(entry, instruction) {
  const container = $('variables');
  const key = entry ? active : '';
  if (container.dataset.key === key) return;
  variables.clear();
  container.dataset.key = key;
  container.replaceChildren();
  if (entry)
    for (const { name } of fieldsFor(instruction)) {
      if (variables.has(name)) continue;
      const label = document.createElement('label');
      label.textContent = name;
      const input = document.createElement('input');
      input.maxLength = 160;
      input.autocomplete = 'off';
      input.oninput = reset;
      variables.set(name, input);
      label.append(input);
      container.append(label);
    }
  container.hidden = !variables.size;
}
function reset() {
  revision++;
  $('result').hidden = true;
  $('feedback').textContent = '';
  output.replaceChildren();
  $('count').textContent = draft.value.length + t('characters');
  $('sample').hidden = !!draft.value;
  const entry = teamTemplate();
  $('selection').textContent = entry ? displayName(entry) : builtIn(active);
  $('guide').textContent = entry
    ? (lang === 'en' && entry.instructionEn) || entry.instruction
    : active === 'auto'
      ? t('auto')
      : builtInGuide(active);
  fieldInputs(entry, $('guide').textContent);
  $('clear-draft').hidden = !draft.value && ![...variables.values()].some((el) => el.value);
}
function run() {
  reset();
  if (!draft.value.trim()) {
    draft.focus();
    $('feedback').textContent = t('empty');
    return;
  }
  const entry = teamTemplate();
  const values = new Map();
  for (const [name, input] of variables) {
    if (!input.value.trim()) {
      input.focus();
      $('feedback').textContent = t('missing');
      return;
    }
    values.set(name, input.value);
  }
  const value = optimizePrompt(draft.value, active, {
    language: lang,
    instruction: entry && renderFields($('guide').textContent, values),
  });
  if (active === 'auto') $('selection').textContent = builtIn(matchTemplate(draft.value));
  const extra = value.slice(0, value.length - draft.value.length);
  if (extra) {
    const mark = document.createElement('mark');
    mark.textContent = extra;
    output.append(mark);
  }
  output.append(document.createTextNode(draft.value));
  $('guide').textContent = extra ? t('added') : t('wrapped');
  $('result').hidden = false;
}
function choice(text, selected, listener) {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = 'choice';
  el.textContent = text;
  el.setAttribute('aria-pressed', String(selected));
  el.addEventListener('click', listener);
  return el;
}
function library() {
  const container = $('library');
  container.replaceChildren();
  const q = $('search').value.toLowerCase().trim();
  $('clear-search').hidden = !q;
  function group(label, items) {
    const matches = items.filter((parts) => parts.join(' ').toLowerCase().includes(q));
    if (!matches.length) return;
    const title = document.createElement('small');
    title.textContent = label;
    container.append(title);
    for (const [key, name] of matches) {
      const button = choice(name, key === active, () => {
        active = key;
        if (!teamTemplate()) save('template', key);
        const rendered = !$('result').hidden;
        library();
        document.querySelector('#library [aria-pressed=true]')?.focus({ preventScroll: true });
        if (rendered) run();
        else reset();
      });
      container.append(button);
    }
  }
  if (team)
    group(
      team.name,
      team.templates.map((e) => ['team/' + e.id, displayName(e), e.name, e.nameEn]),
    );
  group(
    t('builtin'),
    Object.keys(TEMPLATES).map((key) => [key, builtIn(key), TEMPLATES[key].label, TEMPLATES[key].en]),
  );
  if (!container.childElementCount) container.textContent = t('none');
}
function screen(name) {
  for (const id of ['lab', 'packs']) {
    $(id).hidden = id !== name;
    $(id === 'lab' ? 'lab-nav' : 'pack-nav').setAttribute('aria-pressed', String(id === name));
  }
}
function renderLanguage() {
  document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN';
  $('team-link').href =
    'https://github.com/VELIR5/codex-prompt-optimizer/blob/master/docs/' +
    (lang === 'zh' ? 'TEAMS.zh-CN.md' : 'TEAMS.md');
  document.querySelectorAll('[data-t]').forEach((el) => {
    el.textContent = t(el.dataset.t);
  });
  document.querySelectorAll('[data-placeholder]').forEach((el) => {
    el.placeholder = t(el.dataset.placeholder);
  });
  $('lang').textContent = lang === 'en' ? '简体中文' : 'English';
  $('pack-status').textContent = pending ? t('exported') : t('tip') + ' ' + t('private');
  library();
  showList();
  showChanges();
  showReport();
  // Only carry values across languages for exactly matching field names.
  const oldValues = new Map([...variables].map(([name, el]) => [name, el.value]));
  delete $('variables').dataset.key;
  const rendered = !$('result').hidden;
  reset();
  for (const [name, el] of variables) el.value = oldValues.get(name) ?? '';
  if (rendered) run();
  else reset();
}
async function copy() {
  const id = ++revision;
  try {
    await navigator.clipboard.writeText(output.textContent);
    if (revision === id) $('feedback').textContent = t('copied');
  } catch {
    if (revision !== id) return;
    const range = document.createRange();
    range.selectNodeContents(output);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    $('feedback').textContent = t('copyFailed');
  }
}
$('copy').onclick = copy;
$('optimize').onclick = run;
$('sample').onclick = () => {
  draft.value = t('demo');
  reset();
  draft.focus();
};
$('search').oninput = library;
$('clear-search').onclick = () => {
  $('search').value = '';
  library();
  $('search').focus();
};
$('clear-draft').onclick = () => {
  if (!window.confirm(t('clearAsk'))) return;
  draft.value = '';
  for (const el of variables.values()) el.value = '';
  reset();
  draft.focus();
};
$('back').onclick = () => {
  reset();
  draft.focus();
};
$('lab-nav').onclick = () => screen('lab');
$('pack-nav').onclick = () => screen('packs');
$('lang').onclick = () => {
  lang = lang === 'en' ? 'zh' : 'en';
  save('language', lang);
  renderLanguage();
};
draft.oninput = () => {
  if (!draft.value) for (const el of variables.values()) el.value = '';
  reset();
};
$('lab').onkeydown = (e) => {
  if (!e.isComposing && (e.ctrlKey || e.metaKey) && e.key === 'Enter') {
    e.preventDefault();
    run();
  }
};

const packFields = { 'pack-name': 'name', 'pack-id': 'id', version: 'version' };
const templateFields = {
  name: 'name',
  key: 'id',
  instruction: 'instruction',
  'name-en': 'nameEn',
  'instruction-en': 'instructionEn',
};
function showList() {
  $('pack-items').replaceChildren(
    ...pack.templates.map((entry, i) =>
      choice(displayName(entry) || entry.id || '…', editing === i, () => {
        editing = i;
        showEditor();
      }),
    ),
  );
  $('remove').disabled = pack.templates.length === 1;
}
function showEditor() {
  for (const [id, key] of Object.entries(packFields)) $(id).value = pack[key];
  for (const [id, key] of Object.entries(templateFields))
    $(id).value = pack.templates[editing][key] || '';
  $('translation').open = !!(pack.templates[editing].nameEn || pack.templates[editing].instructionEn);
  showList();
}
function showChanges() {
  $('dirty').hidden = !dirty;
  $('download').hidden = !pending;
  $('undo-remove').hidden = !removed;
  $('version-warning').hidden = true;
  $('changes').hidden = true;
  $('change-list').replaceChildren();
  if (!baseline || !dirty) return;
  let valid;
  try {
    valid = validatePack(pack);
  } catch {
    return;
  }
  const plan = releasePlan(baseline, valid);
  $('version-warning').hidden = !plan.needsVersion;
  $('bump').hidden = !plan.suggested;
  $('bump').textContent = t('bump') + ' ' + (plan.suggested || '');
  $('changes').hidden = !plan.changes.length;
  $('changes-label').textContent = t('changes') + ' · ' + plan.changes.length;
  if (!$('changes').open) return;
  for (const { change, before, after } of plan.changes) {
    const section = document.createElement('section');
    const label = document.createElement('strong');
    label.textContent = t(change === 'added' ? 'created' : change) + ' · ' + (after || before).id;
    section.append(label);
    for (const [key, item] of [
      ['before', before],
      ['after', after],
    ]) {
      if (!item) continue;
      const block = document.createElement('pre');
      block.textContent = [t(key) + ' · ' + item.name, item.instruction, item.nameEn, item.instructionEn]
        .filter(Boolean)
        .join('\n');
      section.append(block);
    }
    $('change-list').append(section);
  }
}
$('changes').ontoggle = showChanges;
$('bump').onclick = () => {
  const plan = releasePlan(baseline, validatePack(pack));
  if (!plan.suggested) return;
  pack.version = $('version').value = plan.suggested;
  changed();
};
function changed() {
  readTicket++;
  checkTicket++;
  report = null;
  showReport();
  pending = null;
  dirty = true;
  $('pack-status').textContent = t('tip') + ' ' + t('private');
  if (team) {
    if (teamTemplate()) {
      active = 'task';
      reset();
    }
    team = null;
    library();
  }
  showChanges();
}
const sampleCases = new Map([
  ['engineering', engineeringCases],
  ['service', serviceCases],
]);
function showReport() {
  $('check-sample').hidden = !sampleCases.has(pack.id);
  const summary = $('check-summary');
  const list = $('check-list');
  list.replaceChildren();
  summary.textContent = '';
  if (!report) return;
  const passed = report.filter((row) => row.pass).length;
  summary.textContent = t('passed') + ' ' + passed + ' / ' + report.length;
  for (const row of report) {
    const el = document.createElement('li');
    const id = document.createElement('span');
    id.textContent = row.id;
    const status = document.createElement('span');
    status.textContent = row.pass ? '✓ ' + t('passed') : '× ' + t('failed');
    if (!row.pass) status.className = 'danger';
    el.append(id, status);
    list.append(el);
  }
}
async function runChecks(file) {
  const ticket = ++checkTicket;
  report = null;
  showReport();
  let current;
  try {
    current = validatePack(pack);
  } catch (error) {
    failure(error);
    $('check-summary').textContent = $('pack-status').textContent;
    return;
  }
  try {
    if (file && file.size > MAX_CASE_BYTES) throw new Error();
    const bytes = file
      ? await file.arrayBuffer()
      : new TextEncoder().encode(JSON.stringify(sampleCases.get(current.id)));
    if (ticket !== checkTicket) return;
    report = evaluateCases(current, bytes);
    showReport();
  } catch {
    if (ticket === checkTicket) $('check-summary').textContent = t('checkError');
  }
}
$('check-sample').onclick = () => runChecks();
$('check-open').onclick = () => $('case-file').click();
$('case-file').onchange = (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (file) runChecks(file);
};
for (const [id, key] of Object.entries({ ...packFields, ...templateFields })) {
  $(id).oninput = (e) => {
    const field = Object.hasOwn(packFields, id) ? pack : pack.templates[editing];
    if (!e.target.value && key.endsWith('En')) delete field[key];
    else field[key] = e.target.value;
    changed();
    if (id === 'name' || id === 'name-en' || id === 'key') showList();
  };
}
function replacePack(next, fresh = false) {
  if (dirty && !window.confirm(t('replace'))) return;
  baseline = fresh ? null : validatePack(next);
  removed = null;
  pack = structuredClone(next);
  editing = 0;
  changed();
  dirty = false;
  showEditor();
  showChanges();
  $('pack-status').textContent = (fresh ? t('tip') : t('loaded')) + ' ' + t('private');
}
$('new').onclick = () => replacePack(newPack(), true);
$('engineering').onclick = () => replacePack(engineering);
$('service').onclick = () => replacePack(service);
$('open').onclick = () => $('file').click();
function failure(error) {
  let message = error.message;
  if (lang === 'zh') {
    const index = message.match(/Template (\d+)/)?.[1];
    const hint = [
      [/field:|fields and/, '字段名示例 {{field:版本}}，最多六个字段、24 处引用。'],
      [/Unknown field|object|JSON|prompt-lens|encoded data/, '请使用 Studio 导出的 UTF-8 JSON 模板包。'],
      [/256 KiB/, '文件不能超过 256 KiB。'],
      [/templates\./, '每个包需要 1 到 50 条模板。'],
      [/version/i, '版本号应为三个整数，例如 1.0.0。'],
      [/repeats/, '模板 ID 不能重复。'],
      [/lowercase/, 'ID 以小写字母开头，限 48 位小写字母、数字和连字符。'],
      [/hidden/, '请删除隐藏字符或无效换行。'],
      [/instruction/, '请填写指令正文，最多 4000 个字符。'],
      [/name/, '请填写名称，最多 80 个字符。'],
    ].find(([pattern]) => pattern.test(message));
    message = (index ? '第 ' + index + ' 条，' : '') + (hint?.[1] ?? t('tip'));
  }
  $('pack-status').textContent = t('invalid') + ' ' + message;
}
$('file').onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  e.target.value = '';
  const ticket = ++readTicket;
  try {
    if (file.size > MAX_PACK_BYTES) throw new Error('Max 256 KiB.');
    const bytes = await file.arrayBuffer();
    if (ticket !== readTicket) return;
    replacePack(parsePack(new TextDecoder('utf-8', { fatal: true }).decode(bytes)));
  } catch (error) {
    if (ticket === readTicket) failure(error);
  }
};
$('add').onclick = () => {
  if (pack.templates.length >= 50) {
    $('pack-status').textContent = t('limit');
    return;
  }
  removed = null;
  let n = 1;
  while (pack.templates.some((e) => e.id === 'template-' + n)) n++;
  pack.templates.push(newEntry(n));
  editing = pack.templates.length - 1;
  changed();
  showEditor();
  $('name').select();
};
$('remove').onclick = () => {
  if (pack.templates.length === 1 || !window.confirm(t('delete'))) return;
  removed = { index: editing, item: pack.templates.splice(editing, 1)[0] };
  editing = Math.min(editing, pack.templates.length - 1);
  changed();
  showEditor();
};
$('undo-remove').onclick = () => {
  if (!removed) return;
  editing = removed.index;
  pack.templates.splice(editing, 0, removed.item);
  removed = null;
  changed();
  showEditor();
};
$('try').onclick = () => {
  try {
    team = validatePack(pack);
    active = 'team/' + team.templates[editing].id;
    $('search').value = '';
    library();
    reset();
    screen('lab');
    if (draft.value.trim()) run();
    if (draft.value.trim() && variables.size) variables.values().next().value.focus();
    else draft.focus();
  } catch (error) {
    failure(error);
  }
};
$('export').onclick = async () => {
  try {
    const valid = validatePack(pack);
    if (releasePlan(baseline, valid).needsVersion) {
      showChanges();
      $('pack-status').textContent = t('versionConflict');
      $('version').focus();
      return;
    }
    const bytes = new TextEncoder().encode(serializePack(valid));
    const url = URL.createObjectURL(new Blob([bytes], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = valid.id + '-' + valid.version + '.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    pending = valid;
    $('download-name').textContent = link.download;
    $('checksum').textContent = '';
    showChanges();
    $('pack-status').textContent = t('exported');
    if (globalThis.crypto?.subtle) {
      const digest = await crypto.subtle.digest('SHA-256', bytes);
      if (pending === valid)
        $('checksum').textContent =
          'SHA-256  ' +
          Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
    }
  } catch (error) {
    failure(error);
  }
};
$('confirm-save').onclick = () => {
  if (!pending) return;
  baseline = pending;
  pending = null;
  dirty = false;
  showChanges();
  $('pack-status').textContent = t('saved');
};
window.addEventListener('beforeunload', (e) => {
  if (dirty) {
    e.preventDefault();
    e.returnValue = '';
  }
});
renderLanguage();
showEditor();
