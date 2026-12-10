# Frontend Platform Engineering

SDK HTTP reutilizable en TypeScript, integrado en dos aplicaciones independientes: **Cuentas con Angular y observables** y **Movimientos con Angular y promesas**. Implementación del [caso técnico](CASO_TECNICO.md); todos los datos son ficticios.

El SDK concentra configuración, transporte, errores técnicos y actividad HTTP concurrente. Las aplicaciones conservan sus modelos, validaciones y estado visual. No se utilizan componentes, código ni dependencias propietarias de ningún banco.

## Ejecutar

Requisitos: Node **22.23.2** (`.nvmrc`) y pnpm **10.34.9** (`packageManager`).

```sh
corepack enable
pnpm install --frozen-lockfile
pnpm dev
```

- Cuentas Angular: http://localhost:4200
- Movimientos Angular: http://localhost:4201
- Mock HTTP: http://localhost:3001/health
- Mock HTTPS: https://localhost:3443/health

`pnpm dev` levanta los cuatro servidores. Ambas apps utilizan `@neslijhan/http-sdk@0.1.0`, descargado del registro público de npm al instalar dependencias. Ctrl+C detiene el conjunto. Si tu distribución de Node no incluye Corepack, instala pnpm 10.34.9 siguiendo su [guía oficial](https://pnpm.io/installation).

Los selectores de escenario permiten observar latencia, errores y listas vacías. En Cuentas, **Reintentar** restablece el escenario normal. En Movimientos, el escenario de error también afecta al registro: no se crea una operación cuando devuelve 503.

`pnpm dev:promises` es un alias de `pnpm dev`: ambos levantan las dos aplicaciones Angular, los mocks HTTP3001/HTTPS3443. Abre primero https://localhost:3443/health y acepta la excepción del certificado local de desarrollo para consultar Movimientos. Requiere OpenSSL con soporte de `-addext`. El certificado y la clave se generan en artifacts, sin instalar confianza global. Ejecuta un solo comando de desarrollo a la vez. [Casos y guía HTTPS](docs/https-demo.md).

## Arquitectura

```mermaid
flowchart LR
  A[Angular: Cuentas] --> P[API pública del SDK]
  AP[Angular: Movimientos con promesas] --> P
  P --> F[Fábrica de composición]
  F --> C[Núcleo: cliente, pipeline, errores, loading]
  F --> T[Adaptador Fetch]
  T -. implementa .-> H[Puerto HttpTransport]
  C --> H
  T --> M[Mock REST]
```

Las flechas del diagrama representan dependencias y, en Fetch → mock, comunicación HTTP. El núcleo nunca importa adaptadores. No existen imports entre aplicaciones. Cada consumidor depende de `@neslijhan/http-sdk` mediante la versión exacta `0.1.0` publicada en npm, con exports dirigidos al `dist` del paquete instalado, sin aliases hacia el código fuente. La dependencia `workspace:*` de la raíz se utiliza únicamente para desarrollar y probar el SDK local.

- `packages/http-sdk`: producto distribuible con núcleo sin dependencias de runtime e integraciones Angular, React y RxJS opcionales.
- `apps/accounts-angular`: rutas lazy y servicio, modelos y estado locales a Cuentas.
- `apps/movements-angular`: promesas de la raíz del SDK, DI local, middleware de sesión y escenarios HTTPS.
- `mocks/server`: servicio HTTP en memoria, independiente de las aplicaciones.
- `tests`: integración contra HTTP real y E2E.
- `scripts`: certificado local HTTPS, empaquetado y prueba de instalación externa.

La entrega contiene únicamente los dos consumidores Angular. `apps/transactions-react/` se conserva como referencia local, ignorada por Git y excluida del workspace, builds y pruebas de consumidores. La entrada opcional `/react` del SDK conserva sus pruebas unitarias y de instalación externa.

Cada microfrontend puede crear su cliente y liberarlo con `dispose()` al desmontarse. El SDK no exige singleton; dispone de un contrato versionado para errores entre copias del paquete. Se comprueba coexistencia en un host ESM mínimo, sin afirmar certificación de una configuración específica de Federation. Consulta [ciclo de vida e interoperabilidad](packages/http-sdk/README.md).

La separación de puertos/adaptadores permite sustituir Fetch sin cambiar el cliente. El pipeline compone extensiones HTTP. `subscribe/getSnapshot` permite observar actividad sin exigir RxJS ni un framework. Las decisiones y límites están en [arquitectura](docs/architecture.md) y [ADRs](docs/adr/001-sdk-boundaries.md). Las fronteras de URL/estado HTTP y el cierre de continuaciones de middleware se detallan en [ADR 007](docs/adr/007-http-boundaries-and-pipeline-lifetime.md).

## API y adopción

Las dos aplicaciones registran bases ficticias del mock: products en `/api/products/v1` y movements en `/api/movements/v1`. Cuentas usa provideHttpSdk/injectHttpClient sobre HTTP y muestra movimientos recientes. Movimientos usa createHttpClient e InjectionToken locales sobre HTTPS y consulta las cuentas disponibles para su formulario. Cada ámbito dispone sus clientes al finalizar. [Configuración y ciclo de vida](docs/integration-guide.md).

```ts
import { createHttpClient } from '@neslijhan/http-sdk';

const client = createHttpClient({
  baseURL: 'http://localhost:3001',
  timeout: 5000,
});
const response = await client.get<unknown[]>('/accounts');
console.log(response.status, response.data);
```

El genérico describe el tipo esperado; **no valida JSON**. Los dos consumidores utilizan `decode` para validar datos desconocidos. `data` es `T | undefined`, incluso para 204. [Contrato completo y ejemplos](packages/http-sdk/README.md) · [Integración Angular/React](docs/integration-guide.md).

Los importes del mock son enteros en céntimos; se formatean en soles en la UI. Registrar un movimiento añade un registro al historial, sin ejecutar transferencias ni actualizar saldos. Los registros desaparecen al reiniciar el mock.

## Verificar y empaquetar

```sh
pnpm lint
pnpm typecheck
pnpm test --coverage
pnpm build
pnpm exec playwright install chromium
pnpm test:e2e
pnpm test:package
```

`pnpm test:e2e` construye las aplicaciones y arranca servidores propios: deja libres 3001, 3443, 4200 y 4201. El comando genera el certificado local; Playwright admite ese certificado únicamente en el escenario HTTPS y su healthcheck. `test:package` genera el `.tgz`, lo instala en un directorio temporal fuera del monorepo y verifica tipos, ejecución y bloqueo de imports privados. No publica en npm.

## Publicación en npm

El paquete público [@neslijhan/http-sdk](https://www.npmjs.com/package/@neslijhan/http-sdk) está publicado en npm. Los dos consumidores declaran `"@neslijhan/http-sdk": "0.1.0"`; `pnpm install --frozen-lockfile` descarga esa versión sin requerir login, tokens ni archivos `.tgz` manuales. El código local del SDK se desarrolla y prueba por separado; modificarlo no actualiza las apps hasta que adopten otra versión publicada.

Para instalar el SDK en una aplicación externa:

```sh
npm install @neslijhan/http-sdk@0.1.0
```

Para actualizar explícitamente los consumidores de este repositorio a una futura versión publicada, por ejemplo `0.1.1`:

```sh
pnpm --filter @demo/accounts-angular add @neslijhan/http-sdk@0.1.1 --save-exact
pnpm --filter @demo/movements-angular add @neslijhan/http-sdk@0.1.1 --save-exact
```

Conserva los manifests y el lockfile actualizados en Git. La versión `0.1.0` ya publicada no se puede sobrescribir.

### Publicaciones siguientes desde GitHub Actions

En npm, abre la configuración de `@neslijhan/http-sdk` y añade un **Trusted Publisher** de GitHub Actions con estos datos:

| Campo                | Valor                                                |
| -------------------- | ---------------------------------------------------- |
| Organization or user | `neslijhan`                                          |
| Repository           | `challengeTecnicoFront`                              |
| Workflow filename    | `ci.yml`                                             |
| Environment          | Vacío; el job no usa un environment                  |
| Allowed actions      | Habilitar publicación directa mediante `npm publish` |

La integración usa OIDC y no requiere un secreto `NPM_TOKEN`. El job `publish` cuenta con `id-token: write`, utiliza npm 11.21.0 y publica el mismo `.tgz` que superó las verificaciones. La configuración nueva debe completar su primera publicación dentro de dos días; configúrala cuando vayas a sacar la siguiente versión. [Documentación de npm](https://docs.npmjs.com/trusted-publishers/).

Para una siguiente versión, actualiza `packages/http-sdk/package.json`, el changelog y el lockfile; sube los cambios y crea un tag coincidente, por ejemplo `v0.1.1` para la versión `0.1.1`. El workflow publica únicamente en pushes de tags `v*`, después de pasar `verify`; rechaza un tag que no coincida con el `package.json`. Una versión ya publicada no se puede sobrescribir. Crear un tag es una acción de publicación cuando el Trusted Publisher está configurado.

Después, cada equipo instala la versión que desea adoptar:

```sh
npm install @neslijhan/http-sdk@0.1.1
```

GitHub Actions ejecuta las verificaciones en PRs, pushes a `main` y tags `v*`. El artifact `http-sdk-<sha>` contiene el paquete generado del código actual; `test-reports` contiene cobertura y reportes E2E. Las pruebas de las apps validan su SDK instalado; las pruebas del SDK y del paquete externo validan el código actual del repositorio.

## Evolución y límites

Primera versión **0.1.0**, ESM y declaraciones TypeScript, compilada con `tsc`: no necesita bundle; su entrada principal no requiere dependencias externas. Las entradas /rxjs, /angular y /react usan peers opcionales; la raíz conserva su independencia. Se utiliza Angular 21 con TypeScript 5.9 siguiendo la [matriz de compatibilidad oficial](https://angular.dev/reference/versions). Las versiones exactas y dependencias transitivas están fijadas en el lockfile.

No se implementan retry automático, caché, autenticación bancaria, persistencia durable, Federation, GraphQL, ni un backend transaccional. Los headers permiten configuración por cliente/solicitud; un middleware puede aportar contexto dinámico. El transporte Fetch omite credenciales y rechaza redirecciones. No se registran payloads ni tokens.

Se adapta de la referencia local de arquitectura BanBif la separación por operación, cancelación al destruir y validación en fronteras. No se trasladan su Design System, integración del host ni capas específicas de microfrontends a este proyecto.

[Versionamiento y compatibilidad](docs/versioning-strategy.md) · [Trazabilidad del caso](docs/traceability.md) · [Guía de sustentación](docs/defense-guide.md).

## Uso de IA

Implementación asistida por Codex. Los resultados ejecutados y las limitaciones verificadas se registran en [validación](docs/validation.md). El candidato debe revisar el código, ejecutar la demo y comprender los contratos antes de sustentar. No se afirma ejecución del CI remoto sin evidencia de GitHub.
