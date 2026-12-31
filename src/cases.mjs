import { optimizePrompt } from './optimizer.mjs';
import { renderFields, fieldsFor } from './pack.mjs';

export const MAX_CASE_BYTES = 512 * 1024;

export function evaluateCases(pack, bytes) {
  if (bytes.byteLength > MAX_CASE_BYTES) throw new Error('Case file exceeds 512 KiB.');
  let cases;
  try {
    cases = JSON.parse(new TextDecoder('utf8', { fatal: true }).decode(bytes));
  } catch {
    throw new Error('Invalid test file.');
  }
  if (!Array.isArray(cases) || !cases.length || cases.length > 200)
    throw new Error('Expected 1–200 cases.');
  const seen = new Set();
  const report = cases.map((c, index) => {
    if (
      !c ||
      Object.keys(c).some(
        (key) =>
          !['id', 'language', 'template', 'draft', 'includes', 'excludes', 'fields'].includes(key),
      ) ||
      typeof c.id !== 'string' ||
      !/^[a-z0-9-]{1,48}$/.test(c.id) ||
      seen.has(c.id) ||
      !['zh', 'en'].includes(c.language) ||
      !pack.templates.some((item) => item.id === c.template) ||
      typeof c.draft !== 'string' ||
      !c.draft.trim() ||
      !Array.isArray(c.includes) ||
      !c.includes.length ||
      !Array.isArray(c.excludes ?? []) ||
      ![...c.includes, ...(c.excludes ?? [])].every((v) => typeof v === 'string' && v.trim())
    ) {
      throw new Error('Invalid case at row ' + (index + 1) + '.');
    }
    seen.add(c.id);
    const entry = pack.templates.find((item) => item.id === c.template);
    const active = {
      language: c.language,
      template: 'task',
      instruction: (c.language === 'en' && entry.instructionEn) || entry.instruction,
    };
    if (c.fields !== undefined) {
      const names = new Set(fieldsFor(active.instruction).map((s) => s.name));
      if (
        !c.fields ||
        typeof c.fields !== 'object' ||
        Array.isArray(c.fields) ||
        Object.keys(c.fields).some((name) => !names.has(name))
      )
        throw new Error('Invalid fields at row ' + (index + 1) + '.');
      try {
        active.instruction = renderFields(active.instruction, new Map(Object.entries(c.fields)));
      } catch {
        throw new Error('Invalid fields at row ' + (index + 1) + '.');
      }
    }
    const text = optimizePrompt(c.draft, active.template, active);
    const source = c.draft.replace(/\r\n?/g, '\n');
    const header = text.slice(0, text.length - source.length);
    const pass =
      text.endsWith(source) &&
      c.includes.every((v) => header.includes(v)) &&
      !(c.excludes ?? []).some((v) => header.includes(v)) &&
      optimizePrompt(text, active.template, active) === text;
    return { id: c.id, pass };
  });
  return report;
}
