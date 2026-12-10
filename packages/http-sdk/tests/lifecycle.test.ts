import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createHttpClient,
  HttpError,
  isHttpError,
  isHttpErrorData,
  parseHttpError,
  type HttpTransport,
} from '../src/index.js';
const ok = { status: 200, headers: {}, body: '{}' };
afterEach(() => vi.useRealTimers());

describe('independent client lifetimes', () => {
  it.each([
    [new Error('private middleware failure'), 'SDK_UNKNOWN_FAILURE'],
    [new HttpError('SDK_RESPONSE_INVALID'), 'SDK_RESPONSE_INVALID'],
  ] as const)('aborts abandoned forwarding while preserving %s', async (failure, sdkCode) => {
    vi.useFakeTimers();
    let transportSignal: AbortSignal | undefined;
    const external = new AbortController();
    const remove = vi.spyOn(external.signal, 'removeEventListener');
    const aborted = vi.fn();
    const client = createHttpClient({
      baseURL: 'https://example.test',
      transport: (request) => {
        if (!request.url.endsWith('/fail')) return Promise.resolve(ok);
        transportSignal = request.signal;
        return new Promise((_, reject) => {
          request.signal.addEventListener(
            'abort',
            () => {
              aborted();
              reject(request.signal.reason);
            },
            { once: true },
          );
        });
      },
      middleware: [
        async (request, next) => {
          const pending = next(request);
          if (request.url.endsWith('/fail')) throw failure;
          return pending;
        },
      ],
    });
    const result: unknown = await client
      .get('/fail', { signal: external.signal })
      .catch((error: unknown) => error);
    expect(result).toMatchObject({ sdkCode });
    if (failure instanceof HttpError) expect(result).toBe(failure);
    else expect(JSON.stringify(result)).not.toContain('private');
    expect(transportSignal?.aborted).toBe(true);
    expect(external.signal.aborted).toBe(false);
    expect(aborted).toHaveBeenCalledTimes(1);
    expect(remove).toHaveBeenCalledWith('abort', expect.any(Function));
    expect(vi.getTimerCount()).toBe(0);
    expect(client.loading.getSnapshot().activeCount).toBe(0);
    expect((await client.get('/healthy')).status).toBe(200);
    client.dispose();
    expect(aborted).toHaveBeenCalledTimes(1);
  });

  it('disposes concurrent operations, aborts transport, clears observers and leaves another client usable', async () => {
    vi.useFakeTimers();
    const signals: AbortSignal[] = [];
    const transport: HttpTransport = (request) => {
      signals.push(request.signal);
      return new Promise(() => {});
    };
    const a = createHttpClient({ baseURL: 'https://a.test', transport });
    const b = createHttpClient({ baseURL: 'https://b.test', transport: async () => ok });
    const listener = vi.fn();
    a.loading.subscribe(listener);
    const pending = Array.from({ length: 50 }, (_, id) => a.get('/' + id).catch((error) => error));
    await Promise.resolve();
    a.dispose();
    a.dispose();
    expect(a.loading.getSnapshot()).toEqual({ activeCount: 0, isLoading: false });
    const results = await Promise.all(pending);
    expect(
      results.every((error) => isHttpError(error) && error.sdkCode === 'SDK_REQUEST_CANCELLED'),
    ).toBe(true);
    expect(signals.every((signal) => signal.aborted)).toBe(true);
    const notifications = listener.mock.calls.length;
    await expect(a.get('/')).rejects.toMatchObject({ sdkCode: 'SDK_CLIENT_DISPOSED' });
    expect(listener.mock.calls.length).toBe(notifications);
    expect((await b.get('/')).status).toBe(200);
    b.dispose();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('allows disposal from an observer without starting transport or repeating final notifications', async () => {
    const transport = vi.fn<HttpTransport>().mockResolvedValue(ok);
    const client = createHttpClient({ baseURL: 'https://example.test', transport });
    client.loading.subscribe((snapshot) => {
      if (snapshot.isLoading) client.dispose();
    });
    const observer = vi.fn();
    client.loading.subscribe(observer);
    await expect(client.get('/')).rejects.toMatchObject({ sdkCode: 'SDK_REQUEST_CANCELLED' });
    expect(transport).not.toHaveBeenCalled();
    expect(observer.mock.calls.map(([snapshot]) => snapshot.activeCount)).toEqual([0, 0]);
  });

  it('does not invoke transport when delayed middleware resumes after disposal', async () => {
    let resume!: () => void;
    const transport = vi.fn<HttpTransport>().mockResolvedValue(ok);
    const client = createHttpClient({
      baseURL: 'https://example.test',
      transport,
      middleware: [
        async (request, next) => {
          await new Promise<void>((resolve) => {
            resume = resolve;
          });
          return next(request);
        },
      ],
    });
    const pending = client.get('/').catch((error) => error);
    await Promise.resolve();
    client.dispose();
    expect((await pending).sdkCode).toBe('SDK_REQUEST_CANCELLED');
    resume();
    await new Promise<void>((resolve) => setImmediate(resolve));
    expect(transport).not.toHaveBeenCalled();
  });

  it('isolates headers, URLs and observer lifetimes across remounts', async () => {
    const requests = vi.fn<HttpTransport>().mockResolvedValue(ok);
    const a = createHttpClient({
      baseURL: 'https://a.test/api',
      headers: { 'x-app': 'a' },
      transport: requests,
    });
    const b = createHttpClient({
      baseURL: 'https://b.test/api',
      headers: { 'x-app': 'b' },
      transport: requests,
    });
    await Promise.all([a.get('/items'), b.get('/items')]);
    expect(requests.mock.calls.map(([request]) => [request.url, request.headers['x-app']])).toEqual(
      [
        ['https://a.test/api/items', 'a'],
        ['https://b.test/api/items', 'b'],
      ],
    );
    a.dispose();
    b.dispose();
    const listener = vi.fn();
    const off = a.loading.subscribe(listener);
    off();
    expect(listener).toHaveBeenCalledExactlyOnceWith({ activeCount: 0, isLoading: false });
    const remounted = createHttpClient({ baseURL: 'https://a.test/api', transport: requests });
    expect((await remounted.get('/items')).status).toBe(200);
    remounted.dispose();
  });
});

describe('versioned error boundary', () => {
  it('roundtrips JSON without exposing custom messages, extra payloads or stacks', () => {
    const error = new HttpError('network', 'secret-token', {
      code: 'TRANSPORT_FAILURE',
      correlationId: 'demo-1',
    });
    const json = JSON.stringify(error);
    expect(json).not.toContain('secret-token');
    expect(json).not.toContain('stack');
    const data: unknown = JSON.parse(json);
    expect(isHttpErrorData(data)).toBe(true);
    expect(isHttpError(data)).toBe(false);
    expect(parseHttpError(data)).toMatchObject({
      kind: 'network',
      sdkCode: 'SDK_CUSTOM_ERROR',
      details: { code: 'TRANSPORT_FAILURE' },
    });
    const http = new HttpError('SDK_HTTP_FAILURE', { status: 503, code: 'DEMO_FAILURE' });
    expect(parseHttpError(http.toJSON())).toMatchObject({
      message: 'El servicio respondió con estado 503.',
      details: { code: 'DEMO_FAILURE' },
    });
  });

  it('rejects malformed, unsupported and inconsistent envelopes', () => {
    const data = new HttpError('SDK_REQUEST_TIMEOUT').toJSON();
    for (const value of [
      null,
      {},
      { ...data, version: 2 },
      { ...data, sdkCode: 'SDK_FUTURE_CODE' },
      { ...data, kind: 'network' },
      { ...data, details: { status: 999 } },
      { ...data, details: [] },
      { ...data, details: { code: 'private value' } },
      { ...data, details: { token: 'secret' } },
      { ...data, details: { correlationId: '\ninvalid' } },
      new Proxy(
        {},
        {
          get() {
            throw new Error();
          },
        },
      ),
    ]) {
      expect(isHttpErrorData(value)).toBe(false);
      expect(parseHttpError(value)).toBeUndefined();
      expect(isHttpError(value)).toBe(false);
    }
  });
});
