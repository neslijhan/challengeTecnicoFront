import { afterEach, describe, expect, it, vi } from 'vitest';
import { firstValueFrom } from 'rxjs';
import {
  createHttpClient,
  type HeaderMap,
  type HttpTransport,
  type RequestOptions,
} from '../src/index.js';
import { createObservableHttpClient, type ObservableHttpClient } from '../src/rxjs/index.js';

const response = { status: 200, headers: {}, body: '{"id":"a1"}' };
const methods = ['get', 'post', 'put', 'delete'] as const;
type Account = { id: string };

function operation(
  client: ObservableHttpClient,
  method: (typeof methods)[number],
  options: RequestOptions<Account>,
) {
  const operations = {
    get: () => client.get('/accounts', options),
    post: () => client.post('/accounts', { name: 'Demo' }, options),
    put: () => client.put('/accounts', { name: 'Demo' }, options),
    delete: () => client.delete('/accounts', options),
  };
  return operations[method]();
}

afterEach(() => vi.useRealTimers());

describe('RxJS request options', () => {
  it.each(methods)('%s preserves the original receiver of an inherited decoder', async (method) => {
    class Options {
      #expectedId = 'a1';

      async decode(value: unknown) {
        expect(this).toBe(options);
        expect(value).toEqual({ id: this.#expectedId });
        return { id: this.#expectedId };
      }
    }
    const options = Object.freeze(new Options());
    const client = createObservableHttpClient(
      createHttpClient({ baseURL: 'https://example.test', transport: async () => response }),
    );
    try {
      const pending = operation(client, method, options);
      expect((await firstValueFrom(pending)).data).toEqual({ id: 'a1' });
      expect((await firstValueFrom(pending)).data).toEqual({ id: 'a1' });
      expect(Object.hasOwn(options, 'decode')).toBe(false);
      expect(Object.hasOwn(options, 'signal')).toBe(false);
    } finally {
      client.dispose();
    }
  });

  for (const source of ['literal', 'class'] as const) {
    it.each(methods)(`%s preserves headers and other options from a ${source}`, async (method) => {
      const headers = vi.fn(() => ({
        Authorization: 'Bearer operation',
        'X-Correlation-ID': 'demo-123',
      }));
      const decode = vi.fn((value: unknown) => {
        if (value !== response.body) throw new Error('Expected the text response');
        return { id: 'a1' };
      });
      class Options implements RequestOptions<Account> {
        get headers() {
          return headers();
        }
        get query() {
          return { page: 2 };
        }
        get timeout() {
          return 0;
        }
        get responseType() {
          return 'text' as const;
        }
        decode(value: unknown) {
          return decode(value);
        }
      }
      const options =
        source === 'class'
          ? new Options()
          : {
              get headers() {
                return headers();
              },
              query: { page: 2 },
              timeout: 0,
              responseType: 'text' as const,
              decode,
            };
      const transport = vi.fn<HttpTransport>().mockResolvedValue(response);
      const client = createObservableHttpClient(
        createHttpClient({
          baseURL: 'https://example.test/api',
          headers: { authorization: 'Bearer default', 'x-default': 'preserved' },
          transport,
        }),
      );
      try {
        const pending = operation(client, method, options);
        expect(headers).not.toHaveBeenCalled();
        const result = await firstValueFrom(pending);
        expect(transport).toHaveBeenCalledExactlyOnceWith(
          expect.objectContaining({
            method: method.toUpperCase(),
            url: 'https://example.test/api/accounts?page=2',
            headers: expect.objectContaining({
              authorization: 'Bearer operation',
              'x-correlation-id': 'demo-123',
              'x-default': 'preserved',
            }),
          }),
        );
        expect(result.data).toEqual({ id: 'a1' });
        expect(decode).toHaveBeenCalledExactlyOnceWith(response.body);
        expect(client.loading.getSnapshot().activeCount).toBe(0);
      } finally {
        client.dispose();
      }
    });
  }

  it.each(methods)('%s executes a rejecting decoder inherited from a class', async (method) => {
    class Options {
      decode(): Account {
        throw new Error('Invalid account');
      }
    }
    const client = createObservableHttpClient(
      createHttpClient({
        baseURL: 'https://example.test',
        transport: async () => response,
      }),
    );
    try {
      await expect(firstValueFrom(operation(client, method, new Options()))).rejects.toMatchObject({
        sdkCode: 'SDK_RESPONSE_INVALID',
      });
      expect(client.loading.getSnapshot().activeCount).toBe(0);
    } finally {
      client.dispose();
    }
  });

  it('honors a timeout inherited from options', async () => {
    vi.useFakeTimers();
    class Options {
      get timeout() {
        return 5;
      }
    }
    const transport = vi.fn<HttpTransport>(() => new Promise(() => {}));
    const client = createObservableHttpClient(
      createHttpClient({ baseURL: 'https://example.test', transport }),
    );
    try {
      const pending = firstValueFrom(client.get('/accounts', new Options()));
      const rejected = expect(pending).rejects.toMatchObject({ sdkCode: 'SDK_REQUEST_TIMEOUT' });
      await vi.advanceTimersByTimeAsync(5);
      await rejected;
      expect(transport.mock.calls[0]?.[0].signal.aborted).toBe(true);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      client.dispose();
    }
  });

  it('reads fresh headers for each subscription without modifying the options', async () => {
    let token = 'first';
    class Options {
      get headers() {
        return { authorization: `Bearer ${token}` };
      }
    }
    const options = Object.freeze(new Options());
    const transport = vi.fn<HttpTransport>().mockResolvedValue(response);
    const client = createObservableHttpClient(
      createHttpClient({ baseURL: 'https://example.test', transport }),
    );
    try {
      const request = client.get('/accounts', options);
      await firstValueFrom(request);
      token = 'second';
      await firstValueFrom(request);
      expect(transport.mock.calls.map(([request]) => request.headers['authorization'])).toEqual([
        'Bearer first',
        'Bearer second',
      ]);
      expect(Object.hasOwn(options, 'signal')).toBe(false);
    } finally {
      client.dispose();
    }
  });

  it('cleans external listeners when an inherited headers getter throws', async () => {
    const external = new AbortController();
    const remove = vi.spyOn(external.signal, 'removeEventListener');
    class Options {
      get signal() {
        return external.signal;
      }
      get headers(): HeaderMap {
        throw new Error('Unavailable headers');
      }
    }
    const transport = vi.fn<HttpTransport>().mockResolvedValue(response);
    const client = createObservableHttpClient(
      createHttpClient({ baseURL: 'https://example.test', transport }),
    );
    try {
      await expect(firstValueFrom(client.get('/accounts', new Options()))).rejects.toThrow(
        'Unavailable headers',
      );
      expect(transport).not.toHaveBeenCalled();
      expect(remove).toHaveBeenCalledOnce();
    } finally {
      client.dispose();
    }
  });
});
