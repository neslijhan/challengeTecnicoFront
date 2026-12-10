import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

// El build conserva el subdirectorio del repositorio y también admite un dominio en la raíz.
const base = (process.env['PAGES_BASE_PATH'] ?? '/challengeTecnicoFront').replace(/\/$/, '');
if (base && (!/^\/[A-Za-z0-9._-]+$/.test(base) || ['/.', '/..'].includes(base))) {
  throw new Error('PAGES_BASE_PATH debe ser la raíz o el nombre de un repositorio.');
}
const destination = resolve('artifacts/pages');
rmSync(destination, { recursive: true, force: true });
mkdirSync(destination, { recursive: true });

for (const [app, folder] of [
  ['accounts-angular', 'cuentas'],
  ['movements-angular', 'movimientos'],
]) {
  const output = resolve('artifacts/pages-build', app);
  // Solo este build activa la simulación; los builds locales y sus mocks HTTP no se sustituyen.
  execFileSync(
    'pnpm',
    [
      '--filter',
      `@demo/${app}`,
      'exec',
      'ng',
      'build',
      '--define',
      'DEMO_PAGES=true',
      '--base-href',
      `${base}/${folder}/`,
      '--output-path',
      output,
    ],
    { stdio: 'inherit' },
  );
  cpSync(resolve(output, 'browser'), resolve(destination, folder), { recursive: true });
}

// La portada enlaza los dos consumidores independientes dentro del mismo sitio de Pages.
writeFileSync(
  resolve(destination, 'index.html'),
  `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Frontend Platform · Demos</title>
  <style>
    :root { color-scheme: light; font-family: system-ui, sans-serif; color: #182d49; background: #f4f6fa; }
    main { max-width: 52rem; margin: 8vh auto; padding: 1.5rem; }
    h1 { font-size: clamp(2rem, 6vw, 3rem); }
    p { line-height: 1.6; }
    nav { display: grid; gap: 1rem; margin-top: 2rem; }
    a { display: block; padding: 1.5rem; color: #164e96; background: white; border: 1px solid #ced8e5; border-radius: 1rem; font-weight: 600; }
    a:focus-visible { outline: 3px solid #b35b00; outline-offset: 4px; }
  </style>
</head>
<body><main>
  <p>FRONTEND PLATFORM ENGINEERING</p>
  <h1>Dos consumidores, un SDK</h1>
  <p>Consulta cuentas y registra movimientos simulados. Los datos son ficticios, se mantienen en memoria y se reinician al recargar cada aplicación. No se modifican saldos.</p>
  <nav aria-label="Aplicaciones">
    <a href="./cuentas/">Cuentas · Angular con observables</a>
    <a href="./movimientos/">Movimientos · Angular con promesas</a>
  </nav>
</main></body>
</html>
`,
);
writeFileSync(resolve(destination, '.nojekyll'), '');
console.log(`GitHub Pages preparado en ${destination} con base ${base || '/'}.`);
