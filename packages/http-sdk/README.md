# @neslijhan/http-sdk

Cliente REST headless con núcleo agnóstico de frameworks. La raíz de promesas no necesita dependencias de runtime. `/rxjs`, `/angular` y `/react` son entradas opcionales con sus respectivos peers; Angular reutiliza RxJS. Requiere URL, AbortController, temporizadores y Fetch para el transporte predeterminado. Se verifica Node 22, Chromium, Angular 21.2.27 y React 19.2.9; no se garantiza React Native/WebViews ni una matriz histórica completa de los rangos peer.

## Contrato público

```ts
import { createHttpClient, isHttpError } from '@neslijhan/http-sdk';
const client = createHttpClient({ baseURL: 'https://api.example.test/v1', timeout: 10000 });
try {
  const result = await client.get<{ id: string }[]>('/items', {
    query: { page: 1, tag: ['a', 'b'] },
    headers: { 'X-Correlation-ID': 'demo-123' },
    signal: new AbortController().signal,
  });
  // result: { data: T | undefined, status: number, headers: HeaderMap }
} catch (error) {
  if (isHttpError(error)) console.log(error.kind, error.details.status);
}
```

Métodos: `get<T>`, `post<TResponse, TBody>`, `put<TResponse, TBody>` y `delete<T = void>`. GET/DELETE no aceptan cuerpo. POST/PUT serializan JSON. Esta versión no maneja archivos, streams ni FormData.

`baseURL` admite HTTP(S), un prefijo de ruta y ningún query, fragmento o credencial. También se rechazan los delimitadores vacíos `?` y `#` al final de la base con `SDK_INVALID_BASE_URL`; los caracteres de ruta codificados como `%3F` y `%23` se conservan. El endpoint debe comenzar con `/`; se añade al prefijo (`/v1` + `/items`). No se permiten endpoints absolutos ni cambios de origen. La URL resuelta debe permanecer dentro del prefijo configurado. Se rechazan rutas como `/../admin` y `/%2e%2e/admin` cuando salen de él. Se permite normalizar segmentos dentro del prefijo. Esta comprobación utiliza URL; no sustituye autorización ni reglas de decodificación del servidor.

Headers sin distinción de mayúsculas: valores por solicitud reemplazan defaults; estos reemplazan el Content-Type automático para cuerpos JSON. Se copia y congela la configuración de headers del cliente. Se validan nombres HTTP y valores sin controles inválidos; se recortan espacios y tabs exteriores. La validación también se realiza después del middleware, antes del transporte. Un fallo produce `SDK_INVALID_HEADERS`, sin intentar la conexión. Query admite escalares y arrays como claves repetidas; null/undefined se omiten. Una query explícita reemplaza la misma clave del endpoint.

Timeout por solicitud > timeout del cliente > 10000 ms. Solo se aceptan enteros entre `0` y `2147483647` ms; `0` lo desactiva. Los valores fuera de rango producen `SDK_INVALID_TIMEOUT` y no crean temporizadores. El timeout cubre pipeline, comunicación y lectura de cuerpo; no puede interrumpir código JavaScript síncrono de un middleware o decodificador. La cancelación aborta el transporte y libera recursos. Un transporte personalizado debe respetar la señal; la promesa del cliente finaliza al cancelar aunque ese transporte incumpla el contrato, pero no puede detener sus efectos externos.

## Respuestas y validación

`responseType` es `json` por defecto; `text` entrega el texto y `empty` descarta el cuerpo ya leído. 204 y cuerpos vacíos entregan `data: undefined`. En modo texto se preservan los espacios; en modo JSON un cuerpo formado solo por espacios se trata como vacío. Antes de clasificar la respuesta, se exige un estado HTTP entero entre 100 y 599. Un transporte o middleware que entregue `NaN`, un estado fraccionario o fuera de rango produce `SDK_RESPONSE_INVALID`, también con `responseType: empty`. Un estado válido fuera de 200–299 produce `SDK_HTTP_FAILURE` antes de decodificar el cuerpo exitoso.

Un genérico no valida JSON en runtime. Usa un decodificador:

```ts
const result = await client.get('/item', {
  decode(value: unknown) {
    if (
      typeof value !== 'object' ||
      value === null ||
      !('id' in value) ||
      typeof value.id !== 'string'
    ) {
      throw new Error('Invalid item');
    }
    return { id: value.id };
  },
});
// result.data: { id: string } | undefined
```

## Errores

Todas las operaciones rechazan con `HttpError`. TypeScript no tipa el rechazo de Promise: utiliza `isHttpError`.

El catálogo público `SDK_ERROR_CATALOG` concentra códigos estables, categorías y mensajes técnicos. Tanto el catálogo como sus entradas están congelados. `SdkErrorCode` se deriva de sus claves; no existe un enum paralelo.

- `error.sdkCode`: código propio del SDK, por ejemplo `SDK_INVALID_TIMEOUT`.
- `error.kind`: categoría para tratamiento general.
- `error.details.code`: código del backend, cuando se permite preservarlo.
- `error.message`: diagnóstico técnico predeterminado; no debe usarse para decidir lógica ni como clave de traducción.

```ts
import { HttpError, SDK_ERROR_CATALOG, type SdkErrorCode } from '@neslijhan/http-sdk';
const code: SdkErrorCode = 'SDK_REQUEST_TIMEOUT';
const error = new HttpError(code);
console.log(error.kind, SDK_ERROR_CATALOG[code].message);
```

| Código                       | Uso                                            |
| ---------------------------- | ---------------------------------------------- |
| `SDK_INVALID_BASE_URL`       | URL base inválida                              |
| `SDK_INVALID_ENDPOINT`       | Ruta inválida o fuera del prefijo              |
| `SDK_INVALID_TIMEOUT`        | Timeout fuera del rango soportado              |
| `SDK_INVALID_HEADERS`        | Nombre o valor de header inválido              |
| `SDK_BODY_NOT_SERIALIZABLE`  | Cuerpo no serializable como JSON               |
| `SDK_RESPONSE_INVALID`       | Estado HTTP inválido o fallo del decodificador |
| `SDK_RESPONSE_PARSE_FAILED`  | JSON ilegible                                  |
| `SDK_HTTP_FAILURE`           | Estado HTTP no exitoso                         |
| `SDK_REQUEST_TIMEOUT`        | Tiempo agotado                                 |
| `SDK_REQUEST_CANCELLED`      | Cancelación del consumidor                     |
| `SDK_NETWORK_FAILURE`        | Fallo de comunicación del adaptador Fetch      |
| `SDK_MIDDLEWARE_NEXT_REUSED` | Un middleware invoca next más de una vez       |
| `SDK_MIDDLEWARE_CLOSED`      | Continuación fuera de la operación activa      |
| `SDK_MIDDLEWARE_INCOMPLETE`  | El pipeline termina con transporte pendiente   |
| `SDK_UNKNOWN_FAILURE`        | Fallo inesperado sin clasificación             |
| `SDK_CLIENT_DISPOSED`        | Cliente liberado; requiere una nueva instancia |
| `SDK_CUSTOM_ERROR`           | Error construido con la firma anterior         |

La nueva firma es `new HttpError(sdkCode, details?)`; deriva categoría y mensaje del catálogo. La firma anterior `new HttpError(kind, message, details?)` sigue funcionando, está marcada `@deprecated` y conserva la categoría/mensaje proporcionados, con `sdkCode: SDK_CUSTOM_ERROR`. No se retira en esta versión. Los transportes personalizados pueden migrar a códigos del catálogo sin cambiar su contrato de transporte. Los detalles se copian y congelan al construir el error.

| kind         | Significado                                                                     |
| ------------ | ------------------------------------------------------------------------------- |
| `http`       | Estado fuera de 200–299; details incluye status y metadatos permitidos          |
| `network`    | Fallo del adaptador Fetch, incluyendo lectura de cuerpo o redirección rechazada |
| `timeout`    | Tiempo límite agotado                                                           |
| `cancelled`  | Cancelación del consumidor                                                      |
| `parse`      | JSON exitoso ilegible                                                           |
| `validation` | Configuración por solicitud, cuerpo o respuesta inválidos                       |
| `unknown`    | Excepción inesperada del transporte personalizado o middleware                  |

La fábrica valida configuración estática sincrónicamente y puede lanzar errores del catálogo de categoría `validation`. Las operaciones normalizan errores asíncronos. No se incluyen payloads, headers de solicitud, mensajes del backend ni causas originales en el error. Se preservan únicamente `status`, `code` del backend y `x-correlation-id` válidos. El consumidor decide el mensaje visual.

La política de esta propuesta admite identificadores de backend de 1..64 caracteres y correlación de 1..128, con letras ASCII mayúsculas/minúsculas, números y los caracteres `._:-`. Ejemplos: `service.unavailable:01` y `trace.span:01`. Se rechazan espacios, controles y otros caracteres; no se recortan ni convierten los valores. La decodificación y toJSON descartan metadata inválida; isHttpErrorData rechaza envelopes con campos inválidos o desconocidos. Esta política no procede de un contrato bancario ni es una exigencia de HTTP; debe contrastarse al adoptar el SDK. Los códigos SDK\_\* siguen siendo los del catálogo estricto.

## Actividad concurrente

```ts
const unsubscribe = client.loading.subscribe((snapshot) => {
  // Primera notificación inmediata. Luego una por inicio/finalización.
  console.log(snapshot.activeCount, snapshot.isLoading);
});
unsubscribe(); // idempotente
```

Los snapshots son inmutables y estables entre cambios. Cada cliente tiene su tracker. Los listeners que lanzan excepciones se aíslan para no romper solicitudes ni otros listeners. La app es responsable de diagnosticar sus callbacks. Loading cuenta operaciones completas, no estados de pantallas ni intentos de red. Se limpia en éxito, error, timeout y cancelación.

Cada subscribe crea un registro independiente, incluso al reutilizar el mismo callback. Su desuscripción es idempotente y evita nuevas entregas pendientes a ese registro. El estado inicial se entrega inmediatamente; una suscripción nueva no recibe transiciones anteriores a su registro.

Los cambios iniciados desde un callback se encolan y sus notificaciones se entregan en orden, sin temporizadores. Por ejemplo, un observador que inicia una segunda operación permite que los demás reciban 0 → 1 → 2 → 1 → 0. getSnapshot siempre devuelve el estado más reciente; durante reentrancia, el argumento de un callback representa la transición en curso y puede preceder a ese estado más reciente. Al cerrar, se descartan transiciones pendientes y se entrega el snapshot final vacío a los observadores activos que aún no lo recibieron; cerrar estando inactivo conserva la referencia del snapshot.

## Middleware y transporte

```ts
import type { HttpMiddleware, HttpTransport } from '@neslijhan/http-sdk';
const correlation: HttpMiddleware = (request, next) =>
  next({
    ...request,
    headers: { ...request.headers, 'x-correlation-id': crypto.randomUUID() },
  });
const fake: HttpTransport = async () => ({
  status: 200,
  headers: {},
  body: '{"ok":true}',
});
const customized = createHttpClient({
  baseURL: 'https://api.example.test',
  middleware: [correlation],
  transport: fake,
});
```

Orden de ida: declaración; retorno: inverso. `next` se invoca como máximo una vez. Se permite cortocircuitar devolviendo una respuesta. Cada operación tiene su propio contexto de ejecución; sus continuaciones se cierran cuando el pipeline finaliza. Un `next` guardado no puede iniciar HTTP después del cierre: rechaza con `SDK_MIDDLEWARE_CLOSED`. Mientras la operación siga activa, una segunda llamada produce `SDK_MIDDLEWARE_NEXT_REUSED`; después del cierre prevalece `SDK_MIDDLEWARE_CLOSED`. El middleware trabaja con contratos HTTP del SDK; la decodificación ocurre después del pipeline. No modifica el objeto recibido. Retry y múltiples intentos no forman parte del contrato de esta versión.

Devuelve o espera la promesa de next. Si un middleware inicia next y falla antes de esperar su resultado, el SDK aborta el transporte pendiente y rechaza con el error original normalizado; no lo sustituye por cancelación. También observa los rechazos del trabajo reenviado para que abandonar esa promesa no genere un rechazo sin manejar. El aborto no revierte efectos ya ejecutados por el servidor. Si el pipeline devuelve una respuesta mientras el transporte reenviado sigue pendiente, rechaza con `SDK_MIDDLEWARE_INCOMPLETE` y aborta ese transporte. La comprobación ocurre al finalizar toda la cadena; capturar un error en un middleware exterior no permite dejar HTTP huérfano. Una respuesta de caché que no llama a next sigue siendo válida. El éxito normal no aborta la señal del transporte.

La señal de TransportRequest pertenece al SDK. Cada paso captura la señal recibida y la conserva al reenviar la solicitud; asignar otra signal en el objeto entregado a next no reemplaza la cancelación de la operación ni afecta al controlador ajeno. Para aportar cancelación adicional utiliza RequestOptions.signal antes de entrar al pipeline. Middleware posteriores y transporte mantienen la misma señal controlada por timeout, cancelación externa y dispose.

`HttpTransport` recibe URL resuelta, método, headers, cuerpo serializado opcional y signal. Devuelve status, headers y cuerpo de texto consumido. No devuelve tipos de Fetch ni interpreta modelos de dominio. El adaptador predeterminado usa `credentials: omit` y `redirect: error`; configuraciones con cookies requieren un transporte explícito.

## Distribución

Se exportan la raíz de promesas y las entradas opcionales `/rxjs`, `/angular` y `/react`, con JavaScript ESM y `.d.ts`. Los demás subpaths son privados; no hay API CommonJS. Los consumidores de la raíz no necesitan instalar Angular, React ni RxJS. API experimental 0.1.0: consulta CHANGELOG y la política de compatibilidad del repositorio. Publicado en npm como `@neslijhan/http-sdk`. Instala con `npm install @neslijhan/http-sdk@0.1.0`. Para probar el paquete antes de publicarlo, instala el `.tgz` generado por `pnpm pack:sdk`.

## Microfrontends y ciclo de vida

Crea un cliente por instancia montada del microfrontend. Cada cliente posee configuración, registro de solicitudes y observadores propios. No se utiliza un store global, registro global de clientes, storage de sesión ni dependencia singleton de Angular/React.

```ts
const client = createHttpClient({ baseURL: 'https://api.example.test/accounts' });
const unsubscribe = client.loading.subscribe((snapshot) => renderActivity(snapshot.activeCount));
const pending = client.get('/items').catch((error) => {
  if (isHttpError(error) && error.kind === 'cancelled') return;
  throw error;
});
// Al desmontar el microfrontend:
unsubscribe();
client.dispose();
await pending;
```

`dispose()` es idempotente. Cancela operaciones pendientes con `SDK_REQUEST_CANCELLED`, deja loading en cero, emite el snapshot final si había actividad y libera los observadores. Los timers/listeners de cada operación se liberan en su finally. Las llamadas nuevas rechazan con `SDK_CLIENT_DISPOSED`. Un montaje posterior crea otro cliente; no reutiliza uno liberado. Una suscripción sobre un cliente liberado recibe inmediatamente el snapshot vacío y no queda registrada. Los consumidores deben manejar el rechazo de sus promesas, también al desmontar.

La preparación puede ejecutar código del consumidor, como toJSON del cuerpo o getters de opciones/headers. Si ese código dispone el cliente y la preparación termina sin otro error, la operación iniciada antes del cierre rechaza con SDK_REQUEST_CANCELLED antes del pipeline y no envía HTTP; las llamadas iniciadas después conservan SDK_CLIENT_DISPOSED. La vigencia se comprueba también después de normalizar headers de middleware y antes de decodificar la respuesta.

La cancelación al desmontar no revierte operaciones que el servidor ya haya aplicado. No reenvíes automáticamente POST/PUT tras un timeout/cancelación; una integración transaccional requiere estrategia de idempotencia y consulta de estado en el backend.

Cada operación permite además su propio AbortSignal, para cancelar búsquedas reemplazadas sin afectar solicitudes hermanas. No agregues dispose a la limpieza de un componente si ese cliente pertenece a un ámbito superior. En React StrictMode, la limpieza y nueva ejecución de effects requieren crear un nuevo cliente para la nueva vida, no reutilizar uno ya dispuesto.

## Errores entre copias del paquete

`isHttpError` admite instancias de copias distintas del SDK que implementen el protocolo v1 conocido; no depende exclusivamente de instanceof. Un objeto JSON no es una instancia de Error. Para eventos, postMessage o fronteras de aplicación, utiliza un envelope explícito:

```ts
import { HttpError, parseHttpError } from '@neslijhan/http-sdk';
const source = new HttpError('SDK_HTTP_FAILURE', { status: 503, code: 'SERVICE_UNAVAILABLE' });
const wire: unknown = JSON.parse(JSON.stringify(source)); // source.toJSON()
const received = parseHttpError(wire) ?? new HttpError('SDK_UNKNOWN_FAILURE');
```

`HttpErrorData` contiene type, version, sdkCode, kind y details. El formato v1 es independiente de la versión npm. No serializa mensajes arbitrarios, stack, payloads ni causas; solo metadata permitida. La recepción valida la combinación de código/categoría, status y metadata, y reconstruye el mensaje local del catálogo. El constructor legacy conserva kind pero su mensaje personalizado no cruza la frontera.

`parseHttpError` devuelve undefined para versiones/códigos desconocidos o contratos inválidos: el consumidor debe aplicar fallback. No se afirma interoperabilidad automática con futuras versiones incompatibles. `isHttpErrorData` y los marcadores son validación de contrato, no autenticación del emisor; valida origen/canal en la aplicación.

## Distribución en aplicaciones independientes

Cada aplicación puede instalar y compilar su propia versión aprobada. No se exige compartir el SDK como singleton en Federation ni compartir la instancia del cliente. Una plataforma puede deduplicar versiones compatibles deliberadamente; si usa shared singletons, debe verificar sus restricciones de versión en host y remotos.

Autenticación, renovación de sesión y permisos pertenecen al host/aplicación. Un middleware puede obtener el token actual mediante una función proporcionada por esa integración en cada solicitud; no captures un token estático en un módulo global ni persistas credenciales desde el SDK. Cada integración posee sus middleware y no debe compartir cierres mutables accidentalmente.

Se comprueban dos copias independientes del paquete instalado y dos grafos de módulos ESM en un host mínimo Chromium, con Fetch, intercambio de errores, cancelación, aislamiento y remount. Ese harness verifica contratos del SDK; no es una aplicación Native Federation/Module Federation ni una matriz de navegadores mobile/WebViews.

## Adaptador Observable opcional

Instala el SDK y `rxjs@7.8.2` si necesitas este estilo de consumo. La dependencia peer declarada admite RxJS >=7.8.0 <8. RxJS es independiente de Angular; se carga únicamente al importar la entrada `/rxjs`. La entrada raíz funciona sin tener RxJS instalado.

```ts
import { createHttpClient } from '@neslijhan/http-sdk';
import { createObservableHttpClient } from '@neslijhan/http-sdk/rxjs';

const core = createHttpClient({ baseURL: 'https://api.example.test' });
const client = createObservableHttpClient(core);
const subscription = client.get('/accounts').subscribe({
  next: (response) => console.log(response.status),
  error: (error) => console.error(error.sdkCode),
});
subscription.unsubscribe(); // aborta solo esta solicitud
client.dispose(); // libera el mismo cliente core; afecta todas sus operaciones
```

Cada Observable es frío: crear el Observable no dispara HTTP, y cada suscripción crea su propia solicitud y AbortController. La desuscripción aborta la operación, libera el listener de una señal externa y no libera todo el cliente. `switchMap` cancela la operación anterior; `retry` crea un nuevo intento y presupuesto de timeout por suscripción. El SDK no activa retry automáticamente: decide idempotencia antes de aplicarlo, en especial para POST/PUT financieros.

Los headers, query, timeout, decode y signal conservan su significado. Una señal externa preabortada produce `SDK_REQUEST_CANCELLED` sin entrar al transporte. Loading y errores pertenecen al cliente base; no se duplican en el adaptador. La reducción del contador tras desuscribirse se completa cuando finaliza la promesa interna cancelada. `dispose()` del adaptador delega al cliente base y cancela las suscripciones activas a través de su contrato de error; no es una operación de desuscripción individual.

El adaptador no comparte/reproduce respuestas ni implementa caché implícita. Si se suscriben dos consumidores, habrá dos solicitudes. Solo añade share/replay con una política de propiedad y cancelación deliberada.

## APIs nombradas con Angular

Instala Angular y RxJS en la aplicación. En la composición registra las bases:

```ts
import { provideHttpSdk, injectHttpClient } from '@neslijhan/http-sdk/angular';

// Dentro del array providers de bootstrapApplication o un EnvironmentInjector propio:
provideHttpSdk({
  products: { baseURL: 'http://localhost:3001/api/products/v1' },
  movements: { baseURL: 'http://localhost:3001/api/movements/v1' },
});

// Dentro de un servicio o componente, en un contexto de inyección:
const products = injectHttpClient('products');
const request$ = products.get('/accounts');
```

Se obtiene ObservableHttpClient: suscribirse ejecuta HTTP y desuscribirse cancela esa operación. El registro es lazy y pertenece al injector; DestroyRef dispone sus clientes al destruir ese ámbito. Un hijo hereda el registro salvo un override completo con provideHttpSdk. Dos inyecciones pueden devolver wrappers distintos que comparten el mismo cliente y loading.

## APIs nombradas con React

Instala React en la aplicación. Define la configuración estable fuera del render o mediante useMemo:

```tsx
import { HttpSdkProvider, useHttpClient } from '@neslijhan/http-sdk/react';

const apis = {
  products: { baseURL: 'http://localhost:3001/api/products/v1' },
  movements: { baseURL: 'http://localhost:3001/api/movements/v1' },
};

// En la composición:
<HttpSdkProvider apis={apis} fallback={<p>Preparando aplicación…</p>}>
  <App />
</HttpSdkProvider>;

// Dentro de un componente o hook:
const client = useHttpClient('movements');
// Desde un efecto o evento: await client.get('/movements', { signal, decode });
```

Cada Provider crea clientes en un efecto y libera su ámbito en cleanup; un montaje nuevo o setup repetido de StrictMode recibe clientes nuevos. Presenta fallback, null por defecto, hasta disponer de un ámbito preparado. Cambiar la referencia de apis reemplaza todo el ámbito y desmonta sus consumidores; una configuración inline recreada en cada render puede reiniciar estados y solicitudes. Trata apis como inmutable y conserva su referencia estable. El Provider más cercano determina el ámbito; no existe singleton de clientes en el módulo.

useHttpClient devuelve HttpClient de promesas. El Provider en servidor solo presenta fallback; no incorpora prefetch ni soporte SSR completo. En ambas integraciones los nombres se validan en ejecución, sin inferencia automática de una unión de nombres entre Provider y consumidores. Un nombre desconocido lanza un error explícito. Los clientes tienen headers, timeout, pendientes y loading independientes; la creación parcial fallida libera los ya construidos. Un componente no debe disponer clientes de un ámbito superior. Los ejemplos usan rutas ficticias del mock del caso.
