# @neslijhan/http-sdk

[Español](https://github.com/neslijhan/challengeTecnicoFront/blob/main/packages/http-sdk/README.es.md) · [English](https://github.com/neslijhan/challengeTecnicoFront/blob/main/packages/http-sdk/README.md)

**SDK HTTP agnóstico de frameworks para aplicaciones frontend.**

TypeScript · ESM · Sin dependencias de runtime en el núcleo

[![CI](https://github.com/neslijhan/challengeTecnicoFront/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/neslijhan/challengeTecnicoFront/actions/workflows/ci.yml)
[npm](https://www.npmjs.com/package/@neslijhan/http-sdk) · [Documentación](https://github.com/neslijhan/challengeTecnicoFront#documentation) · [Changelog](https://github.com/neslijhan/challengeTecnicoFront/blob/main/packages/http-sdk/CHANGELOG.es.md)

## Propósito

Utiliza un mismo contrato HTTP entre aplicaciones independientes, evitando repetir configuración, errores, cancelación y contadores de solicitudes activas. El SDK gestiona la operación; tu aplicación conserva sus modelos, estado visual y mensajes para el usuario.

## Capacidades

- **Independencia del framework:** promesas para Angular, React, Vue o JavaScript; integraciones RxJS, Angular y React opcionales.
- **Control de solicitudes:** timeout configurable, cancelación y cierre explícito del cliente.
- **Estado de carga concurrente:** número de solicitudes activas observable por instancia.
- **Extensibilidad:** middleware y transporte sustituible.
- **Respuestas tipadas:** contratos TypeScript y decodificadores opcionales para validar respuestas en ejecución.
- **Clientes aislados:** configuración y ciclo de vida independientes por aplicación o microfrontend.

## Instalación

```sh
npm install @neslijhan/http-sdk
```

La entrada de promesas no necesita paquetes adicionales en tiempo de ejecución. Cada integración opcional requiere sus correspondientes dependencias peer, proporcionadas por la aplicación.

## Primeros pasos

Sustituye la URL por la base de tu API:

```ts
import { createHttpClient, isHttpError } from '@neslijhan/http-sdk';

type Account = { id: string; name: string };

const client = createHttpClient({
  baseURL: 'https://api.example.com/v1',
  timeout: 10000,
});

try {
  const response = await client.get<Account[]>('/accounts');
  console.log(response.data);
} catch (error) {
  if (!isHttpError(error)) throw error;
  console.error(error.sdkCode, error.details.status);
}
```

El genérico describe el tipo esperado, pero no valida JSON. Utiliza `decode` para validar en ejecución. Un estado 204 o cuerpo vacío devuelve `data: undefined`. [Ejemplo de validación](https://github.com/neslijhan/challengeTecnicoFront/blob/main/docs/es/integration-guide.md#validar-el-modelo-de-la-api).

## Arquitectura

Un núcleo compartido gestiona configuración, errores, cancelación y estado de carga. Fetch es el transporte predeterminado; las integraciones opcionales adaptan el mismo cliente al framework.

[Diagramas y decisiones](https://github.com/neslijhan/challengeTecnicoFront/blob/main/docs/es/architecture.md).

## Integraciones

| Entrada                       | API                                              | Dependencias de la aplicación |
| ----------------------------- | ------------------------------------------------ | ----------------------------- |
| `@neslijhan/http-sdk`         | `createHttpClient` → promesas                    | Ninguna                       |
| `@neslijhan/http-sdk/rxjs`    | `createObservableHttpClient` → observables fríos | RxJS                          |
| `@neslijhan/http-sdk/angular` | `provideHttpSdk`, `injectHttpClient`             | Angular y RxJS                |
| `@neslijhan/http-sdk/react`   | `HttpSdkProvider`, `useHttpClient` → promesas    | React                         |

[Ejemplos de integración](https://github.com/neslijhan/challengeTecnicoFront/blob/main/docs/es/integration-guide.md).

## Métodos HTTP

| Método | Uso                                                        |
| ------ | ---------------------------------------------------------- |
| GET    | `client.get<Account[]>('/accounts')`                       |
| POST   | `client.post<Account>('/accounts', { name: 'Savings' })`   |
| PUT    | `client.put<Account>('/accounts/a1', { name: 'Updated' })` |
| DELETE | `client.delete('/accounts/a1')`                            |

POST y PUT serializan JSON. Todos los métodos entregan `data`, `status` y `headers` normalizados. Las rutas y los cuerpos de la tabla son ilustrativos; deben coincidir con el contrato de la API utilizada.

## Configuración

| Opción       | Propósito                                                                                           |
| ------------ | --------------------------------------------------------------------------------------------------- |
| `baseURL`    | Origen HTTP(S) y prefijo opcional; los endpoints empiezan con `/`.                                  |
| `headers`    | Encabezados predeterminados del cliente; los de la solicitud reemplazan los nombres coincidentes.   |
| `timeout`    | Milisegundos, `10000` por defecto; la solicitud puede reemplazarlo y `0` desactiva el temporizador. |
| `middleware` | Extensiones ordenadas de solicitud y respuesta.                                                     |
| `transport`  | Sustituir el adaptador Fetch.                                                                       |

Cada solicitud también acepta `query`, `headers`, `timeout`, `signal`, `responseType` y `decode`. El destino final permanece en el origen y prefijo configurados. [Contrato completo](https://github.com/neslijhan/challengeTecnicoFront/blob/main/docs/es/sdk-reference.md).

## Errores y estado de carga

Reconoce errores con `isHttpError`, utiliza `sdkCode` para casos específicos y `kind` para categorías como `http`, `network`, `timeout` o `cancelled`. La aplicación traduce mensajes; `details.code` corresponde al backend y es distinto de `sdkCode`.

Observa la actividad del mismo cliente:

```ts
const unsubscribe = client.loading.subscribe(({ activeCount, isLoading }) => {
  console.log({ activeCount, isLoading });
});

// Cuando termina el ámbito de este observador:
unsubscribe();
```

## Middleware, cancelación y ciclo de vida

El middleware puede añadir autorización o correlación; un transporte propio adapta otra implementación HTTP. [Contratos de extensión](https://github.com/neslijhan/challengeTecnicoFront/blob/main/docs/es/sdk-reference.md#middleware-y-transporte).

Pasa un `AbortSignal` para cancelar una petición. Llama a `client.dispose()` cuando termine el ámbito que creó el cliente; cancela pendientes y libera observadores. Los providers de Angular y React gestionan sus propios clientes. Si un componente comparte el cliente de un ámbito superior, cancela solo sus operaciones.

Las instancias están aisladas y las copias independientes reconocen errores compatibles sin compartir constructor. [Ciclo de vida e intercambio de errores](https://github.com/neslijhan/challengeTecnicoFront/blob/main/docs/es/sdk-reference.md#ciclo-de-vida-y-microfrontends).

## Compatibilidad y calidad

El paquete usa ESM. Fetch necesita URL, AbortController y temporizadores. Las pruebas cubren Node 22, Chromium, Angular 21 y React 19 para web. [Versiones, peers y evidencia reproducible](https://github.com/neslijhan/challengeTecnicoFront/blob/main/docs/es/testing-strategy.md).

El pipeline ejecuta lint, tipos, unitarias, integración, navegador e instalación fuera del workspace. CI exige mínimos de cobertura. [Reportes y comandos](https://github.com/neslijhan/challengeTecnicoFront/blob/main/docs/es/testing-strategy.md#evidencia-de-calidad).

## Versionamiento

Adopta una versión explícita y revisa el changelog antes de actualizar. La API está en `0.x`; los contratos de integración y los rangos de dependencias peer forman parte de la compatibilidad. [Estrategia de evolución y compatibilidad](https://github.com/neslijhan/challengeTecnicoFront/blob/main/docs/es/evolution.md).

Licencia: `UNLICENSED`.
