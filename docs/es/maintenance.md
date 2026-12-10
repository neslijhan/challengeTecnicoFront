# Publicación y mantenimiento

[Español](maintenance.md) · [English](../maintenance.md)

El SDK se distribuye como [@neslijhan/http-sdk en npm](https://www.npmjs.com/package/@neslijhan/http-sdk). Instalarlo no requiere un tarball local ni credenciales de publicación.

## Versiones del proyecto

- Código fuente del SDK: **0.1.1**.
- Consumidores Angular: **0.1.0**, fijada a una versión publicada.
- 0.1.1 conserva el receptor de los decoders y reorganiza la documentación bilingüe; no cambia firmas públicas ni la versión del envelope de errores.
- Comprueba las versiones realmente publicadas con `npm view @neslijhan/http-sdk versions --json`. La versión del código fuente no acredita por sí sola una publicación correcta.

## Política de versionamiento

Cada publicación necesita una versión nueva; npm no permite sobrescribir versiones. Las patch corrigen defectos sin romper deliberadamente contratos. En `0.x`, los cambios incompatibles se anuncian en una minor nueva con instrucciones de migración. Se revisan exports, códigos de error, cancelación, loading y peers opcionales.

El protocolo JSON de errores tiene su propia versión. Cambiar la versión npm no modifica automáticamente ese envelope; los receptores conservan un fallback para códigos o protocolos desconocidos.

## Autorizar GitHub Actions en npm

1. Inicia sesión con una cuenta que administre `@neslijhan/http-sdk`.
2. Abre el paquete, selecciona **Settings** y busca **Trusted Publisher**.
3. Elige **GitHub Actions**, introduce estos valores, habilita `npm publish` y guarda.
4. Después envía el tag de la versión elegida. Cambiar `package.json` o hacer push a `main` no activa por sí solo la publicación.

| Campo                | Valor                                                                           |
| -------------------- | ------------------------------------------------------------------------------- |
| Label                | `Publicación SDK desde GitHub`, opcional                                        |
| Organization or user | `neslijhan`                                                                     |
| Repository           | `challengeTecnicoFront`                                                         |
| Workflow filename    | `ci.yml`                                                                        |
| Environment          | Vacío; el job no selecciona uno                                                 |
| Allowed actions      | Marcar **Allow npm publish**; `npm dist-tag` no es necesario para este workflow |

OIDC proporciona credenciales temporales al job autorizado. No se almacena una contraseña npm ni `NPM_TOKEN` permanente. Una configuración nueva debe completar su primera publicación correcta dentro de dos días; configúrala cuando vayas a publicar. [Documentación oficial](https://docs.npmjs.com/trusted-publishers/).

## Rama principal protegida

Los cambios entran a `main` por PR. La protección exige `verify` de GitHub Actions, rama actualizada y conversaciones resueltas; también se aplica a administradores. Force push y borrado están deshabilitados. No se exige aprobación externa por mantenimiento individual; PR y pruebas siguen siendo obligatorios.

El workflow valida PR dirigidos a `main`, el resultado integrado en pushes a `main`, tags y ejecuciones manuales. Otra ejecución del mismo PR cancela la anterior; las publicaciones en curso no se cancelan por esta política. La protección es una configuración del repositorio en GitHub, no una regla aplicada por el YAML.

## Publicar una versión

1. Actualiza la versión en `packages/http-sdk/package.json`, los changelogs de ambos idiomas y el lockfile. Mantén los consumidores en una versión disponible hasta que exista el nuevo release.
2. Ejecuta `pnpm install --lockfile-only` y las comprobaciones de la [guía de calidad](testing-strategy.md#reproducir-las-comprobaciones).
3. Haz commit en una rama de trabajo, sube esa rama y abre un PR a `main`.
4. Después de pasar las verificaciones y hacer merge, actualiza `main` local y envía el tag coincidente. Para 0.1.1 sería `v0.1.1`.

```sh
# Solo si la versión revisada es 0.1.1 y se desea publicarla.
git switch main
git pull --ff-only origin main
git tag -a v0.1.1 -m "Release SDK 0.1.1"
git push origin v0.1.1
```

| Evento                      | Comportamiento                                            |
| --------------------------- | --------------------------------------------------------- |
| PR a `main` o push a `main` | Validar y guardar `.tgz` y reportes                       |
| Push de tag `v*`            | Validar y publicar el artifact si coincide con la versión |

El job de publicación descarga el artifact `http-sdk-<commit-sha>` del job `verify`. Utiliza npm 11.21.0 y `id-token: write` solo en ese job; no recompila un paquete diferente. Un `verify` correcto no acredita una publicación npm.

Para publicar manualmente de forma deliberada, `pnpm publish:sdk` compila y publica utilizando la sesión npm y 2FA del mantenedor. Ejecuta las verificaciones antes. Este comando publica; `pnpm pack:sdk` únicamente genera un paquete local.

## Adoptar una versión publicada

Después de confirmar su disponibilidad en npm:

```sh
pnpm --filter @demo/accounts-angular add @neslijhan/http-sdk@0.1.1 --save-exact
pnpm --filter @demo/movements-angular add @neslijhan/http-sdk@0.1.1 --save-exact
pnpm typecheck
pnpm test
pnpm test:e2e
```

Guarda manifests y lockfile en Git. Una instalación con lockfile congelado reproduce esa elección, sin actualizar silenciosamente el SDK. Distingue versión fuente, publicación npm y adopción por consumidor al reportar el estado de entrega.

## Contenido del paquete

La lista `files` incluye `dist/`, README y changelog en inglés y español, además de los metadatos obligatorios de npm. Las guías avanzadas de arquitectura, calidad y mantenimiento permanecen en GitHub. La licencia sigue siendo `UNLICENSED`.
