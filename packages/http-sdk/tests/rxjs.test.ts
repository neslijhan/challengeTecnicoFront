import { afterEach, describe, expect, it, vi } from 'vitest';
import { firstValueFrom, retry, Subject, switchMap } from 'rxjs';
import { createHttpClient, HttpError, type HttpTransport } from '../src/index.js';
import { createObservableHttpClient } from '../src/rxjs/index.js';
const ok = { status: 200, headers: {}, body: '{"id":"a1"}' };
const flush = () => new Promise<void>((resolve) => setImmediate(resolve));
afterEach(() => {
  vi.useRealTimers();
});

describe('optional RxJS adapter', () => {
  it('is cold and creates one independent request per subscription for every method', async () => {
    const transport = vi.fn<HttpTransport>().mockResolvedValue(ok);
    const core = createHttpClient({ baseURL: 'https://example.test', transport });
    const client = createObservableHttpClient(core);
    const get$ = client.get<{ id: string }>('/items');
    expect(transport).not.toHaveBeenCalled();
    const results = await Promise.all([
      firstValueFrom(get$),
      firstValueFrom(get$),
      firstValueFrom(client.post('/items', { id: 1 })),
      firstValueFrom(client.put('/items/1', { id: 2 })),
      firstValueFrom(client.delete('/items/1')),
    ]);
    expect(results[0]?.data?.id).toBe('a1');
    expect(transport.mock.calls.map(([request]) => request.method)).toEqual([
      'GET',
      'GET',
      'POST',
      'PUT',
      'DELETE',
    ]);
    const [a, b] = transport.mock.calls;
    expect(a?.[0].signal).not.toBe(b?.[0].signal);
    expect(client.loading).toBe(core.loading);
    expect(core.loading.getSnapshot().activeCount).toBe(0);
    client.dispose();
  });

  it('aborts only the unsubscribed request and releases external listeners/loading', async () => {
    const signals: AbortSignal[] = [];
    const core = createHttpClient({
      baseURL: 'https://example.test',
      transport: (request) => {
        signals.push(request.signal);
        return new Promise(() => {});
      },
    });
    const client = createObservableHttpClient(core);
    const external = new AbortController();
    const remove = vi.spyOn(external.signal, 'removeEventListener');
    const first = client.get('/', { signal: external.signal }).subscribe();
    const second = client.get('/').subscribe();
    await flush();
    expect(core.loading.getSnapshot().activeCount).toBe(2);
    first.unsubscribe();
    await flush();
    expect(signals[0]?.aborted).toBe(true);
    expect(signals[1]?.aborted).toBe(false);
    expect(core.loading.getSnapshot().activeCount).toBe(1);
    expect(remove).toHaveBeenCalled();
    second.unsubscribe();
    await flush();
    expect(core.loading.getSnapshot().activeCount).toBe(0);
    core.dispose();
  });

  it('honors pre-aborted and active external signals with the SDK error contract', async () => {
    const transport = vi.fn<HttpTransport>(() => new Promise(() => {}));
    const client = createObservableHttpClient(
      createHttpClient({ baseURL: 'https://example.test', transport }),
    );
    const before = new AbortController();
    before.abort();
    await expect(firstValueFrom(client.get('/', { signal: before.signal }))).rejects.toMatchObject({
      sdkCode: 'SDK_REQUEST_CANCELLED',
    });
    expect(transport).not.toHaveBeenCalled();
    const during = new AbortController();
    const pending = firstValueFrom(client.get('/', { signal: during.signal }));
    const rejected = expect(pending).rejects.toMatchObject({ sdkCode: 'SDK_REQUEST_CANCELLED' });
    await flush();
    during.abort();
    await rejected;
    expect(client.loading.getSnapshot().activeCount).toBe(0);
    client.dispose();
  });

  it('retry resubscribes to a fresh request and preserves errors', async () => {
    const failure = new HttpError('SDK_NETWORK_FAILURE');
    const transport = vi
      .fn<HttpTransport>()
      .mockRejectedValueOnce(failure)
      .mockResolvedValueOnce(ok)
      .mockRejectedValueOnce(failure);
    const client = createObservableHttpClient(
      createHttpClient({ baseURL: 'https://example.test', transport }),
    );
    expect((await firstValueFrom(client.get('/').pipe(retry(1)))).status).toBe(200);
    expect(transport.mock.calls[0]?.[0].signal).not.toBe(transport.mock.calls[1]?.[0].signal);
    await expect(firstValueFrom(client.get('/'))).rejects.toBe(failure);
    expect(client.loading.getSnapshot().activeCount).toBe(0);
    client.dispose();
  });

  it('switchMap aborts the previous transport and emits only the replacement', async () => {
    const signals: AbortSignal[] = [];
    const client = createObservableHttpClient(
      createHttpClient({
        baseURL: 'https://example.test',
        transport: (request) => {
          signals.push(request.signal);
          return request.url.endsWith('/old') ? new Promise(() => {}) : Promise.resolve(ok);
        },
      }),
    );
    const ids = new Subject<string>();
    const next = vi.fn();
    const sub = ids.pipe(switchMap((id) => client.get('/' + id))).subscribe(next);
    ids.next('old');
    await flush();
    ids.next('new');
    await flush();
    expect(signals[0]?.aborted).toBe(true);
    expect(next).toHaveBeenCalledTimes(1);
    expect(client.loading.getSnapshot().activeCount).toBe(0);
    sub.unsubscribe();
    client.dispose();
  });

  it('client disposal errors active subscriptions and prevents later work', async () => {
    const core = createHttpClient({
      baseURL: 'https://example.test',
      transport: () => new Promise(() => {}),
    });
    const client = createObservableHttpClient(core);
    const pending = firstValueFrom(client.get('/'));
    const rejected = expect(pending).rejects.toMatchObject({ sdkCode: 'SDK_REQUEST_CANCELLED' });
    await flush();
    client.dispose();
    await rejected;
    await expect(firstValueFrom(client.get('/'))).rejects.toMatchObject({
      sdkCode: 'SDK_CLIENT_DISPOSED',
    });
    expect(client.loading.getSnapshot().activeCount).toBe(0);
  });

  it('cleans external listeners even when a client implementation throws synchronously', async () => {
    const core = createHttpClient({ baseURL: 'https://example.test' });
    const broken = {
      ...core,
      get: () => {
        throw new Error('sync failure');
      },
    };
    const client = createObservableHttpClient(broken);
    const signal = new AbortController().signal;
    const remove = vi.spyOn(signal, 'removeEventListener');
    await expect(firstValueFrom(client.get('/', { signal }))).rejects.toThrow('sync failure');
    expect(remove).toHaveBeenCalled();
    core.dispose();
  });
});
