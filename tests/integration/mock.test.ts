import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHttpClient, type HttpClient } from '@frontend-platform/http-sdk';
import { createMockServer } from '../../mocks/server/src/server.js';
const server = createMockServer({ delay: 0 });
let client: HttpClient;
beforeAll(async () => {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Invalid address');
  client = createHttpClient({ baseURL: `http://127.0.0.1:${address.port}` });
});
afterAll(async () => {
  server.closeAllConnections();
  await new Promise<void>((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
});
describe('compiled SDK with real REST mock', () => {
  it('lists accounts and retrieves detail', async () => {
    const list = await client.get<{ id: string }[]>('/accounts');
    expect(list.data?.length).toBe(2);
    expect((await client.get<{ id: string }>('/accounts/a1')).data?.id).toBe('a1');
  });
  it('registers and retrieves a movement', async () => {
    const created = await client.post<{ id: string }>('/movements', {
      accountId: 'a1',
      amount: 1250,
      type: 'DEPOSIT',
      description: 'Integration test',
    });
    expect(created.status).toBe(201);
    expect(created.data?.id).toBeTruthy();
    expect(
      (await client.get<{ description: string }>(`/movements/${created.data?.id}`)).data
        ?.description,
    ).toBe('Integration test');
    expect(
      (await client.get<{ id: string }[]>('/movements')).data?.some(
        (item) => item.id === created.data?.id,
      ),
    ).toBe(true);
  });
  it('rejects invalid registration and returns deterministic server failures', async () => {
    await expect(client.post('/movements', { accountId: 'a1', amount: -1 })).rejects.toMatchObject({
      kind: 'http',
      details: { status: 400, code: 'INVALID_MOVEMENT' },
    });
    await expect(client.get('/accounts', { query: { scenario: 'error' } })).rejects.toMatchObject({
      kind: 'http',
      details: { status: 503, correlationId: 'demo-request' },
    });
    expect((await client.get('/accounts', { query: { scenario: 'empty' } })).data).toEqual([]);
    await expect(client.get('/accounts/missing')).rejects.toMatchObject({
      details: { status: 404 },
    });
    expect(client.loading.getSnapshot().activeCount).toBe(0);
  });
  it('aborts a slow real Fetch request and remains usable afterwards', async () => {
    await expect(
      client.get('/accounts', { query: { scenario: 'slow' }, timeout: 20 }),
    ).rejects.toMatchObject({ kind: 'timeout' });
    expect(client.loading.getSnapshot().activeCount).toBe(0);
    expect((await client.get('/accounts')).status).toBe(200);
  });

  it('supports browser CORS preflight only for demo origins', async () => {
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error();
    const url = `http://127.0.0.1:${address.port}/movements`;
    const allowed = await fetch(url, {
      method: 'OPTIONS',
      headers: { Origin: 'http://localhost:4200' },
    });
    expect(allowed.status).toBe(204);
    expect(allowed.headers.get('access-control-allow-origin')).toBe('http://localhost:4200');
    expect(
      (await fetch(url, { method: 'OPTIONS', headers: { Origin: 'https://other.test' } })).status,
    ).toBe(403);
  });

  it('serves two fictitious API prefixes and keeps their resources separate', async () => {
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Invalid server address');
    const origin = `http://127.0.0.1:${address.port}`;
    const products = createHttpClient({ baseURL: origin + '/api/products/v1' });
    const movements = createHttpClient({ baseURL: origin + '/api/movements/v1' });
    try {
      expect((await products.get<unknown[]>('/accounts')).data).toHaveLength(2);
      const filtered = await movements.get<{ accountId: string }[]>('/movements', {
        query: { accountId: 'a1' },
      });
      expect(filtered.data?.length).toBeGreaterThan(0);
      expect(filtered.data?.every((item) => item.accountId === 'a1')).toBe(true);
      expect((await movements.get('/movements', { query: { accountId: 'missing' } })).data).toEqual(
        [],
      );
      await expect(products.get('/movements')).rejects.toMatchObject({ details: { status: 404 } });
      await expect(movements.get('/accounts')).rejects.toMatchObject({ details: { status: 404 } });
      for (const base of ['/api/products/v1', '/api/movements/v1'])
        expect((await fetch(origin + base)).status).toBe(404);
    } finally {
      products.dispose();
      movements.dispose();
    }
  });
});
