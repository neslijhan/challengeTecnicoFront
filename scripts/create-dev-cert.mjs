import { X509Certificate, createPrivateKey } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, chmodSync } from 'node:fs';
import { resolve } from 'node:path';
import { generate } from 'selfsigned';

// Certificado exclusivo para localhost: nunca se instala una CA en el sistema ni se versiona la clave.
const directory = resolve('artifacts/dev-tls');
const key = resolve(directory, 'localhost-key.pem');
const cert = resolve(directory, 'localhost-cert.pem');
const day = 24 * 60 * 60 * 1000;
mkdirSync(directory, { recursive: true });

function canReuseCertificate() {
  try {
    const certificate = new X509Certificate(readFileSync(cert));
    const now = Date.now();
    if (Date.parse(certificate.validFrom) > now) return false;
    if (Date.parse(certificate.validTo) <= now + day) return false;
    if (!certificate.checkHost('localhost') || !certificate.checkIP('127.0.0.1')) return false;
    return certificate.checkPrivateKey(createPrivateKey(readFileSync(key)));
  } catch {
    // Una pareja ausente o ilegible se reemplaza sin depender de herramientas del sistema.
    return false;
  }
}

if (!canReuseCertificate()) {
  const now = new Date();
  const generated = await generate([{ name: 'commonName', value: 'localhost' }], {
    keySize: 2048,
    algorithm: 'sha256',
    notBeforeDate: now,
    notAfterDate: new Date(now.getTime() + 7 * day),
    extensions: [
      { name: 'basicConstraints', cA: false },
      { name: 'keyUsage', digitalSignature: true, keyEncipherment: true },
      { name: 'extKeyUsage', serverAuth: true },
      {
        name: 'subjectAltName',
        altNames: [
          { type: 2, value: 'localhost' },
          { type: 7, ip: '127.0.0.1' },
        ],
      },
    ],
  });
  writeFileSync(key, generated.private, { mode: 0o600 });
  writeFileSync(cert, generated.cert);
}
chmodSync(key, 0o600);
console.log(
  'Certificado local disponible en artifacts/dev-tls (válido por siete días al generarlo).',
);
