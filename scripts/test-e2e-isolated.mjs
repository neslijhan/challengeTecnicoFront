import { createServer } from 'node:net';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';

// Se reservan cuatro puertos simultáneamente para no interferir con servidores del desarrollador.
const reservations = await Promise.all(
  Array.from({ length: 4 }, async () => {
    const server = createServer();
    await new Promise((done, reject) => server.once('error', reject).listen(0, '127.0.0.1', done));
    return server;
  }),
);
const origins = reservations.map((server) => `http://127.0.0.1:${server.address().port}`);
await Promise.all(reservations.map((server) => new Promise((done) => server.close(done))));
const [mock, angular, tlsHTTP, promise] = origins;
const https = tlsHTTP.replace('http:', 'https:');
const angularDir = resolve('artifacts/e2e-angular');
const promiseDir = resolve('artifacts/e2e-promises');
const run = (args, env = {}) =>
  execFileSync('pnpm', args, { stdio: 'inherit', env: { ...process.env, ...env } });

// Se conservan los builds normales; estas salidas solo pertenecen a la ejecución de pruebas.
run([
  '--filter',
  '@demo/accounts-angular',
  'exec',
  'ng',
  'build',
  '--define',
  `DEMO_API_ORIGIN=${JSON.stringify(mock)}`,
  '--output-path',
  angularDir,
]);

run([
  '--filter',
  '@demo/movements-angular',
  'exec',
  'ng',
  'build',
  '--define',
  `DEMO_PROMISE_API_ORIGIN=${JSON.stringify(https)}`,
  '--output-path',
  promiseDir,
]);
run(['exec', 'playwright', 'test'], {
  E2E_MOCK_URL: mock,
  E2E_ANGULAR_URL: angular,
  E2E_ANGULAR_DIR: resolve(angularDir, 'browser'),
  E2E_HTTPS_URL: https,
  E2E_PROMISE_URL: promise,
  E2E_PROMISE_DIR: resolve(promiseDir, 'browser'),
});
