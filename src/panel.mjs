import { optimizePrompt, TEMPLATES, matchTemplate } from './optimizer.mjs';
import {
  PACK_FORMAT,
  MAX_PACK_BYTES,
  parsePack,
  validatePack,
  serializePack,
  fieldsFor,
  renderFields,
} from './pack.mjs';
import { messages } from './messages.mjs';
import engineering from '../packs/engineering.json' with { type: 'json' };
import service from '../packs/service.json' with { type: 'json' };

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
  const key = entry ? active + ':' + lang : '';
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
  function group(label, items) {
    const matches = items.filter(([key, name]) => (key + ' ' + name).toLowerCase().includes(q));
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
      team.templates.map((e) => ['team/' + e.id, displayName(e)]),
    );
  group(
    t('builtin'),
    Object.keys(TEMPLATES).map((key) => [key, builtIn(key)]),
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
  $('pack-status').textContent = t('tip') + ' ' + t('private');
  library();
  showList();
  if ($('result').hidden) reset();
  else run();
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
draft.oninput = reset;
draft.onkeydown = (e) => {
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
function changed() {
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
}
for (const [id, key] of Object.entries({ ...packFields, ...templateFields })) {
  $(id).oninput = (e) => {
    const field = Object.hasOwn(packFields, id) ? pack : pack.templates[editing];
    if (!e.target.value && key.endsWith('En')) delete field[key];
    else field[key] = e.target.value;
    changed();
    if (id === 'name' || id === 'name-en' || id === 'key') showList();
  };
}
function replacePack(next) {
  if (dirty && !window.confirm(t('replace'))) return;
  pack = structuredClone(next);
  editing = 0;
  changed();
  dirty = false;
  showEditor();
  $('pack-status').textContent = t('loaded') + ' ' + t('private');
}
$('new').onclick = () => replacePack(newPack());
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
  try {
    if (file.size > MAX_PACK_BYTES) throw new Error('Max 256 KiB.');
    const bytes = await file.arrayBuffer();
    replacePack(parsePack(new TextDecoder('utf-8', { fatal: true }).decode(bytes)));
  } catch (error) {
    failure(error);
  }
};
$('add').onclick = () => {
  if (pack.templates.length >= 50) {
    $('pack-status').textContent = t('limit');
    return;
  }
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
  pack.templates.splice(editing, 1);
  editing = Math.min(editing, pack.templates.length - 1);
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
    draft.focus();
  } catch (error) {
    failure(error);
  }
};
$('export').onclick = () => {
  try {
    const valid = validatePack(pack);
    const url = URL.createObjectURL(new Blob([serializePack(valid)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = valid.id + '-' + valid.version + '.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    dirty = false;
    $('pack-status').textContent = t('exported');
  } catch (error) {
    failure(error);
  }
};
window.addEventListener('beforeunload', (e) => {
  if (dirty) {
    e.preventDefault();
    e.returnValue = '';
  }
});
renderLanguage();
showEditor();
