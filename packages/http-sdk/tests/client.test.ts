import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createHttpClient,
  HttpError,
  isHttpError,
  type HttpMiddleware,
  type HttpTransport,
  type TransportResponse,
} from '../src/index.js';
const response = (body = '{"ok":true}', status = 200): TransportResponse => ({
  status,
  body,
  headers: {},
});
const clientWith = (transport: HttpTransport) =>
  createHttpClient({ baseURL: 'https://example.test/api', transport });
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
describe('HTTP contract', () => {
  it('supports every method, serializes bodies and allows request headers to override defaults ignoring case', async () => {
    const transport = vi.fn<HttpTransport>().mockResolvedValue(response());
    const defaults = { Authorization: 'demo', 'X-Test': 'default' };
    const client = createHttpClient({
      baseURL: 'https://example.test/api/',
      headers: defaults,
      transport,
    });
    defaults.Authorization = 'mutated';
    await client.get('/items?old=1', {
      query: { tag: ['a b', 'c'], page: 2, omit: null },
      headers: { 'x-test': 'request' },
    });
    await client.post('/items', { name: 'demo' });
    await client.put('/items/1', { name: 'updated' });
    await client.delete('/items/1');
    expect(transport.mock.calls.map(([req]) => req.method)).toEqual([
      'GET',
      'POST',
      'PUT',
      'DELETE',
    ]);
    expect(transport.mock.calls[0]?.[0]).toMatchObject({
      url: 'https://example.test/api/items?old=1&tag=a+b&tag=c&page=2',
      headers: { authorization: 'demo', 'x-test': 'request' },
    });
    expect(transport.mock.calls[1]?.[0]).toMatchObject({
      body: '{"name":"demo"}',
      headers: { 'content-type': 'application/json', 'x-test': 'default' },
    });
    expect(transport.mock.calls[3]?.[0].body).toBeUndefined();
  });
  it.each([
    [204, ''],
    [200, ''],
    [200, '   '],
  ])('handles empty responses (%s)', async (status, body) => {
    expect(await clientWith(async () => response(body, status)).delete('/items/1')).toMatchObject({
      status,
      data: undefined,
    });
  });
  it('handles text and explicitly ignored bodies', async () => {
    const client = clientWith(async () => response('hello'));
    expect((await client.get<string>('/text', { responseType: 'text' })).data).toBe('hello');
    expect((await client.get('/text', { responseType: 'empty' })).data).toBeUndefined();
  });
  it('preserves whitespace-only text responses', async () => {
    const client = clientWith(async () => response(' \n\t '));
    expect((await client.get<string>('/text', { responseType: 'text' })).data).toBe(' \n\t ');
  });

  it('decodes unknown JSON at the boundary and rejects invalid shapes', async () => {
    const client = clientWith(async () => response('{"name":"Ada"}'));
    const decode = (value: unknown) => {
      if (
        typeof value !== 'object' ||
        value === null ||
        !('name' in value) ||
        typeof value.name !== 'string'
      )
        throw new Error();
      return value.name;
    };
    expect((await client.get('/user', { decode })).data).toBe('Ada');
    await expect(
      client.get('/user', {
        decode: () => {
          throw new Error('private payload');
        },
      }),
    ).rejects.toMatchObject({ kind: 'validation' });
  });
  it('reports malformed successful JSON as parse failure', async () => {
    await expect(clientWith(async () => response('<html>')).get('/')).rejects.toMatchObject({
      kind: 'parse',
    });
  });
  it.each([400, 404, 500, 503])(
    'normalizes HTTP %s without leaking backend messages',
    async (status) => {
      const client = clientWith(async () => ({
        status,
        headers: { 'X-Correlation-ID': 'request-1' },
        body: '{"code":"DEMO_ERROR","message":"secret","token":"private"}',
      }));
      try {
        await client.get('/');
        expect.fail('Should reject');
      } catch (error) {
        expect(isHttpError(error)).toBe(true);
        expect(error).toMatchObject({
          kind: 'http',
          details: { status, code: 'DEMO_ERROR', correlationId: 'request-1' },
        });
        expect(JSON.stringify(error)).not.toContain('secret');
        expect(JSON.stringify(error)).not.toContain('private');
      }
    },
  );
  it('keeps HTTP classification for invalid error bodies and filters unsafe metadata', async () => {
    const client = clientWith(async () => ({
      status: 500,
      headers: { 'x-correlation-id': 'unsafe value' },
      body: '<html>',
    }));
    await expect(client.get('/')).rejects.toMatchObject({ kind: 'http', details: { status: 500 } });
  });
  it('normalizes unknown extension errors', async () => {
    await expect(
      clientWith(async () => {
        throw new Error('private');
      }).get('/'),
    ).rejects.toMatchObject({ kind: 'unknown', message: 'No se pudo completar la operación.' });
  });
  it('uses Fetch as default adapter and translates network failures', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValue(new Response('{"ok":true}', { headers: { 'X-Test': 'yes' } }));
    vi.stubGlobal('fetch', fetch);
    const client = createHttpClient({ baseURL: 'https://example.test' });
    expect(await client.get('/')).toMatchObject({
      data: { ok: true },
      headers: { 'x-test': 'yes' },
    });
    expect(fetch).toHaveBeenCalledWith(
      'https://example.test/',
      expect.objectContaining({ credentials: 'omit', redirect: 'error' }),
    );
    fetch.mockRejectedValue(new TypeError('fetch failed'));
    await expect(client.get('/')).rejects.toMatchObject({ kind: 'network' });
    expect(client.loading.getSnapshot().activeCount).toBe(0);
  });
  it('rejects invalid URLs, timeouts and cross-origin endpoints', async () => {
    for (const baseURL of [
      'file:///tmp',
      'https://user:pass@example.test',
      'not-url',
      'https://example.test?x=1',
    ])
      expect(() => createHttpClient({ baseURL })).toThrow(HttpError);
    expect(() => createHttpClient({ baseURL: 'https://example.test', timeout: -1 })).toThrow(
      HttpError,
    );
    const transport = vi.fn<HttpTransport>();
    const client = clientWith(transport);
    for (const path of ['https://evil.test', '//evil.test', '/foo#hash', '/foo\\bar'])
      await expect(client.get(path)).rejects.toMatchObject({ kind: 'validation' });
    await expect(client.get('/', { timeout: NaN })).rejects.toMatchObject({ kind: 'validation' });
    const circular: { self?: unknown } = {};
    circular.self = circular;
    await expect(client.post('/', circular)).rejects.toMatchObject({ kind: 'validation' });
    expect(transport).not.toHaveBeenCalled();
    expect(client.loading.getSnapshot().activeCount).toBe(0);
  });
});
describe('loading and lifecycle', () => {
  it('counts concurrent requests and isolates instances', async () => {
    const pending: ((value: TransportResponse) => void)[] = [];
    const client = clientWith(() => new Promise((resolve) => pending.push(resolve)));
    const other = clientWith(async () => response());
    const counts: number[] = [];
    const unsubscribe = client.loading.subscribe((s) => counts.push(s.activeCount));
    const first = client.get('/1');
    const second = client.get('/2');
    expect(client.loading.getSnapshot()).toEqual({ activeCount: 2, isLoading: true });
    expect(other.loading.getSnapshot().activeCount).toBe(0);
    await Promise.resolve();
    pending[0]?.(response());
    await first;
    expect(client.loading.getSnapshot().activeCount).toBe(1);
    pending[1]?.(response());
    await second;
    expect(counts).toEqual([0, 1, 2, 1, 0]);
    unsubscribe();
    unsubscribe();
    await other.get('/');
    expect(counts).toEqual([0, 1, 2, 1, 0]);
  });
  it('isolates observer exceptions and unsubscribes', async () => {
    const client = clientWith(async () => response());
    const listener = vi.fn();
    client.loading.subscribe(() => {
      throw new Error();
    });
    const off = client.loading.subscribe(listener);
    off();
    await client.get('/');
    expect(listener).toHaveBeenCalledTimes(1);
    expect(client.loading.getSnapshot().isLoading).toBe(false);
  });
  it('cleans up after decoding and middleware errors', async () => {
    const client = createHttpClient({
      baseURL: 'https://example.test',
      middleware: [
        async () => {
          throw new Error();
        },
      ],
    });
    await expect(client.get('/')).rejects.toMatchObject({ kind: 'unknown' });
    expect(client.loading.getSnapshot().activeCount).toBe(0);
    const parse = clientWith(async () => response('bad'));
    await expect(parse.get('/')).rejects.toBeInstanceOf(HttpError);
    expect(parse.loading.getSnapshot().activeCount).toBe(0);
  });
  it('times out, aborts the transport, removes listeners and clears loading', async () => {
    vi.useFakeTimers();
    let transportSignal: AbortSignal | undefined;
    const client = clientWith((request) => {
      transportSignal = request.signal;
      return new Promise(() => {});
    });
    const signal = new AbortController().signal;
    const remove = vi.spyOn(signal, 'removeEventListener');
    const result = expect(client.get('/', { signal, timeout: 20 })).rejects.toMatchObject({
      kind: 'timeout',
    });
    await vi.advanceTimersByTimeAsync(20);
    await result;
    expect(transportSignal?.aborted).toBe(true);
    expect(remove).toHaveBeenCalled();
    expect(client.loading.getSnapshot().activeCount).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });
  it('supports cancellation before and during a request', async () => {
    const transport = vi.fn<HttpTransport>(() => new Promise(() => {}));
    const client = clientWith(transport);
    const before = new AbortController();
    before.abort();
    await expect(client.get('/', { signal: before.signal })).rejects.toMatchObject({
      kind: 'cancelled',
    });
    expect(transport).not.toHaveBeenCalled();
    const during = new AbortController();
    const promise = client.get('/', { signal: during.signal });
    await Promise.resolve();
    during.abort();
    await expect(promise).rejects.toMatchObject({ kind: 'cancelled' });
    expect(client.loading.getSnapshot().activeCount).toBe(0);
  });
  it.each(['cancelled', 'timeout'] as const)(
    'does not decode a late response after %s',
    async (kind) => {
      vi.useFakeTimers();
      let finish!: (value: TransportResponse) => void;
      const client = clientWith(
        () =>
          new Promise((resolve) => {
            finish = resolve;
          }),
      );
      const controller = new AbortController();
      const decode = vi.fn((value: unknown) => value);
      const pending = client.get('/', { signal: controller.signal, timeout: 20, decode });
      const rejected = expect(pending).rejects.toMatchObject({ kind });
      await Promise.resolve();
      if (kind === 'cancelled') controller.abort();
      else await vi.advanceTimersByTimeAsync(20);
      await rejected;
      finish(response());
      await vi.runAllTimersAsync();
      expect(decode).not.toHaveBeenCalled();
      expect(client.loading.getSnapshot().activeCount).toBe(0);
    },
  );

  it('request timeout overrides defaults and zero disables timeout', async () => {
    vi.useFakeTimers();
    const client = createHttpClient({
      baseURL: 'https://example.test',
      timeout: 1,
      transport: async () => {
        await new Promise((resolve) => setTimeout(resolve, 10));
        return response();
      },
    });
    const promise = client.get('/', { timeout: 0 });
    await vi.advanceTimersByTimeAsync(10);
    expect((await promise).status).toBe(200);
    expect(vi.getTimerCount()).toBe(0);
  });
});
describe('pipeline', () => {
  it('executes outbound in declaration order and returns in reverse order', async () => {
    const order: string[] = [];
    const handler =
      (name: string): HttpMiddleware =>
      async (req, next) => {
        order.push(name + ':before');
        const result = await next({ ...req, headers: { ...req.headers, [name]: 'yes' } });
        order.push(name + ':after');
        return result;
      };
    const transport = vi.fn<HttpTransport>(async () => {
      order.push('transport');
      return response();
    });
    const client = createHttpClient({
      baseURL: 'https://example.test',
      transport,
      middleware: [handler('a'), handler('b')],
    });
    await client.get('/');
    expect(order).toEqual(['a:before', 'b:before', 'transport', 'b:after', 'a:after']);
    expect(transport.mock.calls[0]?.[0].headers).toEqual({ a: 'yes', b: 'yes' });
  });
  it('prevents multiple next calls and supports short circuiting', async () => {
    const transport = vi.fn<HttpTransport>().mockResolvedValue(response());
    const invalid = createHttpClient({
      baseURL: 'https://example.test',
      transport,
      middleware: [
        async (req, next) => {
          await next(req);
          return next(req);
        },
      ],
    });
    await expect(invalid.get('/')).rejects.toMatchObject({ kind: 'unknown' });
    expect(transport).toHaveBeenCalledTimes(1);
    transport.mockClear();
    const cached = createHttpClient({
      baseURL: 'https://example.test',
      transport,
      middleware: [async () => response()],
    });
    expect((await cached.get('/')).data).toEqual({ ok: true });
    expect(transport).not.toHaveBeenCalled();
  });
});
