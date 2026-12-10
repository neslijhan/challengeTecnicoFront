import assert from 'node:assert/strict';
import {
  mkdtempSync,
  readdirSync,
  writeFileSync,
  rmSync,
  cpSync,
  readFileSync,
  existsSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import { execFileSync } from 'node:child_process';
const archive = readdirSync('artifacts').find((file) => file.endsWith('.tgz'));
assert.ok(archive, 'Run pack:sdk first');
const temp = mkdtempSync(join(tmpdir(), 'http-sdk-consumer-'));
try {
  writeFileSync(join(temp, 'package.json'), JSON.stringify({ private: true, type: 'module' }));
  execFileSync(
    'npm',
    ['install', '--ignore-scripts', '--no-audit', '--no-fund', resolve('artifacts', archive)],
    { cwd: temp, stdio: 'inherit' },
  );
  writeFileSync(
    join(temp, 'consumer.ts'),
    `import { createHttpClient, HttpError, SDK_ERROR_CATALOG, type HttpClient, type SdkErrorCode } from '@frontend-platform/http-sdk';
const client: HttpClient = createHttpClient({ baseURL: 'https://example.test', transport: async () => ({ status: 200, headers: {}, body: '{"value":42}' }) });
const result = await client.get<{ value: number }>('/');
if (result.data?.value !== 42) throw new Error('Invalid package runtime');
const sdkCode: SdkErrorCode = 'SDK_INVALID_TIMEOUT';
if (new HttpError(sdkCode).kind !== SDK_ERROR_CATALOG[sdkCode].kind) throw new Error('Invalid error catalog export');
`,
  );
  execFileSync(
    process.execPath,
    [
      resolve('node_modules/typescript/bin/tsc'),
      'consumer.ts',
      '--strict',
      '--skipLibCheck',
      '--target',
      'ES2022',
      '--module',
      'NodeNext',
      '--moduleResolution',
      'NodeNext',
    ],
    { cwd: temp, stdio: 'inherit' },
  );
  execFileSync(process.execPath, ['consumer.js'], { cwd: temp, stdio: 'inherit' });
  writeFileSync(
    join(temp, 'private.mjs'),
    `import assert from 'node:assert/strict';
await assert.rejects(import('@frontend-platform/http-sdk/core/client/http-client.js'), { code: 'ERR_PACKAGE_PATH_NOT_EXPORTED' });
`,
  );
  execFileSync(process.execPath, ['private.mjs'], { cwd: temp, stdio: 'inherit' });
  assert.equal(
    existsSync(join(temp, 'node_modules/rxjs')),
    false,
    'Promise consumers must not install the optional RxJS peer',
  );
  for (const peer of ['react', '@angular/core'])
    assert.equal(
      existsSync(join(temp, 'node_modules', peer)),
      false,
      'The root entry must not install optional frameworks',
    );
  const copy = join(temp, 'remote-b/node_modules/@frontend-platform/http-sdk');
  cpSync(join(temp, 'node_modules/@frontend-platform/http-sdk'), copy, { recursive: true });
  writeFileSync(
    join(temp, 'remote-b/consumer.mjs'),
    "export * from '@frontend-platform/http-sdk';\n",
  );
  writeFileSync(
    join(temp, 'independent-copies.mjs'),
    readFileSync(resolve('tests/package/independent-copies.mjs'), 'utf8'),
  );
  execFileSync(process.execPath, ['independent-copies.mjs'], { cwd: temp, stdio: 'inherit' });
  execFileSync(
    'npm',
    [
      'install',
      '--ignore-scripts',
      '--no-audit',
      '--no-fund',
      'rxjs@7.8.2',
      '@types/node@22.19.15',
    ],
    {
      cwd: temp,
      stdio: 'inherit',
    },
  );
  writeFileSync(
    join(temp, 'observable-consumer.ts'),
    readFileSync(resolve('tests/package/observable-consumer.ts.fixture'), 'utf8'),
  );
  execFileSync(
    process.execPath,
    [
      resolve('node_modules/typescript/bin/tsc'),
      'observable-consumer.ts',
      '--strict',
      '--skipLibCheck',
      '--target',
      'ES2022',
      '--module',
      'NodeNext',
      '--moduleResolution',
      'NodeNext',
    ],
    { cwd: temp, stdio: 'inherit' },
  );
  execFileSync(process.execPath, ['observable-consumer.js'], { cwd: temp, stdio: 'inherit' });
  execFileSync(
    'npm',
    [
      'install',
      '--ignore-scripts',
      '--no-audit',
      '--no-fund',
      '@angular/core@21.2.27',
      '@angular/compiler@21.2.27',
      'react@19.2.9',
      'react-dom@19.2.9',
      '@types/react@19.2.14',
      '@types/react-dom@19.2.3',
    ],
    { cwd: temp, stdio: 'inherit' },
  );
  writeFileSync(
    join(temp, 'framework-consumer.ts'),
    readFileSync(resolve('tests/package/framework-consumer.ts.fixture'), 'utf8'),
  );
  execFileSync(
    process.execPath,
    [
      resolve('node_modules/typescript/bin/tsc'),
      'framework-consumer.ts',
      '--strict',
      '--skipLibCheck',
      '--target',
      'ES2022',
      '--module',
      'NodeNext',
      '--moduleResolution',
      'NodeNext',
    ],
    { cwd: temp, stdio: 'inherit' },
  );
  execFileSync(process.execPath, ['framework-consumer.js'], { cwd: temp, stdio: 'inherit' });
  console.log('External package install, public types, runtime and private exports OK.');
} finally {
  rmSync(temp, { recursive: true, force: true });
}
