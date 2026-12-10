import { mkdirSync, existsSync, chmodSync } from 'node:fs';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';

// Certificado exclusivo para localhost: nunca se instala una CA en el sistema ni se versiona la clave.
const directory = resolve('artifacts/dev-tls');
const key = resolve(directory, 'localhost-key.pem');
const cert = resolve(directory, 'localhost-cert.pem');
mkdirSync(directory, { recursive: true });
let reusable = existsSync(key) && existsSync(cert);
if (reusable) {
  try {
    execFileSync('openssl', ['x509', '-checkend', '86400', '-noout', '-in', cert], {
      stdio: 'ignore',
    });
  } catch {
    reusable = false;
  }
}
if (!reusable) {
  execFileSync(
    'openssl',
    [
      'req',
      '-x509',
      '-newkey',
      'rsa:2048',
      '-sha256',
      '-nodes',
      '-days',
      '7',
      '-subj',
      '/CN=localhost',
      '-addext',
      'subjectAltName=DNS:localhost,IP:127.0.0.1',
      '-keyout',
      key,
      '-out',
      cert,
    ],
    { stdio: 'ignore' },
  );
}
chmodSync(key, 0o600);
console.log(
  'Certificado local disponible en artifacts/dev-tls (válido por siete días al generarlo).',
);
