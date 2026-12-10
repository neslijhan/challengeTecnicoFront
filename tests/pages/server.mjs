import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';

// Este servidor solo sirve la salida pública y responde 404 sin fallback de SPA.
const root = resolve('artifacts/pages');
const origin = new URL(process.env['E2E_PAGES_URL'] ?? 'http://127.0.0.1:4175');
const base = (process.env['PAGES_BASE_PATH'] ?? '/challengeTecnicoFront').replace(/\/$/, '');
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};
const server = createServer((request, response) => {
  void serve(request, response);
});
async function serve(request, response) {
  try {
    const path = decodeURIComponent(new URL(request.url ?? '/', origin).pathname);
    if (path === base && base) {
      response.writeHead(301, { location: base + '/' });
      response.end();
      return;
    }
    if (!path.startsWith(base + '/')) {
      response.writeHead(404).end();
      return;
    }
    let file = resolve(root, path.slice(base.length + 1));
    if (file !== root && !file.startsWith(root + sep)) {
      response.writeHead(404).end();
      return;
    }
    if ((await stat(file)).isDirectory()) file = resolve(file, 'index.html');
    const content = await readFile(file);
    response.writeHead(200, {
      'content-type': mime[extname(file)] ?? 'application/octet-stream',
      'cache-control': 'no-store',
    });
    response.end(content);
  } catch {
    response.writeHead(404).end();
  }
}
server.listen(Number(origin.port), '127.0.0.1', () =>
  console.log(`Pages test: ${origin.origin}${base}/`),
);
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.close());
