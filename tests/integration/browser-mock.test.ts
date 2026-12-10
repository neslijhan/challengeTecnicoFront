import { afterEach, describe, expect, it, vi } from 'vitest';
import { createHttpClient } from '@frontend-platform/http-sdk';
import { createBrowserDemoTransport } from '../../mocks/browser/src/index.js';

const movement = { accountId: 'a1', amount: 1234, type: 'DEPOSIT', description: 'Registro Pages' };
const baseURL = 'https://pages.example.test/api/movements/v1';
afterEach(() => vi.useRealTimers());

describe('Pages browser demo transport', () => {
  it('shares state between clients of one demo and isolates different demo instances', async () => {
    const transport = createBrowserDemoTransport({ delay: 0 });
    const client = createHttpClient({ baseURL, transport });
    const sibling = createHttpClient({ baseURL, transport });
    const isolated = createHttpClient({
      baseURL,
      transport: createBrowserDemoTransport({ delay: 0 }),
    });
    const created = await client.post<{ id: string }>('/movements', movement);
    expect(created.status).toBe(201);
    expect((await sibling.get<{ id: string }[]>('/movements')).data?.[0]?.id).toBe(
      created.data?.id,
    );
    expect((await isolated.get<unknown[]>('/movements')).data).toHaveLength(2);
    for (const instance of [client, sibling, isolated]) instance.dispose();
  });

  it('serves both API bases, query filters, detail and safe metadata', async () => {
    const transport = createBrowserDemoTransport({ delay: 0 });
    const products = createHttpClient({
      baseURL: 'https://pages.example.test/api/products/v1',
      transport,
    });
    const movements = createHttpClient({ baseURL, transport });
    expect((await products.get<unknown[]>('/accounts')).data).toHaveLength(2);
    expect((await products.get<{ id: string }>('/accounts/a1')).data?.id).toBe('a1');
    const list = await movements.get<{ id: string }[]>('/movements', {
      query: { accountId: 'a1', page: 1, pageSize: 1 },
      headers: { 'x-correlation-id': 'pages:123' },
    });
    expect(list.data?.map((item) => item.id)).toEqual(['m1']);
    expect(list.headers['x-correlation-id']).toBe('pages:123');
    expect((await movements.get<{ id: string }>('/movements/m2')).data?.id).toBe('m2');
    products.dispose();
    movements.dispose();
  });

  it.each([
    [undefined, 'AUTH_REQUIRED'],
    ['Bearer demo-expired-token', 'SESSION_EXPIRED'],
    ['Bearer unknown', 'INVALID_SESSION'],
  ])('preserves SDK HTTP classification for rejected session %s', async (authorization, code) => {
    const client = createHttpClient({
      baseURL,
      transport: createBrowserDemoTransport({ requireAuth: true, delay: 0 }),
    });
    await expect(
      client.get('/movements', { headers: authorization ? { authorization } : {} }),
    ).rejects.toMatchObject({ sdkCode: 'SDK_HTTP_FAILURE', details: { status: 401, code } });
    client.dispose();
  });

  it('allows a read-only GET but rejects POST without mutating history', async () => {
    const client = createHttpClient({
      baseURL,
      transport: createBrowserDemoTransport({ requireAuth: true, delay: 0 }),
      headers: { authorization: 'Bearer demo-readonly-token' },
    });
    expect((await client.get<unknown[]>('/movements')).data).toHaveLength(2);
    await expect(client.post('/movements', movement)).rejects.toMatchObject({
      details: { status: 403, code: 'OPERATION_FORBIDDEN' },
    });
    expect((await client.get<unknown[]>('/movements')).data).toHaveLength(2);
    client.dispose();
  });

  it('validates POST and unknown resources without adding records', async () => {
    const client = createHttpClient({
      baseURL,
      transport: createBrowserDemoTransport({ delay: 0 }),
    });
    await expect(client.post('/movements', { ...movement, amount: 1.5 })).rejects.toMatchObject({
      details: { status: 400, code: 'INVALID_MOVEMENT' },
    });
    await expect(
      client.post('/movements', { ...movement, description: 'x'.repeat(17000) }),
    ).rejects.toMatchObject({ details: { status: 413, code: 'BODY_TOO_LARGE' } });
    await expect(client.get('/movements/missing')).rejects.toMatchObject({
      details: { status: 404 },
    });
    await expect(client.get('/accounts')).rejects.toMatchObject({ details: { status: 404 } });
    await expect(client.get('/movements', { query: { page: 0 } })).rejects.toMatchObject({
      details: { status: 400, code: 'INVALID_QUERY' },
    });
    expect((await client.get<unknown[]>('/movements')).data).toHaveLength(2);
    client.dispose();
  });

  it('supports empty, malformed and service-error scenarios without hiding SDK decoding', async () => {
    const client = createHttpClient({
      baseURL,
      transport: createBrowserDemoTransport({ delay: 0 }),
    });
    expect((await client.get('/movements', { query: { scenario: 'empty' } })).data).toEqual([]);
    await expect(client.get('/movements', { query: { scenario: 'error' } })).rejects.toMatchObject({
      sdkCode: 'SDK_HTTP_FAILURE',
      details: { status: 503 },
    });
    await expect(
      client.get('/movements', {
        query: { scenario: 'malformed' },
        decode: (value) => {
          if (!Array.isArray(value)) throw new Error('Invalid list');
          return value;
        },
      }),
    ).rejects.toMatchObject({ sdkCode: 'SDK_RESPONSE_INVALID' });
    client.dispose();
  });

  it.each(['cancel', 'timeout'] as const)(
    'releases a slow POST on %s before any state mutation',
    async (kind) => {
      vi.useFakeTimers();
      const client = createHttpClient({
        baseURL,
        transport: createBrowserDemoTransport({ delay: 0 }),
      });
      const controller = new AbortController();
      const pending = client
        .post('/movements', movement, {
          query: { scenario: 'slow' },
          signal: controller.signal,
          timeout: kind === 'timeout' ? 50 : 5000,
        })
        .catch((error: unknown) => error);
      await vi.advanceTimersByTimeAsync(1);
      if (kind === 'cancel') controller.abort();
      await vi.advanceTimersByTimeAsync(1000);
      expect(await pending).toMatchObject({
        sdkCode: kind === 'cancel' ? 'SDK_REQUEST_CANCELLED' : 'SDK_REQUEST_TIMEOUT',
      });
      const list = client.get<unknown[]>('/movements');
      await vi.advanceTimersByTimeAsync(1);
      expect((await list).data).toHaveLength(2);
      expect(client.loading.getSnapshot().activeCount).toBe(0);
      expect(vi.getTimerCount()).toBe(0);
      client.dispose();
    },
  );
});
