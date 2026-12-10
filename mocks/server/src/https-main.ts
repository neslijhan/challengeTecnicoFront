import { createServer } from 'node:https';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createMockHandler } from './server.js';

// El proceso usa un certificado local; el SDK conserva la validación TLS normal del navegador.
const port = Number(process.env['HTTPS_PORT'] ?? 3443);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid HTTPS_PORT');
const additionalOrigins = [process.env['DEMO_PROMISE_ORIGIN']].filter(
  (origin): origin is string => origin !== undefined,
);
const server = createServer(
  {
    key: readFileSync(resolve('..', '..', 'artifacts/dev-tls/localhost-key.pem')),
    cert: readFileSync(resolve('..', '..', 'artifacts/dev-tls/localhost-cert.pem')),
  },
  createMockHandler({ requireAuth: true, additionalOrigins }),
);
server.listen(port, '127.0.0.1', () => console.log(`Mock HTTPS: https://localhost:${port}`));
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, () => server.close());
