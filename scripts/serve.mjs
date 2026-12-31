import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../src/', import.meta.url));
const PUBLIC_FILES = new Set(
  [
    'panel.html',
    'panel.css',
    'panel.mjs',
    'messages.mjs',
    'optimizer.mjs',
    'pack.mjs',
    'cases.mjs',
    'host-adapter.mjs',
  ].map((name) => resolve(ROOT, name)),
);
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
};

/**
 * Map a request URL to a file inside rootDir, or null when the path is malformed
 * or escapes the root (e.g. `/..%5Cpackage.json` or `/%2e%2e%2fpackage.json`).
 */
export function resolveRequestPath(url, rootDir = ROOT) {
  const base = resolve(rootDir);
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(url ?? '/', 'http://localhost').pathname);
  } catch {
    return null;
  }
  if (pathname.includes('\0')) return null;
  const relative = pathname === '/' ? 'panel.html' : pathname.replace(/^[/\\]+/, '');
  const file = resolve(base, relative);
  return file.startsWith(base + sep) ? file : null;
}

export function startServer(port = Number(process.env.PORT ?? 4173)) {
  const server = createServer(async (request, response) => {
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Content-Security-Policy', "frame-ancestors 'none'");
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('Referrer-Policy', 'no-referrer');
    if (
      !['localhost', '127.0.0.1'].some(
        (host) => request.headers.host === host + ':' + server.address().port,
      )
    ) {
      response.writeHead(403).end();
      return;
    }
    if (!['GET', 'HEAD'].includes(request.method)) {
      response.writeHead(405, { Allow: 'GET, HEAD' }).end();
      return;
    }
    const sample = /^\/packs\/((?:engineering|service)(?:\.cases)?)\.json(?:\?.*)?$/.exec(request.url);
    const file = sample
      ? resolve(ROOT, '../packs', sample[1] + '.json')
      : resolveRequestPath(request.url);
    if (!file || (!sample && !PUBLIC_FILES.has(file))) {
      response.writeHead(404);
      response.end('Not found');
      return;
    }
    try {
      const body = await readFile(file);
      response.writeHead(200, {
        'Content-Type': sample
          ? 'application/json'
          : (TYPES[extname(file)] ?? 'application/octet-stream'),
      });
      response.end(body);
    } catch {
      response.writeHead(404);
      response.end('Not found');
    }
  });
  return server.listen(port, '127.0.0.1', () =>
    console.log(`Prompt Lens listening on http://127.0.0.1:${server.address().port}`),
  );
}

const isMain =
  process.argv[1] &&
  resolve(process.argv[1]).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase();
if (isMain) startServer();
