import '@angular/compiler';
import {
  createEnvironmentInjector,
  EnvironmentInjector,
  Injector,
  runInInjectionContext,
} from '@angular/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { firstValueFrom } from 'rxjs';
import { provideHttpSdk, injectHttpClient } from '../src/angular/index.js';
import type { HttpApiConfigurations } from '../src/integrations/client-registry.js';
import type { HttpTransport } from '../src/core/ports/http-transport.js';

// Injector.NULL es la raíz vacía pública; los ámbitos probados son EnvironmentInjector reales.
function createScope(apis: HttpApiConfigurations, parent = Injector.NULL as EnvironmentInjector) {
  return createEnvironmentInjector([provideHttpSdk(apis)], parent);
}
const ok = { status: 200, headers: {}, body: '{}' };
afterEach(() => vi.useRealTimers());

describe('named Angular HTTP providers', () => {
  it('selects independent bases and headers and keeps requests cold until subscribed', async () => {
    const transport = vi.fn<HttpTransport>().mockResolvedValue(ok);
    const scope = createScope({
      products: {
        baseURL: 'https://products.test/api',
        headers: { 'x-api': 'products' },
        transport,
      },
      movements: {
        baseURL: 'https://movements.test/v1',
        headers: { 'x-api': 'movements' },
        transport,
      },
    });
    try {
      const products = runInInjectionContext(scope, () => injectHttpClient('products'));
      const sameProducts = runInInjectionContext(scope, () => injectHttpClient('products'));
      const movements = runInInjectionContext(scope, () => injectHttpClient('movements'));
      expect(products.loading).toBe(sameProducts.loading);
      expect(products.loading).not.toBe(movements.loading);
      const pending = products.get('/accounts');
      expect(transport).not.toHaveBeenCalled();
      await firstValueFrom(pending);
      await firstValueFrom(movements.get('/movements'));
      expect(
        transport.mock.calls.map(([request]) => [request.url, request.headers['x-api']]),
      ).toEqual([
        ['https://products.test/api/accounts', 'products'],
        ['https://movements.test/v1/movements', 'movements'],
      ]);
    } finally {
      scope.destroy();
    }
  });

  it('rejects missing providers, names and prototype keys instead of selecting another API', () => {
    const scope = createScope({ products: { baseURL: 'https://products.test' } });
    const empty = createEnvironmentInjector([], Injector.NULL as EnvironmentInjector);
    try {
      expect(() => runInInjectionContext(empty, () => injectHttpClient('products'))).toThrow();
      for (const name of ['missing', 'constructor', '__proto__'])
        expect(() => runInInjectionContext(scope, () => injectHttpClient(name))).toThrow(
          'API del SDK no configurada',
        );
    } finally {
      empty.destroy();
      scope.destroy();
    }
  });

  it('inherits a parent registry and isolates a deliberate child override and its destruction', async () => {
    const transport = vi.fn<HttpTransport>().mockResolvedValue(ok);
    const parent = createScope({ products: { baseURL: 'https://parent.test', transport } });
    const inherited = createEnvironmentInjector([], parent);
    const child = createScope({ products: { baseURL: 'https://child.test', transport } }, parent);
    try {
      const parentClient = runInInjectionContext(parent, () => injectHttpClient('products'));
      const inheritedClient = runInInjectionContext(inherited, () => injectHttpClient('products'));
      const childClient = runInInjectionContext(child, () => injectHttpClient('products'));
      expect(inheritedClient.loading).toBe(parentClient.loading);
      expect(childClient.loading).not.toBe(parentClient.loading);
      await firstValueFrom(childClient.get('/'));
      child.destroy();
      await expect(firstValueFrom(childClient.get('/'))).rejects.toMatchObject({
        sdkCode: 'SDK_CLIENT_DISPOSED',
      });
      inherited.destroy();
      await firstValueFrom(parentClient.get('/'));
      expect(transport.mock.calls.map(([request]) => request.url)).toEqual([
        'https://child.test/',
        'https://parent.test/',
      ]);
    } finally {
      if (!child.destroyed) child.destroy();
      if (!inherited.destroyed) inherited.destroy();
      parent.destroy();
    }
  });

  it('aborts pending work on injector destruction, releases resources and supports a new scope', async () => {
    vi.useFakeTimers();
    let signal: AbortSignal | undefined;
    const scope = createScope({
      products: {
        baseURL: 'https://products.test',
        transport: (request) => {
          signal = request.signal;
          return new Promise((_, reject) =>
            request.signal.addEventListener(
              'abort',
              () => {
                reject(request.signal.reason);
              },
              { once: true },
            ),
          );
        },
      },
    });
    const client = runInInjectionContext(scope, () => injectHttpClient('products'));
    const pending = firstValueFrom(client.get('/accounts'));
    const rejected = expect(pending).rejects.toMatchObject({ sdkCode: 'SDK_REQUEST_CANCELLED' });
    await Promise.resolve();
    scope.destroy();
    await rejected;
    expect(signal?.aborted).toBe(true);
    expect(client.loading.getSnapshot().activeCount).toBe(0);
    expect(vi.getTimerCount()).toBe(0);

    const remounted = createScope({
      products: { baseURL: 'https://products.test', transport: async () => ok },
    });
    try {
      const next = runInInjectionContext(remounted, () => injectHttpClient('products'));
      expect((await firstValueFrom(next.get('/accounts'))).status).toBe(200);
      expect(next.loading).not.toBe(client.loading);
    } finally {
      remounted.destroy();
    }
  });
});
