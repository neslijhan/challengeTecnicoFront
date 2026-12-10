import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createHttpClient,
  HttpError,
  type HttpMiddleware,
  type HttpTransport,
  type TransportResponse,
} from '../src/index.js';

const ok = { status: 200, headers: {}, body: '{}' };
const nextTurn = () => new Promise<void>((resolve) => setImmediate(resolve));
afterEach(() => vi.useRealTimers());

describe('middleware operation lifetime', () => {
  it.each(['success', 'error'] as const)(
    'rejects a saved next after %s without starting transport',
    async (outcome) => {
      let forward: (() => Promise<TransportResponse>) | undefined;
      const transport = vi.fn<HttpTransport>().mockResolvedValue(ok);
      const client = createHttpClient({
        baseURL: 'https://example.test',
        transport,
        middleware: [
          async (request, next) => {
            forward = () => next(request);
            if (outcome === 'error') throw new HttpError('SDK_CUSTOM_ERROR');
            return ok;
          },
        ],
      });
      try {
        const result = client.get('/');
        if (outcome === 'error')
          await expect(result).rejects.toMatchObject({ sdkCode: 'SDK_CUSTOM_ERROR' });
        else await result;
        expect(client.loading.getSnapshot().activeCount).toBe(0);
        if (!forward) throw new Error('Missing continuation');
        await expect(forward()).rejects.toMatchObject({ sdkCode: 'SDK_MIDDLEWARE_CLOSED' });
        expect(transport).not.toHaveBeenCalled();
      } finally {
        client.dispose();
      }
    },
  );

  it('observes ignored duplicate and late next rejections', async () => {
    let forward: (() => Promise<TransportResponse>) | undefined;
    const transport = vi.fn<HttpTransport>().mockResolvedValue(ok);
    const client = createHttpClient({
      baseURL: 'https://example.test',
      transport,
      middleware: [
        async (request, next) => {
          const result = await next(request);
          void next(request);
          forward = () => next(request);
          return result;
        },
      ],
    });
    try {
      await client.get('/');
      if (!forward) throw new Error('Missing continuation');
      void forward();
      await nextTurn();
      expect(transport).toHaveBeenCalledTimes(1);
    } finally {
      client.dispose();
    }
  });

  it.each([false, true])(
    'aborts pending orphan transport even with upstream catch: %s',
    async (withCatch) => {
      vi.useFakeTimers();
      let signal: AbortSignal | undefined;
      const abort = vi.fn();
      const transport: HttpTransport = (request) => {
        signal = request.signal;
        request.signal.addEventListener('abort', abort, { once: true });
        return new Promise((_, reject) =>
          request.signal.addEventListener('abort', () => reject(request.signal.reason), {
            once: true,
          }),
        );
      };
      const orphan: HttpMiddleware = async (request, next) => {
        void next(request);
        return ok;
      };
      const recover: HttpMiddleware = async (request, next) => {
        try {
          return await next(request);
        } catch {
          return ok;
        }
      };
      const client = createHttpClient({
        baseURL: 'https://example.test',
        transport,
        middleware: withCatch ? [recover, orphan] : [orphan],
      });
      try {
        await expect(client.get('/')).rejects.toMatchObject({
          sdkCode: 'SDK_MIDDLEWARE_INCOMPLETE',
        });
        expect(signal?.aborted).toBe(true);
        expect(signal?.reason).toMatchObject({ sdkCode: 'SDK_MIDDLEWARE_INCOMPLETE' });
        expect(abort).toHaveBeenCalledTimes(1);
        expect(client.loading.getSnapshot().activeCount).toBe(0);
        expect(vi.getTimerCount()).toBe(0);
      } finally {
        client.dispose();
      }
    },
  );

  it('blocks a deferred downstream continuation when an upstream middleware already returned', async () => {
    let resume: (() => void) | undefined;
    const transport = vi.fn<HttpTransport>().mockResolvedValue(ok);
    const client = createHttpClient({
      baseURL: 'https://example.test',
      transport,
      middleware: [
        async (request, next) => {
          void next(request);
          return ok;
        },
        async (request, next) => {
          await new Promise<void>((resolve) => {
            resume = resolve;
          });
          return next(request);
        },
      ],
    });
    try {
      await client.get('/');
      expect(client.loading.getSnapshot().activeCount).toBe(0);
      resume?.();
      await nextTurn();
      expect(transport).not.toHaveBeenCalled();
    } finally {
      client.dispose();
    }
  });

  it('preserves cached responses, middleware order and non-aborted signals after successful completion', async () => {
    const events: string[] = [];
    const signals: AbortSignal[] = [];
    const transport = vi.fn<HttpTransport>(async (request) => {
      signals.push(request.signal);
      events.push('transport');
      return ok;
    });
    const layer =
      (name: string): HttpMiddleware =>
      async (request, next) => {
        events.push(name + ':before');
        signals.push(request.signal);
        const result = request.url.endsWith('/cached') ? ok : await next(request);
        events.push(name + ':after');
        return result;
      };
    const client = createHttpClient({
      baseURL: 'https://example.test',
      transport,
      middleware: [layer('outer'), layer('inner')],
    });
    const loading = vi.fn(() => {
      if (client.loading.getSnapshot().activeCount === 0)
        expect(signals.every((signal) => !signal.aborted)).toBe(true);
    });
    client.loading.subscribe(loading);
    try {
      await client.get('/cached');
      expect(transport).not.toHaveBeenCalled();
      expect(events).toEqual(['outer:before', 'outer:after']);
      events.length = 0;
      await client.get('/network');
      expect(events).toEqual([
        'outer:before',
        'inner:before',
        'transport',
        'inner:after',
        'outer:after',
      ]);
      expect(signals.every((signal) => !signal.aborted)).toBe(true);
      expect(loading).toHaveBeenCalledTimes(5);
    } finally {
      client.dispose();
    }
  });

  it.each(['timeout', 'external', 'dispose'] as const)(
    'closes saved continuations while middleware is still waiting after %s',
    async (cause) => {
      vi.useFakeTimers();
      const external = new AbortController();
      let forward: (() => Promise<TransportResponse>) | undefined;
      let complete: ((response: TransportResponse) => void) | undefined;
      const transport = vi.fn<HttpTransport>().mockResolvedValue(ok);
      const client = createHttpClient({
        baseURL: 'https://example.test',
        transport,
        middleware: [
          (request, next) => {
            forward = () => next(request);
            return new Promise((resolve) => {
              complete = resolve;
            });
          },
        ],
      });
      try {
        const result = client
          .get('/', { timeout: 10, signal: external.signal })
          .catch((error: unknown) => error);
        await Promise.resolve();
        if (cause === 'timeout') await vi.advanceTimersByTimeAsync(10);
        else if (cause === 'external') external.abort();
        else client.dispose();
        expect(await result).toMatchObject({
          sdkCode: cause === 'timeout' ? 'SDK_REQUEST_TIMEOUT' : 'SDK_REQUEST_CANCELLED',
        });
        if (!forward) throw new Error('Missing continuation');
        await expect(forward()).rejects.toMatchObject({ sdkCode: 'SDK_MIDDLEWARE_CLOSED' });
        complete?.(ok);
        expect(transport).not.toHaveBeenCalled();
        expect(client.loading.getSnapshot().activeCount).toBe(0);
        expect(vi.getTimerCount()).toBe(0);
      } finally {
        client.dispose();
      }
    },
  );

  it('keeps a concurrent valid operation active when another operation abandons its transport', async () => {
    let started: (() => void) | undefined;
    const waiting = new Promise<void>((resolve) => {
      started = resolve;
    });
    let complete: ((response: TransportResponse) => void) | undefined;
    const signals = new Map<string, AbortSignal>();
    const client = createHttpClient({
      baseURL: 'https://example.test',
      transport: (request) => {
        signals.set(request.url, request.signal);
        if (request.url.endsWith('/valid')) {
          started?.();
          return new Promise((resolve) => {
            complete = resolve;
          });
        }
        return new Promise((_, reject) =>
          request.signal.addEventListener('abort', () => reject(request.signal.reason), {
            once: true,
          }),
        );
      },
      middleware: [
        async (request, next) => {
          if (request.url.endsWith('/orphan')) {
            void next(request);
            return ok;
          }
          return next(request);
        },
      ],
    });
    try {
      const valid = client.get('/valid');
      await waiting;
      await expect(client.get('/orphan')).rejects.toMatchObject({
        sdkCode: 'SDK_MIDDLEWARE_INCOMPLETE',
      });
      expect(client.loading.getSnapshot().activeCount).toBe(1);
      expect(signals.get('https://example.test/valid')?.aborted).toBe(false);
      expect(signals.get('https://example.test/orphan')?.aborted).toBe(true);
      complete?.(ok);
      await expect(valid).resolves.toMatchObject({ status: 200 });
      expect(client.loading.getSnapshot().activeCount).toBe(0);
    } finally {
      client.dispose();
    }
  });
});
