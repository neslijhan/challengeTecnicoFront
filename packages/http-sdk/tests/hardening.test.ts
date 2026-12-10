import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createHttpClient,
  HttpError,
  SDK_ERROR_CATALOG,
  type HttpTransport,
  type HeaderMap,
} from '../src/index.js';

const ok = { status: 200, headers: {}, body: '{}' };
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('configuration boundaries', () => {
  it.each([-1, 0.5, NaN, Infinity, 2_147_483_648])(
    'rejects unsupported timeout %s before transport',
    async (timeout) => {
      const transport = vi.fn<HttpTransport>().mockResolvedValue(ok);
      expect(() =>
        createHttpClient({ baseURL: 'https://example.test', timeout, transport }),
      ).toThrowError(
        expect.objectContaining({ sdkCode: 'SDK_INVALID_TIMEOUT', kind: 'validation' }),
      );
      const client = createHttpClient({ baseURL: 'https://example.test', transport });
      await expect(client.get('/', { timeout })).rejects.toMatchObject({
        sdkCode: 'SDK_INVALID_TIMEOUT',
      });
      expect(transport).not.toHaveBeenCalled();
      expect(client.loading.getSnapshot().activeCount).toBe(0);
    },
  );

  it.each([0, 1, 2_147_483_647])(
    'accepts supported timeout %s and clears its timer',
    async (timeout) => {
      vi.useFakeTimers();
      const client = createHttpClient({
        baseURL: 'https://example.test',
        timeout,
        transport: async () => ok,
      });
      expect((await client.get('/')).status).toBe(200);
      expect(vi.getTimerCount()).toBe(0);
    },
  );

  it.each<HeaderMap>([
    { 'Invalid Header': 'value' },
    { 'x-demo': 'value\r\nInjected: header' },
    { 'x-demo': 'value\u0000' },
    { 'x-demo': '\u{1f512}' },
  ])('rejects invalid headers without invoking Fetch', async (headers) => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    expect(() => createHttpClient({ baseURL: 'https://example.test', headers })).toThrowError(
      expect.objectContaining({ sdkCode: 'SDK_INVALID_HEADERS' }),
    );
    const client = createHttpClient({ baseURL: 'https://example.test' });
    await expect(client.get('/', { headers })).rejects.toMatchObject({
      sdkCode: 'SDK_INVALID_HEADERS',
      kind: 'validation',
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('validates headers added by middleware and releases loading', async () => {
    const transport = vi.fn<HttpTransport>().mockResolvedValue(ok);
    const client = createHttpClient({
      baseURL: 'https://example.test',
      transport,
      middleware: [(request, next) => next({ ...request, headers: { 'x-demo': 'bad\nvalue' } })],
    });
    await expect(client.get('/')).rejects.toMatchObject({ sdkCode: 'SDK_INVALID_HEADERS' });
    expect(transport).not.toHaveBeenCalled();
    expect(client.loading.getSnapshot().activeCount).toBe(0);
  });

  it('normalizes header casing and outer whitespace while preserving internal tabs and Latin-1', async () => {
    const transport = vi.fn<HttpTransport>().mockResolvedValue(ok);
    const client = createHttpClient({ baseURL: 'https://example.test', transport });
    await client.get('/', { headers: { 'X-Demo': ' \tcaf\u00e9\tdata\t ' } });
    expect(transport.mock.calls[0]?.[0].headers).toEqual({ 'x-demo': 'caf\u00e9\tdata' });
  });

  it.each(['/../admin', '/%2e%2e/admin', '/.%2e/admin', '/items/../../api-other'])(
    'rejects an endpoint that leaves the base path: %s',
    async (path) => {
      const transport = vi.fn<HttpTransport>().mockResolvedValue(ok);
      const client = createHttpClient({ baseURL: 'https://example.test/api/', transport });
      await expect(client.get(path)).rejects.toMatchObject({ sdkCode: 'SDK_INVALID_ENDPOINT' });
      expect(transport).not.toHaveBeenCalled();
    },
  );

  it('allows normalization within the base prefix and dot-like query values', async () => {
    const transport = vi.fn<HttpTransport>().mockResolvedValue(ok);
    const client = createHttpClient({ baseURL: 'https://example.test/api', transport });
    await client.get('/items/../accounts', { query: { return: '../admin' } });
    expect(transport.mock.calls[0]?.[0].url).toBe(
      'https://example.test/api/accounts?return=..%2Fadmin',
    );
    await createHttpClient({ baseURL: 'https://example.test', transport }).get('/accounts');
    expect(transport.mock.calls[1]?.[0].url).toBe('https://example.test/accounts');
  });
});

describe('public error catalog', () => {
  it('keeps SDK and backend codes separate and preserves safe status messages', async () => {
    const client = createHttpClient({
      baseURL: 'https://example.test',
      transport: async () => ({
        status: 503,
        headers: { 'x-correlation-id': 'demo-1' },
        body: '{"code":"DEMO_UNAVAILABLE","message":"private"}',
      }),
    });
    await expect(client.get('/')).rejects.toMatchObject({
      sdkCode: 'SDK_HTTP_FAILURE',
      kind: 'http',
      message: 'El servicio respondió con estado 503.',
      details: { status: 503, code: 'DEMO_UNAVAILABLE', correlationId: 'demo-1' },
    });
  });

  it('supports the existing constructor and snapshots error details', () => {
    const details = { code: 'CUSTOM_TRANSPORT' };
    const error = new HttpError('network', 'Custom transport failure', details);
    details.code = 'CHANGED';
    expect(error).toMatchObject({
      sdkCode: 'SDK_CUSTOM_ERROR',
      kind: 'network',
      details: { code: 'CUSTOM_TRANSPORT' },
    });
    expect(Object.isFrozen(error.details)).toBe(true);
    expect(Object.isFrozen(SDK_ERROR_CATALOG)).toBe(true);
    expect(Object.isFrozen(SDK_ERROR_CATALOG.SDK_INVALID_TIMEOUT)).toBe(true);
  });

  it('gives the duplicated next call a stable code and runs transport once', async () => {
    const transport = vi.fn<HttpTransport>().mockResolvedValue(ok);
    const client = createHttpClient({
      baseURL: 'https://example.test',
      transport,
      middleware: [
        async (request, next) => {
          await next(request);
          return next(request);
        },
      ],
    });
    await expect(client.get('/')).rejects.toMatchObject({ sdkCode: 'SDK_MIDDLEWARE_NEXT_REUSED' });
    expect(transport).toHaveBeenCalledTimes(1);
  });
});
