# Frontend Platform Engineering

[Español](README.md) · [English](README.en.md)

Propuesta para el [caso técnico](CASO_TECNICO.md): una librería HTTP reutilizable en TypeScript y dos consumidores Angular independientes. El objetivo es centralizar consumo REST, errores técnicos y actividad HTTP, conservando los modelos y las decisiones de negocio en cada aplicación.

| Entregable                | Implementación                                                                                                                                                                     |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Librería distribuible     | [`@neslijhan/http-sdk`](packages/http-sdk/README.es.md): GET, POST, PUT y DELETE, configuración de URLs base y encabezados, respuestas tipadas y validación opcional en ejecución. |
| Consumidor A: Cuentas     | Lista, detalle, movimientos recientes y estados de carga, error y lista vacía. Utiliza la integración Angular con observables.                                                     |
| Consumidor B: Movimientos | Lista, detalle y registro simulado. Utiliza directamente el cliente de promesas mediante providers locales de Angular.                                                             |
| Calidad y automatización  | Pruebas unitarias, integración HTTP, E2E con Playwright, prueba de instalación externa del paquete y [GitHub Actions](.github/workflows/ci.yml).                                   |
| Instalación y evolución   | Instrucciones de adopción, decisiones arquitectónicas y política de compatibilidad en este README y en la [documentación del SDK](packages/http-sdk/README.es.md).                 |

Todos los datos y credenciales de demostración son ficticios. El mock conserva registros en memoria: crear un movimiento no ejecuta transferencias ni modifica saldos; reiniciar el servidor elimina los registros añadidos.

## Ejecución local

Requisitos: **Node 22.23.2** ([`.nvmrc`](.nvmrc)) y **pnpm 10.34.9** (`packageManager` en [`package.json`](package.json)). Los mismos comandos de instalación y arranque se utilizan en Windows, macOS y Linux.

El certificado del mock HTTPS se genera desde Node mediante `selfsigned`, instalado como dependencia de desarrollo por `pnpm install`.

### Instalación y arranque

```sh
git clone https://github.com/neslijhan/challengeTecnicoFront.git
cd challengeTecnicoFront
corepack enable
pnpm install --frozen-lockfile
pnpm dev
```

Si Corepack no está disponible, instala pnpm 10.34.9 antes de ejecutar los comandos de pnpm.

| Servicio            | URL                           |
| ------------------- | ----------------------------- |
| Cuentas Angular     | http://localhost:4200         |
| Movimientos Angular | http://localhost:4201         |
| Mock HTTP           | http://localhost:3001/health  |
| Mock HTTPS          | https://localhost:3443/health |

`pnpm dev` genera o reutiliza un certificado local y levanta los cuatro servicios. Antes de utilizar Movimientos, abre **https://localhost:3443/health** y acepta la excepción del certificado de desarrollo en el navegador. La clave privada y el certificado se guardan en `artifacts/dev-tls/`, excluido de Git; no se instala una autoridad certificadora en el sistema.

Ejecuta un solo conjunto de desarrollo a la vez y deja libres los puertos **3001, 3443, 4200 y 4201**. Un error `EADDRINUSE` indica que otro proceso ocupa el puerto. Detén una ejecución anterior con **Ctrl+C** antes de iniciar otra. `pnpm dev:promises` es un alias de `pnpm dev`.

### Recorrido de demostración

1. En Cuentas, consulta la lista, selecciona una cuenta y revisa su detalle y movimientos recientes.
2. Cambia los escenarios a lento, error o vacío para observar los estados de la aplicación. Reintentar restablece el escenario normal.
3. En Movimientos, consulta el historial, abre y cierra un detalle y registra un movimiento simulado con la sesión válida.
4. Prueba la sesión expirada y restaúrala; con la sesión de solo lectura, las consultas están permitidas y el registro devuelve 403.
5. Selecciona respuesta inválida para comprobar `decode`, o una respuesta lenta con un timeout corto para comprobar la cancelación por tiempo máximo.

Las peticiones se pueden inspeccionar en la pestaña Network (Red) de las herramientas de desarrollo del navegador: ambas aplicaciones se comunican con los mocks HTTP/HTTPS.

## Arquitectura y decisiones

El SDK utiliza **puertos y adaptadores (arquitectura hexagonal)** alrededor de un núcleo técnico. Las aplicaciones se organizan por funcionalidad: cada una conserva sus modelos, adaptadores de API y estado de presentación. No se introduce un modelo DDD bancario para consultas y registros simulados.

La **dependencia de código** permite mantener el núcleo independiente del transporte concreto:

```mermaid
flowchart LR
  F["createHttpClient · fábrica"] -->|"importa y construye"| C["buildHttpClient · núcleo"]
  F -->|"elige por defecto"| T["fetchTransport · adaptador"]
  C -->|"usa el contrato"| H["HttpTransport · tipo de función"]
  T -. "cumple el contrato" .-> H
```

Las flechas continuas representan dependencias de código; la flecha punteada indica conformidad con el contrato. La fábrica pasa `config.transport ?? fetchTransport` a `buildHttpClient`. El núcleo llama esa función, sin importar Fetch. `HttpTransport` es un tipo TypeScript: no es un servicio intermedio ni realiza peticiones por sí mismo.

El **flujo de una petición en ejecución** es distinto:

```mermaid
flowchart LR
  A["Consumidor Angular, React, Vue o JavaScript"] -->|"get / post / put / delete"| C["Cliente del núcleo"]
  C --> P["Middleware y validación final"]
  P -->|"llama la función recibida"| T["Transporte inyectado · Fetch por defecto"]
  T -->|"HTTP o HTTPS"| S["API configurada · mock en esta demo"]
```

El transporte devuelve estado, headers y cuerpo; el núcleo clasifica errores, decodifica los datos y finaliza la actividad antes de resolver o rechazar la operación. Un middleware puede devolver una respuesta sin llamar al transporte. Fetch no está limitado al mock: el destino depende de `baseURL` y del endpoint.

Las decisiones principales son:

| Decisión                                            | Motivo y compromiso                                                                                                                                                                                                                                                                      |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| TypeScript y promesas en la raíz                    | Núcleo agnóstico de frameworks, consumible desde Angular, React, Vue o JavaScript sin framework si el entorno dispone de las APIs requeridas. Las entradas opcionales Angular, React y RxJS añaden sus respectivos peers; Vue puede usar directamente promesas, sin un adaptador propio. |
| Fábrica `createHttpClient` y puerto `HttpTransport` | La composición conecta el núcleo con Fetch o con otro transporte. Facilita sustitución y pruebas, a cambio de mantener un contrato explícito.                                                                                                                                            |
| Middleware para políticas de integración            | Permite añadir headers dinámicos y observar respuestas sin introducir la sesión de una aplicación en el SDK. La autorización efectiva corresponde al servidor.                                                                                                                           |
| Errores y actividad HTTP centralizados              | El SDK normaliza errores y cuenta solicitudes concurrentes. Cada pantalla decide títulos, mensajes, reintentos y estados visuales.                                                                                                                                                       |
| Validación de datos en el consumidor                | `decode` valida la respuesta contra el modelo de cada aplicación. El SDK centraliza su ejecución y normaliza sus fallos, sin conocer cuentas o movimientos.                                                                                                                              |
| Instancias con ciclo de vida explícito              | Cada ámbito posee sus clientes; `dispose()` cancela pendientes y libera observadores. No se requiere un singleton global, pero el integrador debe cerrar el ámbito que crea.                                                                                                             |
| Dos consumidores del mismo paquete publicado        | Demuestran instalación y adopción independiente. Cambiar el SDK local no actualiza automáticamente las aplicaciones.                                                                                                                                                                     |

La UI utiliza los clientes del SDK para sus operaciones; no se duplica transporte, normalización de errores ni contabilidad de actividad. Los decodificadores y la sesión permanecen en cada aplicación porque describen su contrato y sus políticas.

### Justificación de la propuesta

El problema del caso es la repetición de capacidades HTTP entre equipos: corregirlas por aplicación aumenta el esfuerzo de mantenimiento y permite comportamientos diferentes ante un mismo fallo.

| Alternativa                                                                             | Beneficio                                                                         | Coste o riesgo                                                                      |
| --------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Implementar HTTP en cada aplicación                                                     | Autonomía inmediata de cada equipo.                                               | Duplicación de políticas y correcciones dispersas.                                  |
| Compartir una librería ligada a Angular                                                 | Integración directa con Angular y sus interceptores.                              | Los equipos con otras tecnologías necesitan otra solución.                          |
| Compartir un núcleo agnóstico con integraciones opcionales —elección de esta propuesta— | Reutiliza políticas entre tecnologías y permite adoptar versiones por aplicación. | Requiere mantener contratos, pruebas de compatibilidad y un proceso de publicación. |

El beneficio esperado es reducir trabajo repetido y hacer más predecible la integración. Para comprobarlo en una adopción real se medirían tiempo de integración, cambios necesarios por consumidor e incidencias tras actualizar el SDK. Los dos consumidores y las pruebas aportan evidencia técnica de reutilización; no demuestran todavía ahorro económico o reducción de incidentes en un banco.

### Estructura del repositorio

```text
packages/http-sdk/
  src/core/           Contratos, cliente, configuración, errores, pipeline y loading
  src/adapters/       Transporte Fetch
  src/angular/        Integración Angular opcional
  src/rxjs/           Adaptador observable opcional
  src/react/          Integración React opcional
  tests/              Pruebas del SDK y sus integraciones
apps/accounts-angular/  Consumidor A
apps/movements-angular/ Consumidor B
mocks/server/           Servicio REST simulado HTTP/HTTPS
tests/integration/      Integración HTTP, contratos y verificaciones de calidad
tests/e2e/              Flujos de navegador y coexistencia de clientes
tests/package/          Fixtures de consumidores externos del paquete
scripts/                Preparación HTTPS, empaquetado y prueba de instalación
docs/es/                Guías técnicas en español
.github/workflows/      Validación y publicación
```

La entrega incluye dos aplicaciones Angular; `/react` es una integración opcional del SDK, no un tercer consumidor de la entrega. Las aplicaciones no importan código fuente del SDK ni código de la otra aplicación.

## Instalación e integración del SDK

Ambas aplicaciones declaran **`@neslijhan/http-sdk: 0.1.2`** como dependencia exacta de npm. El SDK del repositorio tiene la versión **0.1.2**. La raíz del monorepo usa **`workspace:*`** para desarrollar y probar ese código local. Por tanto, las pruebas de las aplicaciones verifican la versión instalada y las pruebas del SDK verifican el código local.

Para instalar la versión publicada en otro proyecto:

```sh
npm install @neslijhan/http-sdk@0.1.2
```

Ejemplo mínimo contra el mock local, con configuración por cliente y por solicitud:

```ts
import { createHttpClient, isHttpError } from '@neslijhan/http-sdk';

const client = createHttpClient({
  baseURL: 'http://localhost:3001/api/products/v1',
  timeout: 5000,
  headers: { Accept: 'application/json' },
});

try {
  const response = await client.get<unknown[]>('/accounts', {
    query: { scenario: 'normal' },
    headers: { 'X-Correlation-ID': 'demo-123' },
  });
  console.log(response.status, response.data);
} catch (error) {
  if (isHttpError(error)) console.error(error.sdkCode, error.details.status);
  else throw error;
} finally {
  // En una aplicación, se libera cuando termina el ámbito propietario del cliente.
  client.dispose();
}
```

La respuesta contiene `data`, `status` y `headers`. El genérico TypeScript no valida JSON en ejecución; para eso se proporciona **`decode`**, como hacen ambos consumidores. Una respuesta vacía puede entregar `data: undefined`. El contrato admite validadores síncronos y asíncronos.

Cuentas registra las bases con `provideHttpSdk` y obtiene clientes observables mediante `injectHttpClient`. Movimientos registra clientes de promesas con `InjectionToken` y utiliza middleware de sesión propio. Las bases ficticias son `/api/products/v1` y `/api/movements/v1`; los endpoints concretos se eligen en los adaptadores de API de cada aplicación.

El SDK utiliza Fetch: los interceptores de `HttpClient` de Angular no interceptan sus peticiones. Las políticas de estas solicitudes se incorporan mediante middleware del SDK o un transporte alternativo explícito.

Consulta la [documentación del paquete](packages/http-sdk/README.es.md) para ejemplos de `decode`, middleware, loading, APIs nombradas, cancelación y errores entre copias del SDK.

## Pruebas y calidad

Desde la raíz del repositorio:

```sh
pnpm lint
pnpm typecheck
pnpm test --coverage
pnpm exec playwright install chromium
pnpm test:e2e
pnpm test:package
```

| Comando                | Alcance                                                                                                                                                     |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm lint`            | ESLint, restricciones de imports y formato. La complejidad ciclomática máxima configurada es 15 por función del SDK.                                        |
| `pnpm typecheck`       | Compilación del SDK, comprobación TypeScript de pruebas y comprobación Angular de ambas aplicaciones.                                                       |
| `pnpm test --coverage` | Vitest: pruebas del SDK, consumidores e integración. Incluye errores, validación, middleware, cancelación, concurrencia y ciclo de vida.                    |
| `pnpm test:e2e`        | Construye las aplicaciones y ejecuta Playwright con servidores propios: consultas, detalle, registro, escenarios de error y coexistencia de copias del SDK. |
| `pnpm test:package`    | Genera el `.tgz`, lo instala fuera del monorepo y verifica tipos públicos, ejecución, exports privados, peers opcionales e integraciones. No publica.       |

La cobertura mide **solo el código del SDK**, aunque Vitest también ejecuta pruebas de las aplicaciones. Los mínimos globales obligatorios son **95% de sentencias, 90% de ramas, 95% de funciones y 95% de líneas**. Son umbrales exigidos, no resultados de una ejecución concreta.

Antes de los E2E detén `pnpm dev`: Playwright utiliza los mismos cuatro puertos y no reutiliza servidores existentes. La excepción de certificado se limita a los escenarios locales HTTPS y su healthcheck. Los reportes quedan en `coverage/`, `playwright-report/` y `test-results/`, excluidos de Git.

## Paquete distribuible y pipeline

Para generar e instalar el paquete local en otro proyecto:

```sh
# En este repositorio:
pnpm pack:sdk

# En el proyecto consumidor, ajustando la ruta:
npm install /ruta/al/repositorio/artifacts/neslijhan-http-sdk-0.1.2.tgz
```

El paquete contiene JavaScript ESM, declaraciones `.d.ts`, README y changelog en inglés y español; no incluye aplicaciones, pruebas ni certificados. La entrada raíz no requiere paquetes adicionales en tiempo de ejecución. Para utilizar `/angular`, `/rxjs` o `/react`, la aplicación debe proporcionar las dependencias peer compatibles de esa integración.

El workflow [`ci.yml`](.github/workflows/ci.yml) se activa en pull requests dirigidos a `main`, pushes a `main`, tags `v*` y ejecución manual. Los PR se validan antes del merge; el push a `main` vuelve a validar el resultado integrado. El job `verify` realiza esta secuencia:

```text
Instalar dependencias → lint → tipos → unitarias e integración
→ E2E → empaquetar y probar instalación externa → guardar .tgz
```

Un fallo bloquea los pasos normales posteriores. En CI, un E2E que solo pasa al reintentar también hace fallar la ejecución. La subida de reportes usa `always()` para conservar los archivos de diagnóstico disponibles; Vitest genera JUnit y cobertura incluso cuando fallan pruebas.

La protección de `main` exige PR, el check `verify` de GitHub Actions, rama actualizada y conversaciones resueltas. Bloquea force push y borrado y se aplica también a administradores. Estas restricciones pertenecen a la configuración del repositorio, no al YAML.

El flujo de trabajo es **rama de trabajo → push de la rama → PR hacia `main` → `verify` correcto → merge**. Las nuevas ejecuciones cancelan las validaciones anteriores del mismo PR; no interrumpen una publicación de tag ya en curso.

En la ejecución de GitHub Actions, el artifact **`http-sdk-<sha>`** permite descargar el `.tgz` correspondiente al código validado. **`test-reports`** reúne JUnit, cobertura y reportes E2E disponibles. El artifact es un archivo descargable, no un despliegue de las aplicaciones.

### Publicación en npm

El job `publish` depende de `verify` y solo se ejecuta ante un push de tag `v*`. Comprueba que el tag coincida con la versión de `packages/http-sdk/package.json`, descarga el artifact `http-sdk-<sha>` y publica ese mismo `.tgz` en [npm](https://www.npmjs.com/package/@neslijhan/http-sdk), sin recompilarlo.

La autenticación utiliza OIDC con el permiso `id-token: write` limitado al job de publicación. Los permisos de lectura del repositorio y los permisos de publicación se declaran por separado en el workflow.

Publicar una versión no actualiza a sus consumidores. Cada aplicación debe adoptar explícitamente la nueva versión y guardar su manifest y lockfile. El workflow actual no despliega las demos a GitHub Pages.

## Estrategia de evolución y compatibilidad

La línea **0.x es experimental**. La política propuesta separa correcciones compatibles en versiones patch (`0.1.x`) y cambios incompatibles en una nueva minor (`0.2.0`), acompañados de una guía de migración. A partir de una API estable `1.0.0`, se utilizará versionamiento semántico: patch para correcciones compatibles, minor para capacidades compatibles y major para rupturas.

Antes de una publicación se revisan los contratos públicos, se ejecutan las pruebas del SDK y del paquete externo y se actualizan versión, changelog y lockfile. La versión del tag debe coincidir con `packages/http-sdk/package.json`. Una versión publicada no se sobrescribe. La disponibilidad real de cada versión se comprueba en npm; los changelogs describen los cambios de cada release.

La compatibilidad se considera en tres fronteras: API y tipos públicos, comportamiento HTTP y formato de errores serializados. El envelope de errores tiene su propia versión; los receptores deben aplicar fallback ante códigos o versiones desconocidos. Los rangos peer declarados no equivalen a una matriz completa de versiones probadas.

La evolución propuesta incorporaría estas capacidades de forma optativa, según necesidades verificadas de los equipos:

| Capacidad futura             | Propósito y estrategia                                                                                            |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Observabilidad               | Instrumentar duración, resultado y correlación mediante un contrato y un adaptador de telemetría opcional.        |
| Contexto tipado de operación | Aportar metadata a middleware para políticas transversales, sin convertirla en autorización del lado del cliente. |
| Resiliencia configurable     | Añadir retry limitado y cancelable; las escrituras requieren acuerdos de idempotencia con el backend.             |
| Validación de contratos      | Reutilizar `decode` mediante adaptadores opcionales de esquemas y contratos de API.                               |
| Compatibilidad ampliada      | Extender las pruebas a versiones de frameworks, navegadores y runtimes realmente utilizados por los equipos.      |

La [estrategia de evolución del SDK](docs/es/evolution.md) detalla prioridad, puntos de extensión, criterios de aceptación y adopción gradual sin romper consumidores. Estas capacidades son propuestas futuras, no funcionalidades de la versión actual.

El alcance actual no incluye autenticación bancaria real, renovación de tokens, retry automático, caché, cifrado de negocio, GraphQL, persistencia durable ni una aplicación Federation. Las pruebas de coexistencia verifican aislamiento y contratos entre copias del SDK, sin certificar una plataforma completa de microfrontends.

<a id="documentation"></a>

## Documentación

| Guía                                        | Contenido                                                             |
| ------------------------------------------- | --------------------------------------------------------------------- |
| [SDK](packages/http-sdk/README.es.md)       | Presentación del paquete y primeros pasos.                            |
| [Arquitectura](docs/es/architecture.md)     | Diagramas, fronteras y decisiones de diseño.                          |
| [Integración](docs/es/integration-guide.md) | Ejemplos de configuración, validación y consumo.                      |
| [Referencia](docs/es/sdk-reference.md)      | Contratos y comportamiento detallado del SDK.                         |
| [Pruebas](docs/es/testing-strategy.md)      | Compatibilidad, comandos y evidencia asociada a revisiones concretas. |
| [Evolución](docs/es/evolution.md)           | Capacidades futuras, prioridades y compatibilidad entre versiones.    |

## Uso de IA

Se utilizó Codex como herramienta de apoyo durante el diseño, la implementación, las pruebas automatizadas y la documentación del proyecto.

Las propuestas generadas fueron evaluadas y contrastadas con los requerimientos del caso, considerando criterios de arquitectura, mantenibilidad, desacoplamiento y calidad. Las decisiones técnicas se guiaron por las necesidades del proyecto y se validaron mediante pruebas automatizadas.
