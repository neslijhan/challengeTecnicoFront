import '@angular/compiler';
import {
  DestroyRef,
  EnvironmentInjector,
  Injector,
  createEnvironmentInjector,
} from '@angular/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  MOVEMENTS_HTTP,
  PRODUCTS_HTTP,
  loadingSignal,
  providePromiseApis,
} from '../src/promise-http.providers';

afterEach(() => vi.unstubAllGlobals());

describe('adaptación DI propia y actividad HTTP', () => {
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
