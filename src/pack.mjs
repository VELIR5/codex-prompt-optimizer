// Shared by Studio, the desktop bridge and the deployment CLI. Packs are data only.
export const PACK_FORMAT = 'prompt-lens/v1';
export const MAX_PACK_BYTES = 256 * 1024;
const identifier = /^[a-z][a-z0-9-]{0,47}$/;
const version = /^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/;
const unsafe =
  /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/u;

// Only the explicit field namespace inside template instructions is interactive.
// Offsets are UTF-16 units in both JS and .NET. Never expand values recursively.
export function fieldsFor(instruction) {
  const slots = [];
  const names = new Set();
  for (const match of instruction.matchAll(/\{\{field:([a-zA-Z0-9_\p{Script=Han}-]{1,32})\}\}/gu)) {
    names.add(match[1]);
    slots.push({ name: match[1], offset: match.index, length: match[0].length });
  }
  check(names.size <= 6 && slots.length <= 24, 'Use up to 6 fields and 24 occurrences.');
  check(
    slots.length === instruction.split('{{field:').length - 1,
    'Invalid field. Use {{field:project}}.',
  );
  return slots;
}

export function renderFields(instruction, values) {
  let result = instruction;
  for (const slot of fieldsFor(instruction).reverse()) {
    const value = values.get(slot.name);
    check(
      typeof value === 'string' && value.trim() && value.length <= 160,
      'Required field: ' + slot.name,
    );
    result = result.slice(0, slot.offset) + value + result.slice(slot.offset + slot.length);
  }
  return result;
}

function check(value, message) {
  if (!value) throw new Error(message);
}
function record(value, fields, where) {
  check(value && typeof value === 'object' && !Array.isArray(value), where + ' must be an object.');
  check(
    Object.keys(value).every((key) => fields.includes(key)),
    'Unknown field in ' + where + '.',
  );
}
function field(text, max, where, lines = false) {
  check(
    typeof text === 'string' && text.trim() && text.length <= max,
    where + ' must be 1–' + max + ' characters.',
  );
  check(
    !unsafe.test(text) &&
      !/[\uD800-\uDFFF]/u.test(text) &&
      (lines || !/[\r\n\t\u2028\u2029]/u.test(text)),
    where + ' contains hidden or invalid characters.',
  );
  return text.trim().replace(/\r\n?/g, '\n');
}
function id(text, where) {
  check(
    typeof text === 'string' && identifier.test(text) && !Object.hasOwn(Object.prototype, text),
    where + ' must start with a lowercase letter and use a-z, 0-9 or hyphens (max 48).',
  );
  return text;
}
export function validatePack(input) {
  record(input, ['format', 'id', 'name', 'version', 'templates'], 'pack');
  check(input.format === PACK_FORMAT, 'Expected a prompt-lens/v1 pack.');
  check(typeof input.version === 'string' && version.test(input.version), 'Use a version like 1.0.0.');
  check(
    Array.isArray(input.templates) && input.templates.length > 0 && input.templates.length <= 50,
    'A pack needs 1–50 templates.',
  );
  const used = new Set();
  const pack = {
    format: PACK_FORMAT,
    id: id(input.id, 'Pack ID'),
    name: field(input.name, 80, 'Pack name'),
    version: input.version,
    templates: input.templates.map((item, i) => {
      const at = 'Template ' + (i + 1);
      record(item, ['id', 'name', 'instruction', 'instructionEn', 'nameEn'], at);
      const key = id(item.id, at + ' ID');
      check(!used.has(key), at + ' repeats an ID.');
      used.add(key);
      const entry = {
        id: key,
        name: field(item.name, 80, at + ' name'),
        instruction: field(item.instruction, 4000, at + ' instruction', true),
      };
      if (item.nameEn !== undefined) entry.nameEn = field(item.nameEn, 80, at + ' English name');
      if (item.instructionEn !== undefined)
        entry.instructionEn = field(item.instructionEn, 4000, at + ' English instruction', true);
      fieldsFor(entry.instruction);
      if (entry.instructionEn) fieldsFor(entry.instructionEn);
      return entry;
    }),
  };
  check(new TextEncoder().encode(serializePack(pack)).length <= MAX_PACK_BYTES, 'Pack exceeds 256 KiB.');
  return pack;
}

export function serializePack(pack) {
  return JSON.stringify(pack, null, 2) + '\n';
}
export function parsePack(text) {
  check(
    typeof text === 'string' && new TextEncoder().encode(text).length <= MAX_PACK_BYTES,
    'Pack exceeds 256 KiB.',
  );
  let obj;
  try {
    obj = JSON.parse(text.replace(/^\ufeff/, ''));
  } catch {
    throw new Error('Invalid JSON. Check the pack file.');
  }
  return validatePack(obj);
}
export function inspectChange(before, next) {
  if (before && before.id === next.id) {
    if (JSON.stringify(before) === JSON.stringify(next)) return 'unchanged';
    const a = before.version.split('.').map(Number);
    const b = next.version.split('.').map(Number);
    const i = a.findIndex((x, k) => x !== b[k]);
    check(
      i >= 0 && b[i] > a[i],
      'Modified packs must have a newer version. Use rollback to restore the previous pack.',
    );
    return 'upgrade';
  }
  return before ? 'replace' : 'install';
}

// A release with the same ID and different contents needs a newer version.
// Keep this check in sync with the desktop importer.
export function releasePlan(before, next) {
  if (!before || before.id !== next.id) return { needsVersion: false, changes: [] };
  const changes = compareTemplates(before, next).filter((row) => row.change !== 'same');
  const parts = before.version.split('.').map(Number);
  let suggested = null;
  for (let i = 2; i >= 0; i--) {
    if (parts[i] < 999999) {
      parts[i]++;
      suggested = parts.join('.');
      break;
    }
    parts[i] = 0;
  }
  let needsVersion = false;
  try {
    inspectChange(before, next);
  } catch {
    needsVersion = true;
  }
  return { needsVersion, suggested, changes };
}
export function compareTemplates(before, after) {
  const old = new Map((before?.templates ?? []).map((t) => [t.id, t]));
  const rows = after.templates.map((t) => {
    const prior = old.get(t.id);
    old.delete(t.id);
    return {
      change: !prior ? 'added' : JSON.stringify(prior) === JSON.stringify(t) ? 'same' : 'changed',
      before: prior,
      after: t,
    };
  });
  return [...rows, ...Array.from(old.values(), (t) => ({ change: 'removed', before: t }))];
}
