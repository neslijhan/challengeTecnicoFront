import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
const destination = resolve('artifacts');
mkdirSync(destination, { recursive: true });
for (const file of readdirSync(destination))
  if (file.endsWith('.tgz')) rmSync(resolve(destination, file));
execFileSync(
  'pnpm',
  ['--filter', '@frontend-platform/http-sdk', 'pack', '--pack-destination', destination],
  { stdio: 'inherit' },
);
