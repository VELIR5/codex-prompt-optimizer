import { optimizePrompt } from '../src/optimizer.mjs';
import { resolveActive } from './team-store.mjs';
import { readFile, stat } from 'node:fs/promises';

export async function checkCases(pack, file) {
  if ((await stat(file)).size > 512 * 1024) throw new Error('Case file exceeds 512 KiB.');
  let cases;
  try {
    cases = JSON.parse((await readFile(file, 'utf8')).replace(/^\ufeff/, ''));
  } catch {
    throw new Error('Invalid test file.');
  }
  if (!Array.isArray(cases) || !cases.length || cases.length > 200)
    throw new Error('Expected 1–200 cases.');
  const seen = new Set();
  const report = cases.map((c, index) => {
    if (
      !c ||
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
    const active = resolveActive({}, { language: c.language, pack, selected: 'team/' + c.template });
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
  const failed = report.filter((r) => !r.pass).map((r) => r.id);
  if (failed.length) throw new Error('Failed cases: ' + failed.join(', '));
  return report;
}
