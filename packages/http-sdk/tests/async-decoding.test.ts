import { afterEach, describe, expect, expectTypeOf, it, vi } from 'vitest';
import { firstValueFrom } from 'rxjs';
import { createHttpClient, type HttpResponse } from '../src/index.js';
import { createObservableHttpClient } from '../src/rxjs/index.js';

const rawResponse = { status: 200, headers: {}, body: '{"id":"a1"}' };
const account = { id: 'a1' };
const flush = () => new Promise<void>((resolve) => setImmediate(resolve));

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
}

afterEach(() => vi.useRealTimers());

describe('synchronous and asynchronous response decoding', () => {
  it.each(['get', 'post', 'put', 'delete'] as const)(
    '%s delivers the resolved model and infers its type from an async decoder',
    async (method) => {
      const client = createHttpClient({
        baseURL: 'https://example.test',
        transport: async () => rawResponse,
      });
      const options = { decode: async () => account };
      const operations = {
        get: () => client.get('/accounts/a1', options),
        post: () => client.post('/accounts', {}, options),
        put: () => client.put('/accounts/a1', {}, options),
        delete: () => client.delete('/accounts/a1', options),
      };
      const response = await operations[method]();
      expectTypeOf(response).toEqualTypeOf<HttpResponse<{ id: string }>>();
      expect(response.data).toEqual(account);
      expect(response.data).not.toBeInstanceOf(Promise);
      client.dispose();
    },
  );

  it('preserves synchronous decoders and waits for asynchronous ones before clearing loading', async () => {
    const client = createHttpClient({
      baseURL: 'https://example.test',
      transport: async () => rawResponse,
    });
    expect((await client.get('/', { decode: () => account })).data).toEqual(account);
    const started = deferred<void>();
    const decoded = deferred<typeof account>();
    const request = client.get('/', {
      decode: () => {
        started.resolve();
        return decoded.promise;
      },
    });
    await started.promise;
    expect(client.loading.getSnapshot().activeCount).toBe(1);
    decoded.resolve(account);
    expect((await request).data).toEqual(account);
    expect(client.loading.getSnapshot().activeCount).toBe(0);
    client.dispose();
  });

  it.each(['synchronous', 'asynchronous'] as const)(
    'normalizes %s decoder failures without exposing their messages',
    async (kind) => {
      const client = createHttpClient({
        baseURL: 'https://example.test',
        transport: async () => rawResponse,
      });
      const failure = new Error('private validation details');
      const decode =
        kind === 'synchronous'
          ? () => {
              throw failure;
            }
          : async () => {
              throw failure;
            };
      await expect(client.get('/', { decode })).rejects.toMatchObject({
        sdkCode: 'SDK_RESPONSE_INVALID',
        kind: 'validation',
        message: 'La respuesta no cumple el contrato esperado.',
      });
      expect(client.loading.getSnapshot().activeCount).toBe(0);
      client.dispose();
    },
  );

  for (const ending of ['resolve', 'reject'] as const) {
    it.each(['timeout', 'external', 'dispose'] as const)(
      `ignores a decoder that later ${ending}s after %s and releases operation resources`,
      async (cause) => {
        vi.useFakeTimers();
        const external = new AbortController();
        const removeListener = vi.spyOn(external.signal, 'removeEventListener');
        const started = deferred<void>();
        const decoded = deferred<typeof account>();
        const client = createHttpClient({
          baseURL: 'https://example.test',
          transport: async () => rawResponse,
        });
        const request = client.get('/', {
          signal: external.signal,
          timeout: 50,
          decode: () => {
            started.resolve();
            return decoded.promise;
          },
        });
        const rejected = expect(request).rejects.toMatchObject({
          sdkCode: cause === 'timeout' ? 'SDK_REQUEST_TIMEOUT' : 'SDK_REQUEST_CANCELLED',
        });
        await started.promise;
        if (cause === 'timeout') await vi.advanceTimersByTimeAsync(50);
        else if (cause === 'external') external.abort();
        else client.dispose();
        await rejected;
        expect(client.loading.getSnapshot().activeCount).toBe(0);
        expect(removeListener).toHaveBeenCalled();
        expect(vi.getTimerCount()).toBe(0);
        if (ending === 'resolve') decoded.resolve(account);
        else decoded.reject(new Error('late private failure'));
        await vi.advanceTimersByTimeAsync(0);
        if (cause !== 'dispose') {
          expect((await client.get('/', { decode: () => account })).data).toEqual(account);
        }
        expect(client.loading.getSnapshot().activeCount).toBe(0);
        client.dispose();
      },
    );
  }

  it.each([
    { status: 204, headers: {}, body: '' },
    { status: 200, headers: {}, body: '   ' },
    { status: 503, headers: {}, body: '{"code":"UNAVAILABLE"}' },
  ])('skips the async decoder for empty or failed HTTP responses ($status)', async (response) => {
    const decode = vi.fn(async () => account);
    const client = createHttpClient({
      baseURL: 'https://example.test',
      transport: async () => response,
    });
    if (response.status === 503) {
      await expect(client.get('/', { decode })).rejects.toMatchObject({
        sdkCode: 'SDK_HTTP_FAILURE',
      });
    } else {
      expect((await client.get('/', { decode })).data).toBeUndefined();
    }
    expect(decode).not.toHaveBeenCalled();
    client.dispose();
  });

  it('delivers the resolved model through the optional Observable adapter', async () => {
    const client = createObservableHttpClient(
      createHttpClient({
        baseURL: 'https://example.test',
        transport: async () => rawResponse,
      }),
    );
    const response = await firstValueFrom(client.get('/', { decode: async () => account }));
    expectTypeOf(response).toEqualTypeOf<HttpResponse<{ id: string }>>();
    expect(response.data).toEqual(account);
    client.dispose();
  });

  it('unsubscribes during async decoding without delivering late data or errors', async () => {
    const client = createObservableHttpClient(
      createHttpClient({
        baseURL: 'https://example.test',
        transport: async () => rawResponse,
      }),
    );
    const started = deferred<void>();
    const decoded = deferred<typeof account>();
    const next = vi.fn();
    const error = vi.fn();
    const subscription = client
      .get('/', {
        decode: () => {
          started.resolve();
          return decoded.promise;
        },
      })
      .subscribe({ next, error });
    await started.promise;
    subscription.unsubscribe();
    await flush();
    decoded.reject(new Error('late private failure'));
    await flush();
    expect(next).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
    expect(client.loading.getSnapshot().activeCount).toBe(0);
    client.dispose();
  });
});
