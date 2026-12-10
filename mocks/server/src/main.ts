import { createMockServer } from './server.js';
const port = Number(process.env['PORT'] ?? 3001);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid PORT');
// La preview aislada de Cuentas declara su origen; no se habilita CORS con comodines.
const additionalOrigins = [process.env['DEMO_ANGULAR_ORIGIN']].filter(
  (origin): origin is string => origin !== undefined,
);
const server = createMockServer({ additionalOrigins });
server.listen(port, '127.0.0.1', () => console.log(`Mock REST: http://localhost:${port}`));
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, () => server.close());
