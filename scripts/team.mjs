import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readPack, describe, update } from './team-store.mjs';
import { optimizePrompt } from '../src/optimizer.mjs';
import { checkCases } from './acceptance.mjs';

const help = [
  'Prompt Lens | team packs',
  '  validate FILE [--cases FILE]',
  '  preview FILE --dir DIR [--sha256 HEX] [--cases FILE]',
  '  apply FILE --sha256 HEX --dir DIR [--replace] [--revision ID] [--activate ID] [--cases FILE]',
  '  status | rollback | select KEY | language zh|en|default  --dir DIR',
  'Use default as KEY for personal settings, or team/ID for a team template.',
].join('\n');

export async function run(argv) {
  const [action, ...rest] = argv;
  if (!action || action === '--help') return help;
  const options = Object.create(null);
  if (['apply', 'preview', 'validate', 'select', 'language'].includes(action)) {
    const value = rest.shift();
    if (!value || value.startsWith('--')) throw new Error('Missing argument.');
    options[action === 'select' ? 'template' : action === 'language' ? 'language' : 'file'] = value;
  }
  while (rest.length) {
    const flag = rest.shift();
    if (
      !['--dir', '--replace', '--revision', '--sha256', '--config', '--activate', '--cases'].includes(
        flag,
      ) ||
      Object.hasOwn(options, flag.slice(2))
    )
      throw new Error('Invalid or duplicate flag.');
    if (['--cases', '--sha256'].includes(flag) && !['validate', 'preview', 'apply'].includes(action))
      throw new Error('Flag requires a pack file.');
    if (['--replace', '--activate'].includes(flag) && action !== 'apply')
      throw new Error('Flag requires apply.');
    const value = flag === '--replace' ? true : rest.shift();
    if (!value || value.toString().startsWith('--')) throw new Error('Missing flag value.');
    options[flag.slice(2)] = value;
  }
  if (action === 'validate') {
    const { pack, sha256 } = await readPack(options.file, options.sha256);
    for (const item of pack.templates) {
      for (const language of ['zh', 'en']) {
        const draft = 'QA {{id}}\n    return 1';
        const config = {
          language,
          instruction: (language === 'en' && item.instructionEn) || item.instruction,
        };
        const result = optimizePrompt(draft, 'task', config);
        if (!result.endsWith(draft) || optimizePrompt(result, 'task', config) !== result)
          throw new Error('Template did not preserve the sample.');
      }
    }
    const cases = options.cases ? await checkCases(pack, options.cases) : undefined;
    return { id: pack.id, version: pack.version, templates: pack.templates.length, sha256, cases };
  }
  if (!options.dir) throw new Error('Specify the settings directory with --dir.');
  if (options.cases) {
    const { pack, sha256 } = await readPack(options.file, options.sha256);
    await checkCases(pack, options.cases);
    // Pin the bytes just tested even if the source changes during validation.
    if (action === 'preview') options.sha256 = sha256;
    else if (!options.sha256) throw new Error('Applying a pack requires --sha256.');
  }
  if (action === 'status')
    return describe(options.dir, options.config || join(options.dir, 'templates.json'));
  return update(options.dir, action, options);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  run(process.argv.slice(2))
    .then((result) => console.log(typeof result === 'string' ? result : JSON.stringify(result, null, 2)))
    .catch((error) => {
      console.error(
        error.code
          ? 'Team operation failed (' + error.code + '). Check file access and locks.'
          : error.message,
      );
      process.exitCode = 1;
    });
}
