# Referencia del SDK

[Español](sdk-reference.md) · [English](../sdk-reference.md)

Contratos detallados de `@neslijhan/http-sdk`. Para empezar, consulta el [README del paquete](../../packages/http-sdk/README.es.md) o los [ejemplos de integración](integration-guide.md).

## Entradas públicas y métodos HTTP

El paquete exporta la raíz de promesas y las entradas opcionales `/rxjs`, `/angular` y `/react`. Los otros subpaths son privados. La salida es JavaScript ESM con declaraciones TypeScript.

| Método                                         | Cuerpo     | Resultado                          |
| ---------------------------------------------- | ---------- | ---------------------------------- |
| `get<T>(path, options?)`                       | Sin cuerpo | `Promise<HttpResponse<T>>`         |
| `post<TResponse, TBody>(path, body, options?)` | JSON       | `Promise<HttpResponse<TResponse>>` |
| `put<TResponse, TBody>(path, body, options?)`  | JSON       | `Promise<HttpResponse<TResponse>>` |
| `delete<T = void>(path, options?)`             | Sin cuerpo | `Promise<HttpResponse<T>>`         |

RxJS y Angular devuelven observables fríos con la misma estructura de respuesta: `data`, `status` y `headers` normalizados. `data` puede ser undefined. Archivos, streams y FormData quedan fuera de este cliente JSON.

## Configuración de solicitudes

`baseURL` es un origen HTTP(S) con un prefijo de ruta opcional. No admite credenciales, query ni fragmento, tampoco delimitadores vacíos `?` y `#`. Los caracteres codificados como `%3F` y `%23` sí son válidos en la ruta. Una base inválida produce `SDK_INVALID_BASE_URL` al crear el cliente.

Los endpoints empiezan con `/` y se añaden al prefijo: `/v1` más `/accounts` forma `/v1/accounts`. Se rechazan URLs absolutas, otro host, barras invertidas y fragmentos. Los segmentos de puntos solo se normalizan dentro del prefijo; `/../admin` y equivalentes codificados no pueden salir de él. La URL final se valida de nuevo después del middleware y antes del transporte. Estas reglas no sustituyen autorización ni validación de rutas del servidor.

Los headers no distinguen mayúsculas. Prioridad: headers por solicitud, defaults del cliente y Content-Type JSON automático. Los nombres se normalizan a minúsculas y se recortan espacios y tabs exteriores de los valores. Nombres o controles inválidos producen `SDK_INVALID_HEADERS` antes del transporte. Los defaults se copian y congelan; los headers finales del middleware se validan otra vez.

La query admite strings, números, booleanos y arrays. Un array produce claves repetidas; null y undefined se omiten. Una opción query explícita reemplaza las claves coincidentes del endpoint.

POST/PUT serializan JSON. Un fallo de serialización, incluido un valor suministrado que se serializa como undefined, produce `SDK_BODY_NOT_SERIALIZABLE`. Un cuerpo omitido permanece ausente.

El timeout tiene prioridad solicitud, cliente y **10000 ms** por defecto. Admite enteros de `0` a `2147483647`; `0` desactiva el temporizador. Los valores inválidos producen `SDK_INVALID_TIMEOUT` sin crear temporizadores.

## Respuestas y decodificadores

| `responseType`      | Comportamiento                                               |
| ------------------- | ------------------------------------------------------------ |
| `json`, por defecto | Interpreta JSON; solo espacios se considera vacío            |
| `text`              | Conserva texto y espacios                                    |
| `empty`             | No devuelve datos después de que el transporte lea el cuerpo |

El estado 204 y los cuerpos vacíos entregan `data: undefined` sin ejecutar el decoder. Se exige un estado HTTP entero de 100 a 599, también para transportes personalizados y middleware. Estados inválidos producen `SDK_RESPONSE_INVALID`; estados válidos fuera de 2xx producen `SDK_HTTP_FAILURE` antes de decodificar el cuerpo exitoso.

Un genérico es una aserción, no validación en ejecución. Un decoder recibe `unknown` y devuelve `T` o `Promise<T>`; lanzar un error o rechazar la promesa produce `SDK_RESPONSE_INVALID`. JSON exitoso ilegible produce `SDK_RESPONSE_PARSE_FAILED`. [Ejemplo de decoder](integration-guide.md#validar-el-modelo-de-la-api).

El cliente captura `responseType` y la función decoder al iniciar la solicitud; reemplazarlos después no cambia una respuesta pendiente. Desde **0.1.2**, conserva como `this` el objeto original de los métodos decoder, incluidos heredados y asíncronos. RxJS lee opciones por suscripción y conserva ese receptor. Se comprueba cancelación antes y después de decodificar; un resultado tardío no se entrega tras expirar la operación.

## Errores

Las operaciones rechazan con `HttpError`; utiliza `isHttpError` porque TypeScript no tipa los rechazos de Promise. La configuración estática del cliente puede lanzar de forma síncrona. Cada campo tiene una función distinta:

- `sdkCode`: código específico del SDK.
- `kind`: categoría general de tratamiento.
- `details.code`: código opcional del backend, separado de `sdkCode`.
- `message`: diagnóstico técnico predeterminado, no una clave estable de traducción.

| Código                       | Significado                                      |
| ---------------------------- | ------------------------------------------------ |
| `SDK_INVALID_BASE_URL`       | Base del cliente inválida                        |
| `SDK_INVALID_ENDPOINT`       | Endpoint inválido o destino fuera de la frontera |
| `SDK_INVALID_TIMEOUT`        | Timeout inválido                                 |
| `SDK_INVALID_HEADERS`        | Nombre o valor de header inválido                |
| `SDK_BODY_NOT_SERIALIZABLE`  | Cuerpo no serializable como JSON                 |
| `SDK_RESPONSE_INVALID`       | Estado HTTP inválido o fallo del decoder         |
| `SDK_RESPONSE_PARSE_FAILED`  | JSON de respuesta exitosa ilegible               |
| `SDK_HTTP_FAILURE`           | Estado HTTP fuera de 2xx                         |
| `SDK_REQUEST_TIMEOUT`        | Tiempo máximo agotado                            |
| `SDK_REQUEST_CANCELLED`      | Cancelación de la operación                      |
| `SDK_NETWORK_FAILURE`        | Fallo de Fetch, lectura del cuerpo o redirección |
| `SDK_MIDDLEWARE_NEXT_REUSED` | Middleware reenvía más de una vez                |
| `SDK_MIDDLEWARE_CLOSED`      | Continuación después del cierre                  |
| `SDK_MIDDLEWARE_INCOMPLETE`  | Pipeline termina con transporte pendiente        |
| `SDK_UNKNOWN_FAILURE`        | Fallo no clasificado de middleware o transporte  |
| `SDK_CLIENT_DISPOSED`        | Solicitud nueva sobre un cliente cerrado         |
| `SDK_CUSTOM_ERROR`           | Error construido con la firma deprecada          |

Las categorías son `http`, `network`, `timeout`, `cancelled`, `parse`, `validation` y `unknown`. `SDK_ERROR_CATALOG` contiene códigos, categorías y mensajes congelados; `SdkErrorCode` se deriva de sus claves.

`new HttpError(sdkCode, details?)` obtiene categoría y mensaje del catálogo. La firma deprecada `new HttpError(kind, message, details?)` sigue disponible con `SDK_CUSTOM_ERROR`. Los detalles se copian y congelan.

Solo se preserva metadata HTTP permitida: estado, código backend e identificador de correlación. Headers de solicitud, payloads, mensajes arbitrarios del backend, stack y causas originales no cruzan la frontera del error serializado. Los códigos backend admiten 1–64 caracteres y los IDs de correlación 1–128, con letras ASCII, dígitos y `._:-`. La metadata inválida se descarta al construir o decodificar; los envelopes malformados se rechazan. Esta política de identificadores es una decisión del SDK, no un estándar HTTP o bancario.

## Loading concurrente

```ts
const unsubscribe = client.loading.subscribe(({ activeCount, isLoading }) => {
  console.log(activeCount, isLoading);
});

const current = client.loading.getSnapshot();
unsubscribe();
```

Loading cuenta operaciones completas, incluido middleware y decodificación asíncrona. Cada cliente tiene su contador y todas las rutas de finalización lo liberan. Los snapshots son inmutables y conservan su referencia hasta un cambio de estado.

La suscripción entrega inmediatamente el snapshot actual. Cada llamada crea un registro independiente, aunque repita el callback; desuscribirse es idempotente. Las excepciones de observadores no rompen HTTP ni otros observadores; el consumidor debe diagnosticar sus callbacks.

Las transiciones reentrantes se encolan y entregan en orden, sin temporizadores. Si un observador inicia otra petición, los demás pueden observar `0 → 1 → 2 → 1 → 0`. Durante la notificación, `getSnapshot()` puede reflejar un estado más reciente que la transición encolada del callback. Un observador nuevo recibe el estado actual, no eventos anteriores; desuscribirse detiene entregas pendientes de ese registro.

El cierre descarta transiciones pendientes, entrega el snapshot vacío final a los observadores que aún no lo recibieron y elimina sus registros. Cerrar un tracker ya inactivo conserva la referencia del snapshot vacío.

## Middleware y transporte

Los middleware usan contratos HTTP del SDK, no interceptores del framework. La solicitud sigue el orden del array y la respuesta el inverso. Devuelve o espera `next(request)` para conservar finalización y errores; también puedes responder sin reenviar.

Cada operación cierra su propio ámbito de continuaciones. Llamar `next` dos veces mientras está activo produce `SDK_MIDDLEWARE_NEXT_REUSED`; usarlo tras el cierre produce `SDK_MIDDLEWARE_CLOSED`. Devolver una respuesta con transporte reenviado todavía pendiente produce `SDK_MIDDLEWARE_INCOMPLETE` y lo aborta. Un catch exterior no permite ocultar HTTP pendiente.

Si un middleware inicia el transporte y falla antes de esperarlo, el SDK aborta trabajo pendiente y conserva el error original normalizado. También observa los rechazos reenviados abandonados para evitar promesas rechazadas sin manejar. Abortar no revierte efectos del servidor ni detiene un transporte que ignore cancelación.

La señal pertenece al SDK. Reemplazar `signal` en el objeto reenviado no reemplaza el ámbito de cancelación ni aborta el controlador sustituto. Aporta cancelación externa mediante `RequestOptions.signal` antes de entrar al middleware.

`HttpTransport` recibe URL resuelta, método, headers normalizados, cuerpo serializado opcional y señal. Devuelve estado, headers y cuerpo de texto consumido; no interpreta modelos. El transporte debe respetar la señal. La promesa del cliente finaliza al cancelar aunque el transporte no coopere, pero el SDK no puede detener sus efectos externos.

Fetch es el adaptador predeterminado, con `credentials: 'omit'` y `redirect: 'error'`. Las políticas con cookies necesitan transporte explícito. Leer el cuerpo dentro del adaptador permite cubrir la descarga con el timeout. No se añaden retry, caché ni reproducción compartida automática.

## Ciclo de vida y microfrontends

El ámbito que crea el cliente es propietario de su cierre. Reutiliza un cliente por montaje independiente. Los providers Angular y React gestionan sus propios clientes; un componente que usa el cliente de un ancestro cancela su operación en lugar de cerrar ese cliente compartido.

`dispose()` es terminal e idempotente: cancela pendientes con `SDK_REQUEST_CANCELLED`, libera observadores y deja loading en cero. Solicitudes nuevas fallan con `SDK_CLIENT_DISPOSED`; un remontaje crea otro cliente. Una suscripción posterior al cierre recibe el snapshot vacío sin quedar retenida.

La preparación puede ejecutar código del consumidor: `toJSON` del cuerpo o getters de opciones y headers. Cerrar durante la preparación cancela una operación iniciada antes del cierre y evita el transporte. Las llamadas posteriores conservan `SDK_CLIENT_DISPOSED`. Se comprueba cancelación otra vez antes del transporte y antes y después de decodificar.

El timeout cubre pipeline, comunicación, descarga y decodificación asíncrona; no interrumpe JavaScript síncrono. Cancelar o agotar tiempo no revierte escrituras: no reintentes POST/PUT automáticamente sin una estrategia de idempotencia con el backend.

Clientes y loading son locales a cada instancia. Aplicaciones independientes pueden instalar versiones aprobadas distintas sin compartir constructor ni singleton. Si un host usa Federation con shared singletons, debe definir restricciones de versión y pruebas host/remotos. [Escenarios de copias independientes](testing-strategy.md#qué-verifican-las-pruebas).

## Errores entre copias del paquete

`isHttpError` reconoce instancias Error compatibles de copias independientes, sin depender solo de `instanceof`. Un objeto JSON no es una instancia Error. Utiliza un envelope explícito para una frontera JSON:

```ts
import { HttpError, parseHttpError } from '@neslijhan/http-sdk';

const source = new HttpError('SDK_HTTP_FAILURE', { status: 503, code: 'SERVICE_UNAVAILABLE' });
const wire: unknown = JSON.parse(JSON.stringify(source));
const received = parseHttpError(wire) ?? new HttpError('SDK_UNKNOWN_FAILURE');
```

`HttpErrorData` contiene `type`, `version`, `sdkCode`, `kind` y `details` permitidos. La versión del protocolo es independiente de la versión npm. La recepción valida código, categoría, estado y campos, reconstruyendo el mensaje local del catálogo. El mensaje arbitrario del constructor deprecado no cruza esa frontera.

`parseHttpError` devuelve undefined ante versiones, códigos o contratos desconocidos; el consumidor aplica fallback. `isHttpErrorData` valida estructura, no identidad del emisor. La aplicación valida el origen y canal por separado.

## Propiedad en integraciones opcionales

RxJS envuelve el cliente de promesas y delega loading y cierre. Cada suscripción crea un AbortController de operación; su limpieza retira listeners externos y cancela solo esa operación. Dos suscripciones crean dos peticiones salvo que la aplicación añada una política explícita para compartirlas.

Angular registra APIs nombradas de forma lazy en un EnvironmentInjector y las libera con DestroyRef. Los hijos heredan el registro salvo override completo. Los wrappers pueden ser distintos y compartir el cliente y loading del mismo nombre.

React crea clientes en un efecto y presenta `fallback` mientras prepara el ámbito. Cleanup libera ese ámbito; otro setup, incluido StrictMode, crea clientes nuevos. Cambiar la referencia de `apis` reemplaza el ámbito y remonta hijos; trata la configuración como estable e inmutable. SSR presenta el fallback y no hace prefetch.

Los nombres se validan en ejecución, sin inferir una unión automática entre Provider y consumidores. Los registros parcialmente creados se disponen si otra configuración falla. [Ejemplos de integración](integration-guide.md).
