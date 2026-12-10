/** Fuente única de códigos, categorías y mensajes técnicos; el código del backend vive en details.code. */
export const SDK_ERROR_CATALOG = {
  // Fallos de configuración, serialización o validación de contratos.
  SDK_INVALID_BASE_URL: {
    kind: 'validation',
    message: 'La URL base debe ser HTTP(S), sin credenciales, query ni fragmento.',
  },
  SDK_INVALID_ENDPOINT: {
    kind: 'validation',
    message:
      'El endpoint debe ser una ruta relativa que conserve el origen y el prefijo configurados.',
  },
  SDK_INVALID_TIMEOUT: {
    kind: 'validation',
    message: 'El timeout debe ser un entero entre 0 y 2147483647 milisegundos.',
  },
  SDK_INVALID_HEADERS: {
    kind: 'validation',
    message: 'Los encabezados HTTP contienen un nombre o valor inválido.',
  },
  SDK_BODY_NOT_SERIALIZABLE: {
    kind: 'validation',
    message: 'El cuerpo debe ser serializable como JSON.',
  },
  SDK_RESPONSE_INVALID: {
    kind: 'validation',
    message: 'La respuesta no cumple el contrato esperado.',
  },
  // Un JSON ilegible es distinto de un JSON válido que incumple el modelo esperado.
  SDK_RESPONSE_PARSE_FAILED: {
    kind: 'parse',
    message: 'La respuesta no contiene JSON válido.',
  },
  // El estado HTTP se clasifica aparte de timeout, cancelación y fallos de comunicación.
  SDK_HTTP_FAILURE: {
    kind: 'http',
    message: 'El servicio respondió con estado {status}.',
  },
  SDK_REQUEST_TIMEOUT: {
    kind: 'timeout',
    message: 'Se agotó el tiempo de espera.',
  },
  SDK_REQUEST_CANCELLED: {
    kind: 'cancelled',
    message: 'La solicitud fue cancelada.',
  },
  SDK_NETWORK_FAILURE: {
    kind: 'network',
    message: 'No se pudo conectar con el servicio.',
  },
  // Errores de extensiones, ciclo de vida y compatibilidad con la firma anterior.
  SDK_MIDDLEWARE_NEXT_REUSED: {
    kind: 'unknown',
    message: 'Un middleware intentó continuar la solicitud más de una vez.',
  },
  SDK_MIDDLEWARE_CLOSED: {
    kind: 'unknown',
    message: 'Un middleware intentó continuar una operación finalizada.',
  },
  SDK_MIDDLEWARE_INCOMPLETE: {
    kind: 'unknown',
    message: 'Un middleware finalizó dejando un transporte pendiente.',
  },
  SDK_UNKNOWN_FAILURE: {
    kind: 'unknown',
    message: 'No se pudo completar la operación.',
  },
  SDK_CLIENT_DISPOSED: {
    kind: 'cancelled',
    message: 'El cliente HTTP fue liberado y no puede iniciar nuevas solicitudes.',
  },
  SDK_CUSTOM_ERROR: {
    kind: 'unknown',
    message: 'Error definido por una extensión del consumidor.',
  },
} as const;

// as const protege los tipos; congelar entradas y catálogo protege también durante la ejecución.
for (const definition of Object.values(SDK_ERROR_CATALOG)) Object.freeze(definition);
Object.freeze(SDK_ERROR_CATALOG);

// Los tipos se derivan de los datos para no mantener enums o listas paralelas.
export type SdkErrorCode = keyof typeof SDK_ERROR_CATALOG;
export type HttpErrorKind = (typeof SDK_ERROR_CATALOG)[SdkErrorCode]['kind'];
