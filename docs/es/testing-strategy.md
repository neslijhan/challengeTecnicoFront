# Compatibilidad, pruebas y calidad

[Español](testing-strategy.md) · [English](../testing-strategy.md)

Esta guía distingue las versiones ejercitadas por las pruebas de los rangos declarados en los [metadatos del paquete](../../packages/http-sdk/package.json).

## Entornos verificados

| Área       | Versión ejercitada                  | Evidencia                                              |
| ---------- | ----------------------------------- | ------------------------------------------------------ |
| Runtime    | Node 22.23.2                        | CI e instalación externa                               |
| Navegador  | Chromium mediante Playwright 1.65.2 | Ambos consumidores Angular y copias independientes     |
| Angular    | 21.2.27 con RxJS 7.8.2              | EnvironmentInjector, compilación y navegador           |
| React web  | React/React DOM 19.2.9              | StrictMode en jsdom y consumidor externo               |
| TypeScript | 5.9.3                               | SDK, aplicaciones y compilación del consumidor externo |

Los peers opcionales declaran Angular `>=18 <22`, React `>=18.2 <20` y RxJS `>=7.8.0 <8`. Estos rangos no equivalen a una matriz histórica ejecutada. Otros entornos quedan pendientes de validación.

El paquete es ESM y el adaptador predeterminado necesita Fetch, URL, AbortController y temporizadores. Los metadatos declaran Node `>=22.12.0`; este repositorio fija Node 22.23.2 para desarrollo y CI.

## Evidencia de calidad

Referencia pública verificada: commit [`deeaa02`](https://github.com/neslijhan/challengeTecnicoFront/commit/deeaa0254e5b36449ed6d7326edfbde8d17a25fe), [ejecución CI correcta 48648334819](https://github.com/neslijhan/challengeTecnicoFront/actions/runs/48648334819), del 10 de diciembre de 2026. Los resultados corresponden a esa revisión, no son una promesa actualizada automáticamente para versiones posteriores.

| Comprobación                | Resultado de esa revisión | Dónde verificar                                 |
| --------------------------- | ------------------------- | ----------------------------------------------- |
| Unitarias e integración     | 263 correctas             | Job `verify` y JUnit de `test-reports`          |
| Navegador                   | 10 correctas              | Paso Playwright y reporte HTML                  |
| Consumo externo del paquete | Correcto                  | Paso `pnpm test:package` y artifact del paquete |
| Cobertura de sentencias SDK | 98.93%                    | Salida y HTML de cobertura                      |
| Cobertura de ramas SDK      | 96.00%                    | Salida y HTML de cobertura                      |
| Cobertura de funciones SDK  | 98.97%                    | Salida y HTML de cobertura                      |
| Cobertura de líneas SDK     | 99.39%                    | Salida y HTML de cobertura                      |

La sección **Artifacts** contiene `test-reports` y `http-sdk-<commit-sha>`. Los reportes incluyen cobertura HTML, Playwright HTML, trazas y capturas de fallos cuando se generan, y `artifacts/unit-tests/junit.xml`. Los archivos están sujetos a la retención de GitHub Actions; comandos y pruebas permanecen disponibles para reproducir los resultados.

## Qué verifican las pruebas

| Capa             | Comportamientos                                                                                           | Código                                                                                         |
| ---------------- | --------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Unitarias SDK    | Métodos, configuración, decoders, errores, loading concurrente, timeout, cancelación y middleware         | [`packages/http-sdk/tests/`](../../packages/http-sdk/tests/)                                   |
| Integración HTTP | HTTP real, CORS, timeout durante descarga, redirecciones y autorización del mock                          | [`tests/integration/`](../../tests/integration/)                                               |
| Aplicaciones     | Validación, reemplazo de estado, restauración de sesión, prevención de doble envío y restauración de foco | [`apps/`](../../apps/)                                                                         |
| E2E              | Lista, detalle, registro, permisos, cancelación y recuperación                                            | [`tests/e2e/`](../../tests/e2e/)                                                               |
| Distribución     | Instalar el `.tgz` fuera del workspace; tipos, ejecución, exports privados, peers y copias independientes | [`test-package.mjs`](../../scripts/test-package.mjs), [`tests/package/`](../../tests/package/) |

Las copias independientes se prueban en un harness ESM, no en un host Federation específico. Las pruebas funcionales no constituyen una auditoría de accesibilidad, benchmark de rendimiento ni certificación de otros runtimes.

## Escenarios críticos de regresión

| Escenario                                                        | Comportamiento esperado                                                                             | Regresión                                                                          |
| ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Un middleware cambia el destino                                  | Rechazar una salida del origen o prefijo antes del transporte                                       | [Fronteras de solicitud](../../packages/http-sdk/tests/request-boundaries.test.ts) |
| Un decoder rechaza o termina después de cancelar                 | Normalizar datos inválidos y descartar resultados tardíos; loading incluye decodificación asíncrona | [Decodificación asíncrona](../../packages/http-sdk/tests/async-decoding.test.ts)   |
| Las opciones heredan headers o métodos decoder                   | Conservar valores y el receptor original del decoder en el adaptador Observable                     | [Opciones RxJS](../../packages/http-sdk/tests/rxjs-options.test.ts)                |
| Los observadores de loading inician operaciones o se desuscriben | Entregar transiciones ordenadas y mantener suscripciones independientes                             | [Loading](../../packages/http-sdk/tests/loading-store.test.ts)                     |
| Un middleware responde con HTTP reenviado todavía pendiente      | Abortar el transporte pendiente y rechazar con `SDK_MIDDLEWARE_INCOMPLETE`                          | [Ciclo del middleware](../../packages/http-sdk/tests/middleware-lifetime.test.ts)  |
| Dos copias instaladas intercambian errores                       | Reconocer errores compatibles sin compartir constructor y aislar el cierre de clientes              | [Copias externas](../../tests/package/independent-copies.mjs)                      |

## Reproducir las comprobaciones

Desde la raíz, con las versiones declaradas de Node y pnpm:

```sh
pnpm install --frozen-lockfile
pnpm lint
pnpm typecheck
pnpm test --coverage
pnpm exec playwright install chromium
pnpm test:e2e
pnpm test:package
```

Playwright necesita libres los puertos 3001, 3443, 4200 y 4201. Construye ambas aplicaciones y levanta sus propios mocks. El certificado HTTPS local solo se acepta en su escenario de prueba y healthcheck.

## Controles obligatorios

La [configuración de cobertura V8](../../vitest.config.ts) exige mínimos globales del SDK de **95% de sentencias, 90% de ramas, 95% de funciones y 95% de líneas**. No son umbrales por archivo ni sustituyen las aserciones de comportamiento.

[ESLint](../../eslint.config.mjs) comprueba restricciones seleccionadas de imports y complejidad ciclomática clásica máxima de **15** por función del SDK. Una regresión comprueba que 15 se acepta y 16 se rechaza.

El [workflow](../../.github/workflows/ci.yml) ejecuta lint, tipos, cobertura, Playwright con fallo ante pruebas flaky e instalación externa antes de subir el paquete. Solo un tag coincidente con la versión puede activar el job posterior de publicación.

Las aplicaciones consumen su versión pública fija de npm; las pruebas unitarias y de distribución del SDK verifican el código fuente actual. Actualizar la versión instalada en una aplicación es un paso explícito posterior a la publicación.
