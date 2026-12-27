// Command-line bridge used by the Windows companion so it shares src/optimizer.mjs
// with the panel. Text is exchanged through UTF-8 pipes to avoid console code-page issues.
//
//   node scripts/optimize-cli.mjs --input <file> --output <file> [--config <templates.json>]
//   node scripts/optimize-cli.mjs --init-config <templates.json>
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_CONFIG_TEXT, parseConfig, resolveTemplate } from '../src/config.mjs';
import { optimizePrompt } from '../src/optimizer.mjs';
import { readState, resolveActive } from './team-store.mjs';
import { fieldsFor } from '../src/pack.mjs';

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
  let raw;
  try {
    raw = await readFile(configPath, 'utf8');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return resolveActive(null, current);
  }
  const parsed = parseConfig(raw);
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
