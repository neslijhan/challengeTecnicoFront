import { createServer } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHttpClient } from '../../packages/http-sdk/src/index.js';

let bodyHeadersSent = false;
let redirectTargetCalls = 0;
const server = createServer((request, response) => {
  if (request.url === '/redirect') {
    response.writeHead(302, { location: '/target' });
    response.end();
    return;
  }
  if (request.url === '/target') redirectTargetCalls++;
  response.writeHead(200, { 'content-type': 'application/json' });
  if (request.url === '/slow-body') {
    response.flushHeaders();
    bodyHeadersSent = true;
    response.write('{');
    // Se demora solo el cuerpo; cerrar la conexión también elimina el temporizador del fixture.
    const timer = setTimeout(() => response.end('}'), 1000);
    response.once('close', () => clearTimeout(timer));
    return;
  }
  response.end('{}');
});

let origin: string;
beforeAll(async () => {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Invalid server address');
  origin = `http://127.0.0.1:${address.port}`;
});
afterAll(async () => {
  server.closeAllConnections();
  await new Promise<void>((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
});

describe('Fetch operation lifetime over real HTTP', () => {
  it('times out while downloading a body after receiving headers', async () => {
    const client = createHttpClient({ baseURL: origin });
    try {
      await expect(client.get('/slow-body', { timeout: 200 })).rejects.toMatchObject({
        sdkCode: 'SDK_REQUEST_TIMEOUT',
      });
      expect(bodyHeadersSent).toBe(true);
      expect(client.loading.getSnapshot().activeCount).toBe(0);
      expect((await client.get('/healthy')).status).toBe(200);
    } finally {
      client.dispose();
    }
  });

  it('rejects a redirect without contacting its target', async () => {
    const client = createHttpClient({ baseURL: origin });
    try {
      await expect(client.get('/redirect')).rejects.toMatchObject({
        sdkCode: 'SDK_NETWORK_FAILURE',
      });
      expect(redirectTargetCalls).toBe(0);
      expect(client.loading.getSnapshot().activeCount).toBe(0);
    } finally {
      client.dispose();
    }
  });
});
