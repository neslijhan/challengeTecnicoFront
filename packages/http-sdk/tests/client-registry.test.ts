import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createHttpClients,
  disposeHttpClients,
  getHttpClient,
} from '../src/integrations/client-registry.js';
import * as factory from '../src/create-http-client.js';
import type { HttpTransport } from '../src/index.js';

afterEach(() => vi.restoreAllMocks());
describe('named HTTP clients', () => {
  it('keeps base prefixes, headers, loading and disposal independent', async () => {
    const transport = vi
      .fn<HttpTransport>()
      .mockResolvedValue({ status: 200, headers: {}, body: '{}' });
    const clients = createHttpClients({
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
    });
    expect(Object.isFrozen(clients)).toBe(true);
    const products = getHttpClient(clients, 'products');
    const movements = getHttpClient(clients, 'movements');
    const pending = products.get('/accounts');
    expect(movements.loading.getSnapshot().activeCount).toBe(0);
    await pending;
    products.dispose();
    await movements.get('/movements');
    expect(
      transport.mock.calls.map(([request]) => [request.url, request.headers['x-api']]),
    ).toEqual([
      ['https://example.test/api/products/v1/accounts', 'products'],
      ['https://example.test/api/movements/v1/movements', 'movements'],
    ]);
    for (const name of ['unknown', 'constructor', 'toString'])
      expect(() => getHttpClient(clients, name)).toThrow('API del SDK no configurada');
    disposeHttpClients(clients);
    disposeHttpClients(clients);
    await expect(movements.get('/movements')).rejects.toMatchObject({
      sdkCode: 'SDK_CLIENT_DISPOSED',
    });
  });

  it('rejects empty names/configurations and releases clients after partial construction failure', () => {
    expect(() => createHttpClients({})).toThrow('al menos una API');
    expect(() => createHttpClients({ ' ': { baseURL: 'https://example.test' } })).toThrow(
      'no puede estar vacío',
    );
    const first = factory.createHttpClient({ baseURL: 'https://example.test' });
    const close = vi.fn(() => first.dispose());
    // El cliente real está congelado; una fachada permite observar su cierre en esta prueba.
    const facade = { ...first, dispose: close };
    vi.spyOn(factory, 'createHttpClient').mockReturnValueOnce(facade);
    expect(() =>
      createHttpClients({
        good: { baseURL: 'https://example.test' },
        bad: { baseURL: 'not-a-url' },
      }),
    ).toThrow();
    expect(close).toHaveBeenCalledTimes(1);
  });
});
