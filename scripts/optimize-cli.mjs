// Command-line bridge used by the Windows companion so it shares src/optimizer.mjs
// with the panel. Text is exchanged through UTF-8 pipes to avoid console code-page issues.
//
//   node scripts/optimize-cli.mjs --input <file> --output <file> [--config <templates.json>]
//   node scripts/optimize-cli.mjs --init-config <templates.json>
import { mkdir, readFile, writeFile, stat } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_CONFIG_TEXT, parseConfig, resolveTemplate } from '../src/config.mjs';
import { optimizePrompt } from '../src/optimizer.mjs';
import { readState, resolveActive, readBounded } from './team-store.mjs';
import { fieldsFor, MAX_PACK_BYTES } from '../src/pack.mjs';

const USAGE =
  'Usage: optimize-cli.mjs --input <file> --output <file> [--config <file>] | --init-config <file>';

export function parseArgs(argv) {
  const args = Object.create(null);
  for (let index = 0; index < argv.length; index += 2) {
    const key = argv[index];
    const value = argv[index + 1];
    if (!key.startsWith('--')) throw new Error(`Unexpected argument "${key}". ${USAGE}`);
    if (value === undefined || value.startsWith('--'))
      throw new Error(`Missing value for ${key}. ${USAGE}`);
    if (
      !['--input', '--output', '--config', '--init-config'].includes(key) ||
      Object.hasOwn(args, key.slice(2))
    )
      throw new Error(USAGE);
    args[key.slice(2)] = value;
  }
  return args;
}

/** Create the default config only when the file does not exist yet. */
export async function initConfig(path) {
  await mkdir(dirname(path), { recursive: true });
  try {
    await writeFile(path, DEFAULT_CONFIG_TEXT, { encoding: 'utf8', flag: 'wx' });
    return true;
  } catch (error) {
    if (error.code === 'EEXIST') return false;
    throw error;
  }
}

/** Read and resolve templates.json. The file is only ever read, never rewritten or deleted. */
export async function loadTemplate(configPath) {
  if (!configPath) return resolveTemplate(null);
  const { current } = await readState(dirname(configPath));
  const bytes = await readBounded(configPath, MAX_PACK_BYTES * 3, true);
  if (!bytes) return resolveActive(null, current);
  const parsed = parseConfig(new TextDecoder('utf8', { fatal: true }).decode(bytes));
  const resolved = resolveActive(parsed.config, current);
  const warning =
    [
      parsed.warning && `${parsed.warning} Personal settings ignored; your file was not changed.`,
      resolved.warning,
    ]
      .filter(Boolean)
      .join(' ') || null;
  return { ...resolved, warning };
}

export async function main(argv) {
  const args = parseArgs(argv);
  if (args['init-config']) {
    if (Object.keys(args).length !== 1) throw new Error(USAGE);
    console.log((await initConfig(args['init-config'])) ? 'created' : 'exists');
    return;
  }
  const pipe = args.input === '-' && args.output === '-';
  if (!args.input || !args.output || (!pipe && [args.input, args.output].includes('-')))
    throw new Error(USAGE);
  let input = '';
  if (pipe) {
    process.stdin.setEncoding('utf8');
    for await (const chunk of process.stdin) input += chunk;
  } else {
    const sources = [args.input];
    if (args.config) sources.push(args.config, resolve(dirname(args.config), 'team-state.json'));
    const canonical = (path) =>
      process.platform === 'win32' ? resolve(path).toLowerCase() : resolve(path);
    if (sources.some((source) => canonical(source) === canonical(args.output)))
      throw new Error('Choose a separate output file.');
    let target;
    try {
      target = await stat(args.output, { bigint: true });
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    if (target) {
      for (const path of sources) {
        let source;
        try {
          source = await stat(path, { bigint: true });
        } catch (error) {
          if (error.code === 'ENOENT') continue;
          throw error;
        }
        if (target.dev === source.dev && target.ino === source.ino)
          throw new Error('Choose a separate output file.');
      }
    }
    input = (await readFile(args.input, 'utf8')).replace(/^\uFEFF/, '');
  }
  const { name, template, instruction, language, warning } = await loadTemplate(args.config);
  const text = optimizePrompt(input, template, { language, instruction });
  const slots =
    name.startsWith('team/') && instruction && text !== input.replace(/\r\n?/g, '\n') && text
      ? fieldsFor(instruction).map((s) => ({ ...s, offset: s.offset + text.indexOf(instruction) }))
      : [];
  const output = JSON.stringify({ text, warning, slots });
  if (pipe) process.stdout.write(output);
  else await writeFile(args.output, output, 'utf8');
}

const isMain =
  process.argv[1] &&
  resolve(process.argv[1]).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase();
if (isMain) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
