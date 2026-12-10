import { afterEach, describe, expect, it, vi } from 'vitest';
import { createHttpClient, type HttpTransport } from '../src/index.js';

const ok = { status: 200, headers: {}, body: '{}' };
afterEach(() => vi.useRealTimers());

describe('base URL delimiters', () => {
  it.each(['?', '#', '?value=1', '#section'])('rejects a base containing %s', (delimiter) => {
    expect(() =>
      createHttpClient({ baseURL: 'https://example.test/api' + delimiter }),
    ).toThrowError(expect.objectContaining({ sdkCode: 'SDK_INVALID_BASE_URL' }));
  });

  it.each(['%3F', '%23'])('preserves an encoded %s inside the base path', async (delimiter) => {
    const transport = vi.fn<HttpTransport>().mockResolvedValue(ok);
    const client = createHttpClient({ baseURL: 'https://example.test/api' + delimiter, transport });
    await client.get('/accounts');
    expect(transport.mock.calls[0]?.[0].url).toBe(
      'https://example.test/api' + delimiter + '/accounts',
    );
    client.dispose();
  });
});

describe('HTTP status boundary', () => {
  it.each([NaN, Infinity, 200.5, 99, 600])(
    'rejects invalid status %s before decoding',
    async (status) => {
      vi.useFakeTimers();
      const external = new AbortController();
      const remove = vi.spyOn(external.signal, 'removeEventListener');
      const decode = vi.fn();
      const client = createHttpClient({
        baseURL: 'https://example.test',
        transport: async () => ({ ...ok, status }),
      });
      try {
        for (const options of [{}, { responseType: 'empty' as const }, { decode }]) {
          await expect(
            client.get('/', { ...options, signal: external.signal }),
          ).rejects.toMatchObject({
            sdkCode: 'SDK_RESPONSE_INVALID',
            kind: 'validation',
          });
          expect(client.loading.getSnapshot().activeCount).toBe(0);
          expect(vi.getTimerCount()).toBe(0);
        }
        expect(decode).not.toHaveBeenCalled();
        expect(remove).toHaveBeenCalledTimes(3);
        expect(external.signal.aborted).toBe(false);
      } finally {
        client.dispose();
      }
    },
  );

  it.each([200, 201, 204, 299])('preserves successful status %s', async (status) => {
    const client = createHttpClient({
      baseURL: 'https://example.test',
      transport: async () => ({ ...ok, status }),
    });
    try {
      expect((await client.get('/')).status).toBe(status);
      expect(client.loading.getSnapshot().activeCount).toBe(0);
    } finally {
      client.dispose();
    }
  });

  it.each([100, 199, 300, 400, 503, 599])(
    'preserves HTTP failure classification for %s',
    async (status) => {
      const client = createHttpClient({
        baseURL: 'https://example.test',
        transport: async () => ({ ...ok, status, body: 'not JSON' }),
      });
      try {
        await expect(client.get('/')).rejects.toMatchObject({
          sdkCode: 'SDK_HTTP_FAILURE',
          details: { status },
        });
        expect(client.loading.getSnapshot().activeCount).toBe(0);
      } finally {
        client.dispose();
      }
    },
  );
});
