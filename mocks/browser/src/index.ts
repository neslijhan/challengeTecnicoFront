import type {
  HttpTransport,
  TransportRequest,
  TransportResponse,
} from '@frontend-platform/http-sdk';
import { accounts, initialMovements, type Movement } from './fixtures.js';

interface BrowserMockOptions {
  readonly requireAuth?: boolean;
  readonly delay?: number;
}

/** La espera pertenece al transporte y se libera al abortar, sin registrar movimientos tardíos. */
function wait(delay: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(signal.reason);
      return;
    }
    const abort = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', abort);
      reject(signal.reason);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', abort);
      resolve();
    }, delay);
    signal.addEventListener('abort', abort, { once: true });
  });
}

/** Replica únicamente los permisos ficticios de la demostración HTTPS. */
function authorizationFailure(request: TransportRequest) {
  const authorization = request.headers['authorization'];
  if (authorization === undefined) return { status: 401, code: 'AUTH_REQUIRED' };
  if (authorization === 'Bearer demo-expired-token')
    return { status: 401, code: 'SESSION_EXPIRED' };
  if (authorization === 'Bearer demo-valid-token') return undefined;
  if (authorization === 'Bearer demo-readonly-token')
    return request.method === 'GET' ? undefined : { status: 403, code: 'OPERATION_FORBIDDEN' };
  return { status: 401, code: 'INVALID_SESSION' };
}

/** Los únicos recursos admitidos son las dos bases explícitas del caso. */
function resourcePath(path: string): string | undefined {
  for (const [base, resource] of [
    ['/api/products/v1', '/accounts'],
    ['/api/movements/v1', '/movements'],
  ] as const) {
    if (!path.startsWith(base + '/')) continue;
    const endpoint = path.slice(base.length);
    return endpoint === resource || endpoint.startsWith(resource + '/') ? endpoint : undefined;
  }
  return undefined;
}

function listMovements(movements: readonly Movement[], query: URLSearchParams) {
  const accountId = query.get('accountId');
  const search = (query.get('q') ?? '').trim().toLocaleLowerCase('es');
  const filtered = movements.filter(
    (item) =>
      (accountId === null || item.accountId === accountId) &&
      item.description.toLocaleLowerCase('es').includes(search),
  );
  if (!query.has('page') && !query.has('pageSize')) return filtered;
  const page = Number(query.get('page') ?? 1);
  const size = Number(query.get('pageSize') ?? 10);
  if (
    !Number.isSafeInteger(page) ||
    page < 1 ||
    !Number.isSafeInteger(size) ||
    size < 1 ||
    size > 100
  )
    return undefined;
  return filtered.slice((page - 1) * size, page * size);
}

/** Importes de demostración: céntimos positivos, enteros y acotados. */
function isValidAmount(value: unknown): value is number {
  return (
    typeof value === 'number' && Number.isSafeInteger(value) && value > 0 && value <= 100000000
  );
}

function movementPayload(body: string | undefined) {
  let value: unknown;
  try {
    value = JSON.parse(body ?? '');
  } catch {
    return { code: 'INVALID_JSON' } as const;
  }
  if (typeof value !== 'object' || value === null) return { code: 'INVALID_MOVEMENT' } as const;
  const record = value as Record<string, unknown>;
  const { accountId, amount, type, description } = record;
  if (typeof accountId !== 'string' || !accounts.some((item) => item.id === accountId))
    return { code: 'INVALID_MOVEMENT' } as const;
  if (!isValidAmount(amount)) return { code: 'INVALID_MOVEMENT' } as const;
  if (type !== 'DEPOSIT' && type !== 'WITHDRAWAL') return { code: 'INVALID_MOVEMENT' } as const;
  if (typeof description !== 'string' || !description.trim() || description.length > 100)
    return { code: 'INVALID_MOVEMENT' } as const;
  return { accountId, amount, type, description: description.trim() };
}

type MockResult = readonly [status: number, body: unknown];
interface MockState {
  readonly movements: Movement[];
  sequence: number;
}

/** Consultas puras sobre el estado privado: no exponen referencias mutables al consumidor. */
function readResource(
  resource: string,
  query: URLSearchParams,
  movements: readonly Movement[],
): MockResult {
  if (resource === '/accounts') return [200, query.get('scenario') === 'empty' ? [] : accounts];
  if (resource === '/movements') {
    const list = listMovements(movements, query);
    if (!list) return [400, { code: 'INVALID_QUERY' }];
    return [200, query.get('scenario') === 'empty' ? [] : list];
  }
  const id = resource.split('/')[2];
  const isAccount = resource.startsWith('/accounts/');
  const item = isAccount
    ? accounts.find((entry) => entry.id === id)
    : movements.find((entry) => entry.id === id);
  return [
    item ? 200 : 404,
    item ?? { code: isAccount ? 'ACCOUNT_NOT_FOUND' : 'MOVEMENT_NOT_FOUND' },
  ];
}

/** Solo se invoca tras finalizar la espera y comprobar que la señal siga activa. */
function createMovement(body: string | undefined, state: MockState): MockResult {
  if (new TextEncoder().encode(body).byteLength > 16384) return [413, { code: 'BODY_TOO_LARGE' }];
  const payload = movementPayload(body);
  if ('code' in payload) return [400, payload];
  const movement = { ...payload, id: `m${state.sequence++}`, createdAt: new Date().toISOString() };
  state.movements.unshift(movement);
  return [201, movement];
}

/** Crea una API en memoria por aplicación; no intercepta Fetch ni persiste información. */
export function createBrowserDemoTransport({
  requireAuth = false,
  delay = 150,
}: BrowserMockOptions = {}): HttpTransport {
  const state: MockState = {
    movements: initialMovements.map((item) => ({ ...item })),
    sequence: 3,
  };
  return async (request) => {
    const response = (status: number, body: unknown): TransportResponse => ({
      status,
      headers: {
        'content-type': 'application/json',
        'x-correlation-id': request.headers['x-correlation-id'] ?? 'demo-request',
      },
      body: JSON.stringify(body),
    });
    request.signal.throwIfAborted();
    const denied = requireAuth ? authorizationFailure(request) : undefined;
    if (denied) return response(denied.status, { code: denied.code });
    const url = new URL(request.url);
    const resource = resourcePath(url.pathname);
    if (!resource) return response(404, { code: 'NOT_FOUND' });
    await wait(url.searchParams.get('scenario') === 'slow' ? 900 : delay, request.signal);
    // Comprobar de nuevo antes de mutar protege también la cancelación entre microtareas.
    request.signal.throwIfAborted();
    if (url.searchParams.get('scenario') === 'error')
      return response(503, { code: 'DEMO_UNAVAILABLE' });
    if (request.method === 'GET' && url.searchParams.get('scenario') === 'malformed')
      return response(200, { unexpected: 'Respuesta ficticia inválida.' });
    if (request.method === 'GET')
      return response(...readResource(resource, url.searchParams, state.movements));
    if (request.method === 'POST' && resource === '/movements')
      return response(...createMovement(request.body, state));
    return response(404, { code: 'NOT_FOUND' });
  };
}
