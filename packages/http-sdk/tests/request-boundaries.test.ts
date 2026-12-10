import { describe, expect, it, vi } from 'vitest';
import { createHttpClient, type HttpTransport } from '../src/index.js';

const ok = { status: 200, headers: {}, body: '{"id":"a1"}' };

describe('final middleware URL boundary', () => {
  it.each([
    'https://outside.example.test/api/v1/accounts',
    'http://example.test/api/v1/accounts',
    'https://example.test:8443/api/v1/accounts',
    'https://example.test/api/v2/accounts',
    'https://example.test/api/v10/accounts',
    'https://example.test/api/v1/../admin',
    'https://example.test/api/v1/%2e%2e/admin',
    'https://user:secret@example.test/api/v1/accounts',
    'https://example.test/api/v1/accounts#fragment',
    'https://example.test/api/v1/accounts#',
    '/api/v1/accounts',
    'not a URL',
  ])('rejects rewritten URL %s before forwarding credentials', async (url) => {
    const transport = vi.fn<HttpTransport>().mockResolvedValue(ok);
    const client = createHttpClient({
      baseURL: 'https://example.test/api/v1',
      headers: { authorization: 'Bearer demo' },
      transport,
      middleware: [(request, next) => next({ ...request, url })],
    });
    await expect(client.get('/accounts')).rejects.toMatchObject({
      sdkCode: 'SDK_INVALID_ENDPOINT',
      kind: 'validation',
    });
    expect(transport).not.toHaveBeenCalled();
    expect(client.loading.getSnapshot().activeCount).toBe(0);
    client.dispose();
  });

  it.each([
    ['https://example.test/api/v1/accounts?page=2', 'https://example.test/api/v1/accounts?page=2'],
    ['https://example.test/api/v1', 'https://example.test/api/v1'],
    ['https://example.test/api/v1/items/../accounts', 'https://example.test/api/v1/accounts'],
  ])('allows rewritten URL %s inside the configured boundary', async (url, expected) => {
    const transport = vi.fn<HttpTransport>().mockResolvedValue(ok);
    const client = createHttpClient({
      baseURL: 'https://example.test/api/v1/',
      transport,
      middleware: [(request, next) => next({ ...request, url })],
    });
    expect((await client.get('/items')).status).toBe(200);
    expect(transport).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ url: expected }));
    client.dispose();
  });
});

describe('response options captured at request start', () => {
  it.each([false, true])('preserves the decoder receiver (async: %s)', async (asynchronous) => {
    class Options {
      #expectedId = 'a1';

      decode(value: unknown) {
        expect(this).toBe(options);
        expect(value).toEqual({ id: this.#expectedId });
        const account = { id: this.#expectedId };
        return asynchronous ? Promise.resolve(account) : account;
      }
    }
    const options = new Options();
    const client = createHttpClient({
      baseURL: 'https://example.test',
      transport: async () => ok,
    });
    try {
      expect((await client.get('/accounts', options)).data).toEqual({ id: 'a1' });
    } finally {
      client.dispose();
    }
  });

  for (const asynchronous of [false, true]) {
    it.each(['get', 'post', 'put', 'delete'] as const)(
      `%s preserves the original ${asynchronous ? 'async' : 'sync'} decoder after options change`,
      async (method) => {
        const decode = vi.fn<(value: unknown) => never>(() => {
          throw new Error('Invalid account');
        });
        const options: { decode?: (value: unknown) => unknown } = {
          decode: asynchronous ? async (value) => decode(value) : decode,
        };
        const client = createHttpClient({
          baseURL: 'https://example.test',
          transport: async () => ok,
        });
        const operations = {
          get: () => client.get('/accounts', options),
          post: () => client.post('/accounts', {}, options),
          put: () => client.put('/accounts/a1', {}, options),
          delete: () => client.delete('/accounts/a1', options),
        };
        const pending = operations[method]();
        delete options.decode;
        await expect(pending).rejects.toMatchObject({ sdkCode: 'SDK_RESPONSE_INVALID' });
        expect(decode).toHaveBeenCalledExactlyOnceWith({ id: 'a1' });
        expect(client.loading.getSnapshot().activeCount).toBe(0);
        client.dispose();
      },
    );
  }

  it('keeps a request decoder independent from the next request using the same options', async () => {
    const original = vi.fn(() => ({ id: 'original' }));
    const replacement = vi.fn(() => ({ id: 'replacement' }));
    const options = { decode: original };
    const client = createHttpClient({
      baseURL: 'https://example.test',
      transport: async () => ok,
    });
    const first = client.get('/accounts/a1', options);
    options.decode = replacement;
    const second = client.get('/accounts/a2', options);
    expect((await first).data).toEqual({ id: 'original' });
    expect((await second).data).toEqual({ id: 'replacement' });
    expect(original).toHaveBeenCalledOnce();
    expect(replacement).toHaveBeenCalledOnce();
    client.dispose();
  });

  it.each([
    ['json', 'text', { id: 'a1' }],
    ['text', 'empty', ok.body],
    ['empty', 'json', undefined],
  ] as const)(
    'preserves responseType %s when changed to %s during a request',
    async (initial, changed, expected) => {
      const options: { responseType: 'json' | 'text' | 'empty' } = { responseType: initial };
      const client = createHttpClient({
        baseURL: 'https://example.test',
        transport: async () => ok,
      });
      const pending = client.get('/accounts', options);
      options.responseType = changed;
      expect((await pending).data).toEqual(expected);
      client.dispose();
    },
  );
});
