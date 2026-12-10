import { HttpError, type HttpClient } from '@frontend-platform/http-sdk';
import {
  decodeMovement,
  decodeMovements,
  decodeMovementAccounts,
  type CreateMovement,
} from './movement.model';

export interface MovementQuery {
  readonly scenario: string;
  readonly accountId: string;
  readonly q: string;
  readonly page: number;
  readonly pageSize: number;
  readonly timeout: number;
}

/** Este adaptador de feature utiliza únicamente la entrada pública de promesas del SDK. */
export function createMovementsApi(products: HttpClient, movements: HttpClient) {
  return {
    async accounts(signal: AbortSignal) {
      const { data } = await products.get('/accounts', { signal, decode: decodeMovementAccounts });
      if (data === undefined) throw new HttpError('SDK_RESPONSE_INVALID');
      return data;
    },
    async list(query: MovementQuery, signal: AbortSignal) {
      const { timeout, accountId, q, ...filters } = query;
      const { data } = await movements.get('/movements', {
        signal,
        timeout,
        query: { ...filters, accountId: accountId || undefined, q: q || undefined },
        decode: decodeMovements,
      });
      if (data === undefined) throw new HttpError('SDK_RESPONSE_INVALID');
      return data;
    },
    async detail(id: string, query: MovementQuery, signal: AbortSignal) {
      const { data } = await movements.get(`/movements/${encodeURIComponent(id)}`, {
        signal,
        timeout: query.timeout,
        query: { scenario: query.scenario },
        decode: decodeMovement,
      });
      if (data === undefined) throw new HttpError('SDK_RESPONSE_INVALID');
      return data;
    },
    async create(body: CreateMovement, query: MovementQuery, signal: AbortSignal) {
      const { data } = await movements.post('/movements', body, {
        signal,
        timeout: query.timeout,
        query: { scenario: query.scenario },
        decode: decodeMovement,
      });
      if (data === undefined) throw new HttpError('SDK_RESPONSE_INVALID');
      return data;
    },
  };
}
