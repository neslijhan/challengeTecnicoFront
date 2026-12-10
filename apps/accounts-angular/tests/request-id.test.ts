import { describe, expect, it, vi } from 'vitest';
import { createHttpClient, type HttpTransport } from '@frontend-platform/http-sdk';
import { apiConfig } from '../src/api-config';

describe('Accounts request ID middleware', () => {
  it('generates an ID per request, preserves headers and stays scoped to the products API', async () => {
    const first = '11111111-1111-4111-8111-111111111111';
    const second = '22222222-2222-4222-8222-222222222222';
    const generate = vi
      .spyOn(crypto, 'randomUUID')
      .mockReturnValueOnce(first)
      .mockReturnValueOnce(second);
    const transport = vi
      .fn<HttpTransport>()
      .mockResolvedValue({ status: 200, headers: {}, body: '{}' });
    const headers = { 'x-channel': 'web' };
    const products = createHttpClient({ ...apiConfig.products, headers, transport });
    const movements = createHttpClient({ ...apiConfig.movements, transport });
    try {
      await products.get('/accounts');
      await products.get('/accounts/a1');
      await movements.get('/movements');
      expect(transport.mock.calls.map(([request]) => request.headers)).toEqual([
        { 'x-channel': 'web', 'x-correlation-id': first },
        { 'x-channel': 'web', 'x-correlation-id': second },
        {},
      ]);
      expect(headers).toEqual({ 'x-channel': 'web' });
      expect(generate).toHaveBeenCalledTimes(2);
    } finally {
      products.dispose();
      movements.dispose();
      generate.mockRestore();
    }
  });
});
