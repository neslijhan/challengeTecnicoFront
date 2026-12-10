import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHttpClient, type HttpClient } from '@frontend-platform/http-sdk';
import { createMockServer } from '../../mocks/server/src/server.js';

// Se prueba el contrato del handler por HTTP; Playwright cubre su publicación HTTPS y CORS en navegador.
const server = createMockServer({ delay: 0, requireAuth: true });
let origin: string;
let client: HttpClient;
let token: string | undefined = 'demo-valid-token';
const correlation = 'demo-correlation-123';
beforeAll(async () => {
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Invalid server address');
  origin = `http://127.0.0.1:${address.port}`;
  client = createHttpClient({
    baseURL: origin + '/api/movements/v1',
    middleware: [
      async (request, next) =>
        next({
          ...request,
          headers: {
            ...request.headers,
            'x-correlation-id': correlation,
            ...(token ? { authorization: `Bearer ${token}` } : {}),
          },
        }),
    ],
  });
});
afterAll(async () => {
  client.dispose();
  server.closeAllConnections();
  await new Promise<void>((done, reject) =>
    server.close((error) => (error ? reject(error) : done())),
  );
});

describe('demo middleware authorization and query contracts', () => {
  it('preflights Authorization without credentials and keeps health public', async () => {
    const response = await fetch(origin + '/api/movements/v1/movements', {
      method: 'OPTIONS',
      headers: {
        origin: 'http://localhost:4201',
        'access-control-request-headers': 'authorization,x-correlation-id',
      },
    });
    expect(response.status).toBe(204);
    expect(response.headers.get('access-control-allow-origin')).toBe('http://localhost:4201');
    expect(response.headers.get('access-control-allow-headers')).toContain('Authorization');
    expect(response.headers.get('access-control-allow-credentials')).toBeNull();
    expect((await fetch(origin + '/health')).status).toBe(200);
  });
  it('reads session for each request and preserves a safe correlation on 401', async () => {
    for (const [session, code] of [
      [undefined, 'AUTH_REQUIRED'],
      ['demo-expired-token', 'SESSION_EXPIRED'],
    ] as const) {
      token = session;
      await expect(client.get('/movements')).rejects.toMatchObject({
        details: { status: 401, code, correlationId: correlation },
      });
    }
    token = 'demo-valid-token';
    expect((await client.get('/movements')).status).toBe(200);
  });
  it('lets a read-only session list but refuses creation without mutating history', async () => {
    token = 'demo-readonly-token';
    const before = await client.get<unknown[]>('/movements');
    await expect(
      client.post('/movements', {
        accountId: 'a1',
        amount: 125,
        type: 'DEPOSIT',
        description: 'Forbidden demo',
      }),
    ).rejects.toMatchObject({ details: { status: 403, code: 'OPERATION_FORBIDDEN' } });
    expect((await client.get('/movements')).data).toEqual(before.data);
    token = 'demo-valid-token';
  });
  it('filters and pages without changing the unpaginated contract', async () => {
    expect((await client.get<unknown[]>('/movements')).data).toHaveLength(2);
    expect(
      (
        await client.get<{ id: string }[]>('/movements', {
          query: { accountId: 'a1', q: 'ABONO', page: 1, pageSize: 1 },
        })
      ).data?.map((item) => item.id),
    ).toEqual(['m1']);
    expect((await client.get('/movements', { query: { page: 3, pageSize: 1 } })).data).toEqual([]);
    await expect(client.get('/movements', { query: { page: 0 } })).rejects.toMatchObject({
      details: { status: 400, code: 'INVALID_QUERY' },
    });
    expect((await client.get('/movements', { query: { scenario: 'malformed' } })).data).toEqual({
      unexpected: 'Este objeto no cumple el contrato esperado.',
    });
  });
});
