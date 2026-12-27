import { build } from 'esbuild';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = resolve(process.argv[2] || 'output/studio/Prompt-Lens-Studio.html');
const source = async (name) => readFile(resolve(root, 'src', name), 'utf8');
const hash = (s) => "'sha256-" + createHash('sha256').update(s).digest('base64') + "'";
const bundle = await build({
  absWorkingDir: root,
  entryPoints: ['src/panel.mjs'],
  bundle: true,
  format: 'iife',
  platform: 'browser',
  write: false,
  charset: 'utf8',
  target: 'es2022',
  minify: true,
});
const css = (await source('panel.css')).replaceAll('\r\n', '\n');
const js = bundle.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const html = (await source('panel.html'))
  .replace(/<link rel="stylesheet" href="panel.css"\s*\/?>/, () => '<style>' + css + '</style>')
  .replace('<script type="module" src="panel.mjs"></script>', () => '<script>' + js + '</script>')
  .replace("script-src 'self'", () => 'script-src ' + hash(js))
  .replace("style-src 'self'", () => 'style-src ' + hash(css))
  .replace("connect-src 'self'", "connect-src 'none'");
if (!html.includes('<script>') || !html.includes('<style>') || !html.includes("connect-src 'none'"))
  throw new Error('Inline bundle incomplete.');
await mkdir(dirname(output), { recursive: true });
await writeFile(output, html);
console.log(output);
