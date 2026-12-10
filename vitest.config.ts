import { defineConfig } from 'vitest/config';
export default defineConfig({
  test: {
    // Se ejecutan unitarias del SDK, integración y pruebas locales de consumidores en una suite.
    include: [
      'packages/**/tests/**/*.test.ts',
      'tests/integration/**/*.test.ts',
      'apps/accounts-angular/tests/**/*.test.ts',
      'apps/movements-angular/tests/**/*.test.ts',
    ],
    coverage: {
      // La cobertura mide el SDK, no las demos; V8 recopila las rutas realmente ejecutadas.
      provider: 'v8',
      include: ['packages/http-sdk/src/**/*.ts'],
      reporter: ['text', 'html'],
      // Son mínimos globales obligatorios: una caída hace fallar el comando y el CI.
      thresholds: {
        statements: 95,
        branches: 90,
        functions: 95,
        lines: 95,
      },
    },
  },
});
