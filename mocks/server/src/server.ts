import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
const accounts = [
  { id: 'a1', name: 'Cuenta de ahorros', currency: 'PEN', balance: 125050, number: '•••• 1042' },
  { id: 'a2', name: 'Cuenta de gastos', currency: 'PEN', balance: 87000, number: '•••• 2086' },
];
const initialMovements = [
  {
    id: 'm1',
    accountId: 'a1',
    amount: 15000,
    type: 'DEPOSIT',
    description: 'Abono de demostración',
    createdAt: '2026-12-01T14:00:00.000Z',
  },
  {
    id: 'm2',
    accountId: 'a2',
    amount: 4500,
    type: 'WITHDRAWAL',
    description: 'Retiro de demostración',
    createdAt: '2026-12-02T16:00:00.000Z',
  },
];

/** Opciones del mock; la autorización ficticia se activa solo en la demo HTTPS. */
export interface MockOptions {
  readonly delay?: number;
  readonly additionalOrigins?: readonly string[];
  readonly requireAuth?: boolean;
}

/** Catálogo de credenciales ficticias: no representa autenticación bancaria. */
function authorizationFailure(req: IncomingMessage) {
  const authorization = req.headers.authorization;
  if (authorization === undefined) return { status: 401, code: 'AUTH_REQUIRED' };
  if (authorization === 'Bearer demo-expired-token')
    return { status: 401, code: 'SESSION_EXPIRED' };
  if (authorization === 'Bearer demo-valid-token') return undefined;
  if (authorization === 'Bearer demo-readonly-token')
    return req.method === 'GET' ? undefined : { status: 403, code: 'OPERATION_FORBIDDEN' };
  return { status: 401, code: 'INVALID_SESSION' };
}

/** Solo se devuelve un identificador acotado y seguro para un header de respuesta. */
function correlationId(req: IncomingMessage): string {
  const value = req.headers['x-correlation-id'];
  return typeof value === 'string' && /^[A-Za-z0-9._:-]{1,128}$/.test(value)
    ? value
    : 'demo-request';
}

/** Filtros y paginación explícita: sin parámetros se mantiene la lista original completa. */
function filterMovements(movements: typeof initialMovements, query: URLSearchParams) {
  const accountId = query.get('accountId');
  const search = (query.get('q') ?? '').trim().toLocaleLowerCase('es');
  const filtered = movements.filter(
    (item) =>
      (accountId === null || item.accountId === accountId) &&
      item.description.toLocaleLowerCase('es').includes(search),
  );
  if (!query.has('page') && !query.has('pageSize')) return filtered;
  const page = Number(query.get('page') ?? 1);
  const pageSize = Number(query.get('pageSize') ?? 10);
  if (!Number.isSafeInteger(page) || page < 1) return undefined;
  if (!Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 100) return undefined;
  return filtered.slice((page - 1) * pageSize, page * pageSize);
}

/** Dos bases ficticias del caso; los endpoints antiguos se conservan para compatibilidad de pruebas. */
function resolveResource(path: string): string | undefined {
  const bases = [
    ['/api/products/v1', '/accounts'],
    ['/api/movements/v1', '/movements'],
  ] as const;
  for (const [base, resource] of bases) {
    if (path !== base && !path.startsWith(base + '/')) continue;
    const relative = path.slice(base.length);
    return relative === resource || relative.startsWith(resource + '/') ? relative : undefined;
  }
  return path;
}
export function createMockHandler({
  delay = 150,
  additionalOrigins = [],
  requireAuth = false,
}: MockOptions = {}) {
  const movements = initialMovements.map((item) => ({ ...item }));
  let sequence = 3;
  const origins = new Set([
    'http://localhost:4200',
    'http://localhost:4201',
    'http://127.0.0.1:4201',
    'http://127.0.0.1:4200',
    ...additionalOrigins,
  ]);
  async function handle(req: IncomingMessage, res: ServerResponse) {
    const send = (status: number, body?: unknown) => {
      res.writeHead(status, {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'no-store',
        'x-correlation-id': correlationId(req),
        'access-control-expose-headers': 'x-correlation-id',
      });
      res.end(body === undefined ? undefined : JSON.stringify(body));
    };
    if (req.headers.origin) {
      if (!origins.has(req.headers.origin)) return send(403, { code: 'ORIGIN_DENIED' });
      res.setHeader('access-control-allow-origin', req.headers.origin);
      res.setHeader('vary', 'Origin');
    }
    if (req.method === 'OPTIONS') {
      res.setHeader('access-control-allow-methods', 'GET,POST,PUT,DELETE,OPTIONS');
      res.setHeader('access-control-allow-headers', 'Content-Type,Authorization,X-Correlation-ID');
      return send(204);
    }
    const url = new URL(req.url ?? '/', 'http://localhost');
    if (url.pathname === '/health') return send(200, { status: 'ok' });
    const denied = requireAuth ? authorizationFailure(req) : undefined;
    if (denied) return send(denied.status, { code: denied.code });
    const resource = resolveResource(url.pathname);
    if (resource === undefined) return send(404, { code: 'NOT_FOUND' });
    await new Promise((resolve) =>
      setTimeout(resolve, url.searchParams.get('scenario') === 'slow' ? 900 : delay),
    );
    if (res.destroyed) return;
    if (url.searchParams.get('scenario') === 'error')
      return send(503, { code: 'DEMO_UNAVAILABLE' });
    if (req.method === 'GET' && url.searchParams.get('scenario') === 'malformed')
      return send(200, { unexpected: 'Este objeto no cumple el contrato esperado.' });
    if (req.method === 'GET' && resource === '/accounts')
      return send(200, url.searchParams.get('scenario') === 'empty' ? [] : accounts);
    if (req.method === 'GET' && resource.startsWith('/accounts/')) {
      const account = accounts.find((item) => item.id === resource.split('/')[2]);
      return send(account ? 200 : 404, account ?? { code: 'ACCOUNT_NOT_FOUND' });
    }
    if (req.method === 'GET' && resource === '/movements') {
      const filtered = filterMovements(movements, url.searchParams);
      if (filtered === undefined) return send(400, { code: 'INVALID_QUERY' });
      return send(200, url.searchParams.get('scenario') === 'empty' ? [] : filtered);
    }
    if (req.method === 'GET' && resource.startsWith('/movements/')) {
      const movement = movements.find((item) => item.id === resource.split('/')[2]);
      return send(movement ? 200 : 404, movement ?? { code: 'MOVEMENT_NOT_FOUND' });
    }
    if (req.method === 'POST' && resource === '/movements') {
      let raw = '';
      for await (const chunk of req) {
        raw += String(chunk);
        if (Buffer.byteLength(raw) > 16384) return send(413, { code: 'BODY_TOO_LARGE' });
      }
      let payload: unknown;
      try {
        payload = JSON.parse(raw);
      } catch {
        return send(400, { code: 'INVALID_JSON' });
      }
      if (
        typeof payload !== 'object' ||
        payload === null ||
        !('accountId' in payload) ||
        !('amount' in payload) ||
        !('type' in payload) ||
        !('description' in payload)
      )
        return send(400, { code: 'INVALID_MOVEMENT' });
      const { accountId, amount, type, description } = payload;
      if (
        typeof accountId !== 'string' ||
        !accounts.some((a) => a.id === accountId) ||
        typeof amount !== 'number' ||
        !Number.isSafeInteger(amount) ||
        amount <= 0 ||
        amount > 100000000 ||
        (type !== 'DEPOSIT' && type !== 'WITHDRAWAL') ||
        typeof description !== 'string' ||
        !description.trim() ||
        description.length > 100
      )
        return send(400, { code: 'INVALID_MOVEMENT' });
      const movement = {
        id: `m${sequence++}`,
        accountId,
        amount,
        type,
        description: description.trim(),
        createdAt: new Date().toISOString(),
      };
      movements.unshift(movement);
      return send(201, movement);
    }
    return send(404, { code: 'NOT_FOUND' });
  }
  return (req: IncomingMessage, res: ServerResponse) => {
    void handle(req, res).catch(() => {
      if (!res.headersSent) res.writeHead(500, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ code: 'INTERNAL_ERROR' }));
    });
  };
}

/** Cada servidor conserva su propio estado en memoria. */
export function createMockServer(options: MockOptions = {}) {
  return createServer(createMockHandler(options));
}
