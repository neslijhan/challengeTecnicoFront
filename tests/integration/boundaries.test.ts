import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

describe('public optional adapter boundary enforcement', () => {
  it.each([
    ['packages/http-sdk/src/rxjs/index.ts', "import { defer } from 'rxjs';", true],
    ['packages/http-sdk/src/angular/index.ts', "import { inject } from '@angular/core';", true],
    ['packages/http-sdk/src/react/index.ts', "import { useContext } from 'react';", true],
    ['packages/http-sdk/src/react/index.ts', "import { inject } from '@angular/core';", false],
    [
      'packages/http-sdk/src/integrations/client-registry.ts',
      "import { useContext } from 'react';",
      false,
    ],
    ['packages/http-sdk/src/core/forbidden.ts', "import { inject } from '@angular/core';", false],
    ['packages/http-sdk/src/index.ts', "export * from './angular/index.js';", false],
    ['packages/http-sdk/src/index.ts', "export * from './react/index.js';", false],
    [
      'apps/accounts-angular/src/allowed.ts',
      "import { createObservableHttpClient } from '@frontend-platform/http-sdk/rxjs';",
      true,
    ],
    [
      'apps/accounts-angular/src/allowed.ts',
      "import { provideHttpSdk } from '@frontend-platform/http-sdk/angular';",
      true,
    ],

    ['packages/http-sdk/src/core/forbidden.ts', "import { defer } from 'rxjs';", false],
    ['packages/http-sdk/src/index.ts', "export * from './rxjs/index.js';", false],
    [
      'apps/movements-angular/src/allowed.ts',
      "import { createHttpClient } from '@frontend-platform/http-sdk';",
      true,
    ],
    [
      'apps/movements-angular/src/forbidden.ts',
      "import { injectHttpClient } from '@frontend-platform/http-sdk/angular';",
      false,
    ],
    [
      'apps/movements-angular/src/forbidden.ts',
      "import { createObservableHttpClient } from '@frontend-platform/http-sdk/rxjs';",
      false,
    ],
    [
      'apps/accounts-angular/src/forbidden.ts',
      "import { value } from '@frontend-platform/http-sdk/core/private';",
      false,
    ],
  ])('%s preserves the selected boundary', (file, source, allowed) => {
    const directory = mkdtempSync(join(tmpdir(), 'sdk-boundaries-'));
    try {
      for (const root of [
        'packages/http-sdk/src',
        'apps/accounts-angular/src',
        'apps/movements-angular/src',
      ])
        mkdirSync(join(directory, root), { recursive: true });
      const target = join(directory, file);
      mkdirSync(resolve(target, '..'), { recursive: true });
      writeFileSync(target, source);
      const result = spawnSync(process.execPath, [resolve('scripts/check-boundaries.mjs')], {
        cwd: directory,
        encoding: 'utf8',
      });
      expect(result.status, result.stderr).toBe(allowed ? 0 : 1);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });
});
