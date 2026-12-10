import { afterEach, describe, expect, it, vi } from 'vitest';
import { createHttpClient, type HttpTransport, type HttpMiddleware } from '../src/index.js';

const ok = { status: 200, headers: {}, body: '{}' };
afterEach(() => vi.useRealTimers());

describe('HTTP operation lifetime ownership', () => {
  it.each(['body', 'headers', 'signal'] as const)(
    'stops a request disposed while reading its %s during preparation',
    async (phase) => {
      vi.useFakeTimers();
      const external = new AbortController();
      const remove = vi.spyOn(external.signal, 'removeEventListener');
      const transport = vi.fn<HttpTransport>().mockResolvedValue(ok);
      const middleware = vi.fn<HttpMiddleware>((request, next) => next(request));
      const client = createHttpClient({
        baseURL: 'https://example.test',
        transport,
        middleware: [middleware],
      });
      const loading = vi.fn();
      client.loading.subscribe(loading);
      const operations = {
        body: () =>
          client.post(
            '/items',
            {
              toJSON() {
                client.dispose();
                return { amount: 100 };
              },
            },
            { signal: external.signal },
          ),
        headers: () =>
          client.get('/items', {
            headers: {
              get 'x-demo'() {
                client.dispose();
                return 'value';
              },
            },
            signal: external.signal,
          }),
        signal: () =>
          client.get('/items', {
            get signal() {
              client.dispose();
              return external.signal;
            },
          }),
      };
      await expect(operations[phase]()).rejects.toMatchObject({ sdkCode: 'SDK_REQUEST_CANCELLED' });
      expect(transport).not.toHaveBeenCalled();
      expect(middleware).not.toHaveBeenCalled();
      expect(client.loading.getSnapshot().activeCount).toBe(0);
      expect(loading).toHaveBeenCalledTimes(1);
      expect(external.signal.aborted).toBe(false);
      expect(remove).toHaveBeenCalled();
      expect(vi.getTimerCount()).toBe(0);
      await expect(client.get('/items')).rejects.toMatchObject({ sdkCode: 'SDK_CLIENT_DISPOSED' });
    },
  );

  it.each(['timeout', 'external', 'dispose'] as const)(
    'retains the SDK signal through middleware and aborts transport after %s',
    async (cause) => {
      vi.useFakeTimers();
      const external = new AbortController();
      const replacement = new AbortController();
      let sdkSignal: AbortSignal | undefined;
      let downstreamSignal: AbortSignal | undefined;
      let transportSignal: AbortSignal | undefined;
      const client = createHttpClient({
        baseURL: 'https://example.test',
        transport: (request) => {
          transportSignal = request.signal;
          return new Promise((_, reject) =>
            request.signal.addEventListener('abort', () => reject(request.signal.reason), {
              once: true,
            }),
          );
        },
        middleware: [
          (request, next) => {
            sdkSignal = request.signal;
            return next({ ...request, signal: replacement.signal });
          },
          (request, next) => {
            downstreamSignal = request.signal;
            return next(request);
          },
        ],
      });
      const pending = client
        .get('/items', { signal: external.signal, timeout: 10 })
        .catch((error: unknown) => error);
      await Promise.resolve();
      if (cause === 'timeout') await vi.advanceTimersByTimeAsync(10);
      else if (cause === 'external') external.abort();
      else client.dispose();
      expect(await pending).toMatchObject({
        sdkCode: cause === 'timeout' ? 'SDK_REQUEST_TIMEOUT' : 'SDK_REQUEST_CANCELLED',
      });
      expect(downstreamSignal).toBe(sdkSignal);
      expect(transportSignal).toBe(sdkSignal);
      expect(transportSignal?.aborted).toBe(true);
      expect(replacement.signal.aborted).toBe(false);
      expect(external.signal.aborted).toBe(cause === 'external');
      expect(client.loading.getSnapshot().activeCount).toBe(0);
      expect(vi.getTimerCount()).toBe(0);
      client.dispose();
    },
  );

  it('checks cancellation after reading headers supplied by middleware and before transport', async () => {
    const transport = vi.fn<HttpTransport>().mockResolvedValue(ok);
    const client = createHttpClient({
      baseURL: 'https://example.test',
      transport,
      middleware: [
        (request, next) =>
          next({
            ...request,
            headers: {
              get 'x-demo'() {
                client.dispose();
                return 'value';
              },
            },
          }),
      ],
    });
    await expect(client.get('/items')).rejects.toMatchObject({ sdkCode: 'SDK_REQUEST_CANCELLED' });
    expect(transport).not.toHaveBeenCalled();
    expect(client.loading.getSnapshot().activeCount).toBe(0);
  });

  it('does not send delayed middleware after disposal even if it forwards a fresh signal', async () => {
    let resume: (() => void) | undefined;
    const replacement = new AbortController();
    const transport = vi.fn<HttpTransport>().mockResolvedValue(ok);
    const client = createHttpClient({
      baseURL: 'https://example.test',
      transport,
      middleware: [
        async (request, next) => {
          await new Promise<void>((resolve) => {
            resume = resolve;
          });
          return next({ ...request, signal: replacement.signal });
        },
      ],
    });
    const pending = client.get('/items').catch((error: unknown) => error);
    await Promise.resolve();
    client.dispose();
    expect(await pending).toMatchObject({ sdkCode: 'SDK_REQUEST_CANCELLED' });
    resume?.();
    await new Promise<void>((resolve) => setImmediate(resolve));
    expect(transport).not.toHaveBeenCalled();
    expect(replacement.signal.aborted).toBe(false);
  });
});
