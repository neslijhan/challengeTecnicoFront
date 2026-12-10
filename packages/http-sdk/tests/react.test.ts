// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, createElement, StrictMode, useEffect } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { HttpSdkProvider, useHttpClient } from '../src/react/index.js';
import type { HttpApiConfigurations, HttpClient, HttpTransport } from '../src/index.js';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const roots = new Set<Root>();
const ok = { status: 200, headers: {}, body: '{}' };
function newRoot() {
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  roots.add(root);
  return { root, container };
}
function Reader({ name, receive }: { name: string; receive: (client: HttpClient) => void }) {
  const client = useHttpClient(name);
  useEffect(() => receive(client), [client, receive]);
  return createElement('p', null, name);
}
function provider(apis: HttpApiConfigurations, receive: (client: HttpClient) => void) {
  return createElement(HttpSdkProvider, {
    apis,
    children: createElement(Reader, { name: 'products', receive }),
  });
}
afterEach(async () => {
  await act(async () => {
    for (const root of roots) root.unmount();
    roots.clear();
  });
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('React named API integration', () => {
  it('requires a Provider and renders the fallback without creating clients on the server', () => {
    expect(() =>
      renderToString(createElement(Reader, { name: 'products', receive: () => {} })),
    ).toThrow('requiere un HttpSdkProvider');
    expect(
      renderToString(
        createElement(HttpSdkProvider, {
          apis: {},
          fallback: 'Preparando cliente',
          children: createElement('p', null, 'child'),
        }),
      ),
    ).toBe('Preparando cliente');
  });

  it('survives StrictMode, cancels on unmount and isolates other Provider instances and remounts', async () => {
    const signals: AbortSignal[] = [];
    const transport: HttpTransport = (request) => {
      if (!request.url.endsWith('/slow')) return Promise.resolve(ok);
      signals.push(request.signal);
      return new Promise((_, reject) =>
        request.signal.addEventListener('abort', () => reject(request.signal.reason), {
          once: true,
        }),
      );
    };
    const first = newRoot();
    const second = newRoot();
    let a!: HttpClient;
    let b!: HttpClient;
    const apis = { products: { baseURL: 'https://example.test/api/products/v1', transport } };
    await act(async () => {
      first.root.render(
        createElement(
          StrictMode,
          null,
          provider(apis, (client) => {
            a = client;
          }),
        ),
      );
      second.root.render(
        provider(apis, (client) => {
          b = client;
        }),
      );
    });
    expect((await a.get('/accounts')).status).toBe(200);
    expect(a).not.toBe(b);
    const pending = a.get('/slow').catch((error: unknown) => error);
    await Promise.resolve();
    await act(async () => first.root.unmount());
    roots.delete(first.root);
    expect(await pending).toMatchObject({ sdkCode: 'SDK_REQUEST_CANCELLED' });
    expect(signals[0]?.aborted).toBe(true);
    expect(a.loading.getSnapshot().activeCount).toBe(0);
    expect((await b.get('/accounts')).status).toBe(200);
    const old = a;
    const remount = newRoot();
    await act(async () =>
      remount.root.render(
        provider(apis, (client) => {
          a = client;
        }),
      ),
    );
    expect(a).not.toBe(old);
    expect((await a.get('/accounts')).status).toBe(200);
    await expect(old.get('/accounts')).rejects.toMatchObject({ sdkCode: 'SDK_CLIENT_DISPOSED' });
  });

  it('replaces configuration atomically and retires pending work from the old scope', async () => {
    const requests = vi.fn<HttpTransport>((request) =>
      request.url.endsWith('/slow')
        ? new Promise((_, reject) =>
            request.signal.addEventListener('abort', () => reject(request.signal.reason), {
              once: true,
            }),
          )
        : Promise.resolve(ok),
    );
    const view = newRoot();
    let client!: HttpClient;
    const receive = (value: HttpClient) => {
      client = value;
    };
    const before = { products: { baseURL: 'https://old.test/api', transport: requests } };
    const after = {
      products: {
        baseURL: 'https://new.test/api',
        headers: { 'x-scope': 'new' },
        transport: requests,
      },
    };
    await act(async () => view.root.render(provider(before, receive)));
    const old = client;
    const pending = old.get('/slow').catch((error: unknown) => error);
    await Promise.resolve();
    await act(async () => view.root.render(provider(after, receive)));
    expect(await pending).toMatchObject({ sdkCode: 'SDK_REQUEST_CANCELLED' });
    expect(client).not.toBe(old);
    await client.get('/accounts');
    expect(requests.mock.lastCall?.[0]).toMatchObject({
      url: 'https://new.test/api/accounts',
      headers: { 'x-scope': 'new' },
    });
  });

  it('selects the closest Provider while named APIs keep distinct URLs, headers and loading', async () => {
    const transport = vi.fn<HttpTransport>().mockResolvedValue(ok);
    const apis = {
      products: {
        baseURL: 'https://example.test/api/products/v1',
        headers: { 'x-api': 'products' },
        transport,
      },
      movements: {
        baseURL: 'https://example.test/api/movements/v1',
        headers: { 'x-api': 'movements' },
        transport,
      },
    };
    const nested = { products: { baseURL: 'https://nested.test/api', transport } };
    const view = newRoot();
    let products!: HttpClient;
    let movements!: HttpClient;
    let inner!: HttpClient;
    await act(async () =>
      view.root.render(
        createElement(HttpSdkProvider, {
          apis,
          children: [
            createElement(Reader, {
              key: 'p',
              name: 'products',
              receive: (value) => {
                products = value;
              },
            }),
            createElement(Reader, {
              key: 'm',
              name: 'movements',
              receive: (value) => {
                movements = value;
              },
            }),
            createElement(HttpSdkProvider, {
              key: 'nested',
              apis: nested,
              children: createElement(Reader, {
                name: 'products',
                receive: (value) => {
                  inner = value;
                },
              }),
            }),
          ],
        }),
      ),
    );
    const pending = products.get('/accounts');
    expect(movements.loading.getSnapshot().activeCount).toBe(0);
    await pending;
    await movements.get('/movements');
    await inner.get('/accounts');
    expect(
      transport.mock.calls.map(([request]) => [request.url, request.headers['x-api']]),
    ).toEqual([
      ['https://example.test/api/products/v1/accounts', 'products'],
      ['https://example.test/api/movements/v1/movements', 'movements'],
      ['https://nested.test/api/accounts', undefined],
    ]);
  });
});
