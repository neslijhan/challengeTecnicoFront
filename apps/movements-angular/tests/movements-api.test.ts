import { describe, expect, it, vi } from 'vitest';
import { createHttpClient, type HttpTransport } from '@frontend-platform/http-sdk';
import {
  decodeMovement,
  decodeMovementAccounts,
  decodeMovements,
  toCents,
} from '../src/app/movements/movement.model';
import { createMovementsApi, type MovementQuery } from '../src/app/movements/movements-api';

const movement = {
  id: 'm1',
  accountId: 'a1',
  amount: 105,
  type: 'DEPOSIT' as const,
  description: 'Ejemplo ficticio',
  createdAt: '2026-01-01T00:00:00Z',
};
const query: MovementQuery = {
  scenario: 'normal',
  accountId: 'a1',
  q: 'ficticio',
  page: 2,
  pageSize: 3,
  timeout: 5000,
};

describe('modelos y API locales de movimientos', () => {
  it('valida datos desconocidos y representa importes como céntimos exactos', () => {
    expect(decodeMovement(movement)).toEqual(movement);
    expect(decodeMovements([movement])).toEqual([movement]);
    expect(
      decodeMovementAccounts([{ id: 'a1', name: 'Cuenta ficticia', number: '0001' }]),
    ).toHaveLength(1);
    for (const bad of [
      {},
      null,
      { ...movement, amount: 1.5 },
      { ...movement, type: 'OTHER' },
      { ...movement, createdAt: 'bad' },
    ])
      expect(() => decodeMovement(bad)).toThrow();
    expect(() => decodeMovements({ records: [] })).toThrow();
    expect(() => decodeMovementAccounts([{ id: 'a1' }])).toThrow();
    expect(toCents('10.29')).toBe(1029);
    expect(toCents('0.01')).toBe(1);
    expect(toCents('1000000.00')).toBe(100000000);
    for (const bad of ['0', '-1', '0.001', '1e3', 'NaN', '1000000.01', '1,20', '', '1\n', '1\r\n'])
      expect(toCents(bad)).toBeUndefined();
  });

  it('omite los filtros opcionales vacíos para consultar todas las cuentas', async () => {
    const transport = vi.fn<HttpTransport>().mockResolvedValue({
      status: 200,
      headers: {},
      body: JSON.stringify([movement]),
    });
    const client = createHttpClient({ baseURL: 'https://localhost:3443', transport });
    try {
      const api = createMovementsApi(client, client);
      expect(
        await api.list({ ...query, accountId: '', q: '', page: 1 }, new AbortController().signal),
      ).toEqual([movement]);
      const url = new URL(transport.mock.calls[0]![0].url);
      expect(url.searchParams.has('accountId')).toBe(false);
      expect(url.searchParams.has('q')).toBe(false);
      expect(url.searchParams.get('page')).toBe('1');
    } finally {
      client.dispose();
    }
  });

  it('envía filtros y paginación, codifica IDs y no repite registros', async () => {
    const transport = vi.fn<HttpTransport>().mockImplementation(async (request) => ({
      status: request.method === 'POST' ? 201 : 200,
      headers: {},
      body: JSON.stringify(
        request.url.includes('?accountId') ||
          (new URL(request.url).pathname.endsWith('/movements') && request.method === 'GET')
          ? [movement]
          : movement,
      ),
    }));
    const products = createHttpClient({
      baseURL: 'https://localhost:3443/api/products/v1',
      transport,
    });
    const movements = createHttpClient({
      baseURL: 'https://localhost:3443/api/movements/v1',
      transport,
    });
    const api = createMovementsApi(products, movements);
    const signal = new AbortController().signal;
    try {
      expect(await api.list(query, signal)).toEqual([movement]);
      const first = new URL(transport.mock.calls[0]![0].url);
      expect(Object.fromEntries(first.searchParams)).toEqual({
        scenario: 'normal',
        accountId: 'a1',
        q: 'ficticio',
        page: '2',
        pageSize: '3',
      });
      expect(await api.detail('m/1', query, signal)).toEqual(movement);
      expect(transport.mock.calls[1]![0].url).toContain('/movements/m%2F1?');
      expect(
        await api.create(
          { accountId: 'a1', amount: 105, type: 'DEPOSIT', description: 'Ejemplo ficticio' },
          query,
          signal,
        ),
      ).toEqual(movement);
      expect(transport.mock.calls.filter(([request]) => request.method === 'POST')).toHaveLength(1);
    } finally {
      products.dispose();
      movements.dispose();
    }
  });

  it('rechaza respuestas malformadas y vacías con el catálogo SDK', async () => {
    const transport = vi
      .fn<HttpTransport>()
      .mockResolvedValueOnce({ status: 200, headers: {}, body: '{"wrong":true}' })
      .mockResolvedValueOnce({ status: 204, headers: {}, body: '' });
    const client = createHttpClient({ baseURL: 'https://localhost:3443', transport });
    const api = createMovementsApi(client, client);
    try {
      await expect(api.list(query, new AbortController().signal)).rejects.toMatchObject({
        sdkCode: 'SDK_RESPONSE_INVALID',
      });
      await expect(api.detail('m1', query, new AbortController().signal)).rejects.toMatchObject({
        sdkCode: 'SDK_RESPONSE_INVALID',
      });
    } finally {
      client.dispose();
    }
  });
});
