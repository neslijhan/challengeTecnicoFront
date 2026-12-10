import { execFileSync } from 'node:child_process';
import { X509Certificate, createPrivateKey } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, get } from 'node:https';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { generate } from 'selfsigned';

const script = resolve('scripts/create-dev-cert.mjs');
// Todas las ejecuciones carecen de PATH, para detectar dependencias de ejecutables externos.
const environment = Object.fromEntries(
  Object.entries(process.env).filter(([name]) => name.toUpperCase() !== 'PATH'),
);
let directory: string;
const keyPath = () => join(directory, 'artifacts/dev-tls/localhost-key.pem');
const certPath = () => join(directory, 'artifacts/dev-tls/localhost-cert.pem');

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), 'sdk dev cert '));
});
afterEach(() => rmSync(directory, { recursive: true, force: true }));

function runCertificateScript() {
  execFileSync(process.execPath, [script], {
    cwd: directory,
    env: { ...environment, PATH: '' },
    stdio: 'pipe',
    timeout: 15000,
  });
}

it('generates a localhost certificate and serves verified HTTPS without OpenSSL', async () => {
  runCertificateScript();
  const key = readFileSync(keyPath());
  const cert = readFileSync(certPath());
  const certificate = new X509Certificate(cert);
  expect(certificate.checkHost('localhost')).toBe('localhost');
  expect(certificate.checkIP('127.0.0.1')).toBe('127.0.0.1');
  expect(certificate.checkPrivateKey(createPrivateKey(key))).toBe(true);
  expect(certificate.verify(certificate.publicKey)).toBe(true);
  expect(Date.parse(certificate.validTo) - Date.now()).toBeGreaterThan(6 * 24 * 60 * 60 * 1000);

  const server = createServer({ key, cert }, (_, response) => response.end('ok'));
  try {
    await new Promise<void>((done, reject) =>
      server.once('error', reject).listen(0, '127.0.0.1', done),
    );
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Expected a TCP address');
    // Se confía solo en este certificado; se mantienen activas las comprobaciones TLS y de identidad.
    const body = await new Promise<string>((done, reject) => {
      get({ hostname: '127.0.0.1', port: address.port, ca: cert }, (response) => {
        let text = '';
        response.setEncoding('utf8');
        response.on('data', (chunk: string) => (text += chunk));
        response.on('end', () => done(text));
        response.on('error', reject);
      }).on('error', reject);
    });
    expect(body).toBe('ok');
  } finally {
    await new Promise<void>((done) => server.close(() => done()));
  }
}, 20000);

it('reuses a valid certificate and its matching key', () => {
  runCertificateScript();
  const key = readFileSync(keyPath());
  const cert = readFileSync(certPath());
  runCertificateScript();
  expect(readFileSync(keyPath())).toEqual(key);
  expect(readFileSync(certPath())).toEqual(cert);
});

it.each(['key', 'certificate'] as const)('regenerates an unreadable %s', (file) => {
  runCertificateScript();
  writeFileSync(file === 'key' ? keyPath() : certPath(), 'invalid PEM');
  runCertificateScript();
  const certificate = new X509Certificate(readFileSync(certPath()));
  expect(certificate.checkPrivateKey(createPrivateKey(readFileSync(keyPath())))).toBe(true);
});

it('renews a certificate with less than one day remaining', async () => {
  runCertificateScript();
  const expiring = await generate([{ name: 'commonName', value: 'localhost' }], {
    algorithm: 'sha256',
    notAfterDate: new Date(Date.now() + 60 * 60 * 1000),
  });
  writeFileSync(keyPath(), expiring.private);
  writeFileSync(certPath(), expiring.cert);
  runCertificateScript();
  expect(readFileSync(certPath(), 'utf8')).not.toBe(expiring.cert);
  expect(
    Date.parse(new X509Certificate(readFileSync(certPath())).validTo) - Date.now(),
  ).toBeGreaterThan(6 * 24 * 60 * 60 * 1000);
});
