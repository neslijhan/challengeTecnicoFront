import '@angular/compiler';
import {
  DestroyRef,
  EnvironmentInjector,
  Injector,
  createEnvironmentInjector,
} from '@angular/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEMO_SESSION,
  MOVEMENTS_HTTP,
  PRODUCTS_HTTP,
  loadingSignal,
  providePromiseApis,
} from '../src/promise-http.providers';
import { type HttpMiddleware, type HttpTransport } from '@neslijhan/http-sdk';

afterEach(() => vi.unstubAllGlobals());

describe('adaptación DI propia y actividad HTTP', () => {
  it.each([PRODUCTS_HTTP, MOVEMENTS_HTTP])(
    'compone sesión y middleware configurados conservando orden y headers para %s',
    async (token) => {
      const order: string[] = [];
      const configured: HttpMiddleware[] = ['first', 'second'].map(
        (name) => async (request, next) => {
          expect(request.headers['authorization']).toBe('Bearer demo-valid-token');
          order.push(`${name}:request`);
          const response = await next({
            ...request,
            headers: { ...request.headers, [`x-${name}`]: name },
          });
          order.push(`${name}:response`);
          return response;
        },
      );
      const transport = vi.fn<HttpTransport>(async () => {
        order.push('transport');
        return { status: 200, headers: {}, body: '[]' };
      });
      const configuration = {
        baseURL: 'https://example.test/api',
        timeout: 1200,
        headers: { 'x-default': 'kept' },
        middleware: configured,
        transport,
      };
      const application = createEnvironmentInjector(
        [providePromiseApis({ products: configuration, movements: configuration })],
        Injector.NULL as EnvironmentInjector,
      );
      try {
        await application.get(token).get('/items');
        expect(order).toEqual([
          'first:request',
          'second:request',
          'transport',
          'second:response',
          'first:response',
        ]);
        expect(transport).toHaveBeenCalledExactlyOnceWith(
          expect.objectContaining({
            headers: expect.objectContaining({
              authorization: 'Bearer demo-valid-token',
              'x-default': 'kept',
              'x-first': 'first',
              'x-second': 'second',
            }),
          }),
        );
        expect(configured).toHaveLength(2);
      } finally {
        application.destroy();
      }
    },
  );

  it('la sesión observa un 401 generado por un middleware configurado sin reenviar la solicitud', async () => {
    const transport = vi.fn<HttpTransport>();
    const configuration = {
      baseURL: 'https://example.test',
      transport,
      middleware: [async () => ({ status: 401, headers: {}, body: '{"code":"AUTH_REQUIRED"}' })],
    };
    const application = createEnvironmentInjector(
      [providePromiseApis({ products: configuration, movements: configuration })],
      Injector.NULL as EnvironmentInjector,
    );
    try {
      await expect(application.get(PRODUCTS_HTTP).get('/accounts')).rejects.toMatchObject({
        details: { status: 401 },
      });
      expect(application.get(DEMO_SESSION).notice()?.title).toBe('Necesitas una sesión válida');
      expect(transport).not.toHaveBeenCalled();
    } finally {
      application.destroy();
    }
  });

  it('mantiene clientes independientes con dueño de aplicación y los libera al destruirlo', async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockImplementation(async () => new Response('[]', { status: 200 }));
    vi.stubGlobal('fetch', fetch);
    const application = createEnvironmentInjector(
      [providePromiseApis()],
      Injector.NULL as EnvironmentInjector,
    );
    const view = createEnvironmentInjector([], application);
    const products = view.get(PRODUCTS_HTTP);
    const movements = view.get(MOVEMENTS_HTTP);
    try {
      expect(application.get(PRODUCTS_HTTP)).toBe(products);
      expect(products).not.toBe(movements);
      await products.get('/accounts');
      await movements.get('/movements');
      expect(fetch.mock.calls.map(([url]) => String(url))).toEqual([
        'https://localhost:3443/api/products/v1/accounts',
        'https://localhost:3443/api/movements/v1/movements',
      ]);
      view.destroy();
      await products.get('/accounts');
      application.destroy();
      await expect(products.get('/accounts')).rejects.toMatchObject({
        sdkCode: 'SDK_CLIENT_DISPOSED',
      });
      await expect(movements.get('/movements')).rejects.toMatchObject({
        sdkCode: 'SDK_CLIENT_DISPOSED',
      });
    } finally {
      if (!view.destroyed) view.destroy();
      if (!application.destroyed) application.destroy();
    }
  });

  it('refleja conteos concurrentes y desuscribe la UI sin cerrar el cliente compartido', async () => {
    const resolvers: ((value: Response) => void)[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>().mockImplementation(
        () =>
          new Promise((resolve) => {
            resolvers.push(resolve);
          }),
      ),
    );
    const application = createEnvironmentInjector(
      [providePromiseApis()],
      Injector.NULL as EnvironmentInjector,
    );
    const view = createEnvironmentInjector([], application);
    const products = application.get(PRODUCTS_HTTP);
    const snapshot = loadingSignal(products.loading, view.get(DestroyRef));
    try {
      const first = products.get('/accounts');
      const second = products.get('/accounts');
      expect(snapshot().activeCount).toBe(2);
      await vi.waitFor(() => expect(resolvers).toHaveLength(2));
      resolvers[0]!(new Response('[]'));
      await first;
      expect(snapshot().activeCount).toBe(1);
      view.destroy();
      resolvers[1]!(new Response('[]'));
      await second;
      expect(snapshot().activeCount).toBe(1);
      expect(products.loading.getSnapshot().activeCount).toBe(0);
    } finally {
      if (!view.destroyed) view.destroy();
      application.destroy();
    }
  });
});
