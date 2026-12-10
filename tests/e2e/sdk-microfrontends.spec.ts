import { test, expect } from '@playwright/test';
import { createServer, type Server } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';

type Sdk = typeof import('@frontend-platform/http-sdk');
let server: Server;
let origin: string;
test.beforeAll(async () => {
  const root = resolve('packages/http-sdk/dist');
  server = createServer((req, res) => {
    void (async () => {
      const path = new URL(req.url ?? '/', 'http://localhost').pathname;
      if (path === '/') {
        res.writeHead(200, { 'content-type': 'text/html' });
        res.end(
          '<!doctype html><html lang="es"><title>SDK host harness</title><body>SDK host harness</body></html>',
        );
        return;
      }
      if (path.startsWith('/api-')) {
        const respond = () => {
          res.writeHead(200, { 'content-type': 'application/json' });
          res.end('{}');
        };
        if (path.endsWith('/slow')) {
          const timer = setTimeout(respond, 1000);
          res.on('close', () => clearTimeout(timer));
        } else respond();
        return;
      }
      const asset = /^\/sdk-[ab]\/(.+\.js)$/.exec(path);
      const file = asset?.[1] ? resolve(root, asset[1]) : '';
      if (!file.startsWith(root + sep)) {
        res.writeHead(404);
        res.end();
        return;
      }
      const content = await readFile(file);
      res.writeHead(200, { 'content-type': 'text/javascript' });
      res.end(content);
    })().catch(() => {
      res.writeHead(404);
      res.end();
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Invalid server address');
  origin = `http://127.0.0.1:${address.port}`;
});
test.afterAll(async () => {
  server.closeAllConnections();
  await new Promise<void>((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
});

test('independent SDK modules coexist, exchange errors, unmount and remount', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(origin);
  const result = await page.evaluate(async (origin) => {
    const a = (await import(origin + '/sdk-a/index.js')) as Sdk;
    const b = (await import(origin + '/sdk-b/index.js')) as Sdk;
    const clientA = a.createHttpClient({ baseURL: origin + '/api-a' });
    const clientB = b.createHttpClient({ baseURL: origin + '/api-b' });
    const counts: number[] = [];
    clientA.loading.subscribe((snapshot) => counts.push(snapshot.activeCount));
    const pending = clientA.get('/slow').catch((error) => error);
    const other = await clientB.get('/fast');
    clientA.dispose();
    clientA.dispose();
    const cancelled: unknown = await pending;
    const foreign = new a.HttpError('SDK_HTTP_FAILURE', { status: 503, code: 'DEMO_FAILURE' });
    const envelope: unknown = JSON.parse(JSON.stringify(foreign));
    const reconstructed = b.parseHttpError(envelope);
    const remounted = a.createHttpClient({ baseURL: origin + '/api-a' });
    const mountedResult = await remounted.get('/fast');
    remounted.dispose();
    clientB.dispose();
    return {
      constructorsDiffer: a.HttpError !== b.HttpError,
      foreignInstance: foreign instanceof b.HttpError,
      recognized: b.isHttpError(foreign),
      reconstructed: reconstructed instanceof b.HttpError,
      sdkCode: reconstructed?.sdkCode,
      cancelled: a.isHttpError(cancelled) ? cancelled.sdkCode : undefined,
      idle: clientA.loading.getSnapshot().activeCount,
      other: other.status,
      remounted: mountedResult.status,
      counts,
    };
  }, origin);
  expect(result).toEqual({
    constructorsDiffer: true,
    foreignInstance: false,
    recognized: true,
    reconstructed: true,
    sdkCode: 'SDK_HTTP_FAILURE',
    cancelled: 'SDK_REQUEST_CANCELLED',
    idle: 0,
    other: 200,
    remounted: 200,
    counts: [0, 1, 0],
  });
  expect(errors).toEqual([]);
});
