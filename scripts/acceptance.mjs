import { readBounded } from './team-store.mjs';
import { evaluateCases, MAX_CASE_BYTES } from '../src/cases.mjs';

export async function checkCases(pack, file) {
  const report = evaluateCases(pack, await readBounded(file, MAX_CASE_BYTES));
  const failed = report.filter((r) => !r.pass).map((r) => r.id);
  if (failed.length) throw new Error('Failed cases: ' + failed.join(', '));
  return report;
}
