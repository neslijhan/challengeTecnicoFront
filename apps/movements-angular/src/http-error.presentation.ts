import type { HttpError, SdkErrorCode } from '@frontend-platform/http-sdk';

/** Contenido visual propio de esta aplicación; no forma parte del contrato del SDK. */
export interface ErrorPresentation {
  readonly title: string;
  readonly message: string;
}

export const ERROR_MESSAGES = {
  SESSION_EXPIRED: {
    title: 'Tu sesión expiró',
    message: 'Restaura la sesión para volver a consultar o registrar movimientos.',
  },
  SESSION_REQUIRED: {
    title: 'Necesitas una sesión válida',
    message: 'Restaura la sesión para continuar con tus operaciones.',
  },
  FORBIDDEN: {
    title: 'No tienes permiso para esta operación',
    message: 'Verifica que tu sesión tenga los permisos necesarios.',
  },
  READ_ONLY: {
    title: 'Tu sesión es de solo lectura',
    message: 'Puedes consultar movimientos, pero esta sesión no permite registrarlos.',
  },
  UNAVAILABLE: {
    title: 'El servicio no está disponible',
    message: 'No podemos atender la operación en este momento. Inténtalo más tarde.',
  },
  NOT_FOUND: {
    title: 'No encontramos la información',
    message: 'La cuenta o el movimiento solicitado ya no está disponible.',
  },
  TOO_MANY_REQUESTS: {
    title: 'Espera un momento',
    message: 'Se realizaron varias solicitudes. Vuelve a consultar dentro de unos instantes.',
  },
  INVALID_DATA: {
    title: 'Revisa los datos del movimiento',
    message: 'Verifica la cuenta, el importe y la descripción antes de enviar el formulario.',
  },
  NETWORK: {
    title: 'No pudimos conectar con el servicio',
    message:
      'Comprueba tu conexión. Antes de repetir un registro, revisa si aparece en el historial.',
  },
  TIMEOUT: {
    title: 'La operación está tardando demasiado',
    message:
      'No recibimos una respuesta a tiempo. Revisa el historial antes de repetir un registro.',
  },
  INVALID_RESPONSE: {
    title: 'No pudimos interpretar la respuesta',
    message: 'El servicio devolvió datos que no cumplen el formato esperado.',
  },
  DEFAULT: {
    title: 'No pudimos completar la operación',
    message: 'Inténtalo de nuevo más tarde.',
  },
} as const satisfies Record<string, ErrorPresentation>;

// El código funcional solo se reconoce junto con el estado HTTP acordado para el mock.
const BACKEND_MESSAGES: Readonly<
  Record<
    string,
    | {
        readonly status: number;
        readonly content: ErrorPresentation;
      }
    | undefined
  >
> = {
  SESSION_EXPIRED: { status: 401, content: ERROR_MESSAGES.SESSION_EXPIRED },
  AUTH_REQUIRED: { status: 401, content: ERROR_MESSAGES.SESSION_REQUIRED },
  INVALID_SESSION: { status: 401, content: ERROR_MESSAGES.SESSION_REQUIRED },
  OPERATION_FORBIDDEN: { status: 403, content: ERROR_MESSAGES.READ_ONLY },
  DEMO_UNAVAILABLE: { status: 503, content: ERROR_MESSAGES.UNAVAILABLE },
  INVALID_MOVEMENT: { status: 400, content: ERROR_MESSAGES.INVALID_DATA },
};
const SDK_MESSAGES: Readonly<Partial<Record<SdkErrorCode, ErrorPresentation>>> = {
  SDK_NETWORK_FAILURE: ERROR_MESSAGES.NETWORK,
  SDK_REQUEST_TIMEOUT: ERROR_MESSAGES.TIMEOUT,
  SDK_RESPONSE_INVALID: ERROR_MESSAGES.INVALID_RESPONSE,
  SDK_RESPONSE_PARSE_FAILED: ERROR_MESSAGES.INVALID_RESPONSE,
};

function presentHttpFailure(error: HttpError): ErrorPresentation {
  const { code, status } = error.details;
  const definition =
    code !== undefined && Object.hasOwn(BACKEND_MESSAGES, code)
      ? BACKEND_MESSAGES[code]
      : undefined;
  if (definition && definition.status === status) return definition.content;
  switch (status) {
    case 401:
      return ERROR_MESSAGES.SESSION_REQUIRED;
    case 403:
      return ERROR_MESSAGES.FORBIDDEN;
    case 404:
      return ERROR_MESSAGES.NOT_FOUND;
    case 429:
      return ERROR_MESSAGES.TOO_MANY_REQUESTS;
    default:
      return status !== undefined && status >= 500
        ? ERROR_MESSAGES.UNAVAILABLE
        : ERROR_MESSAGES.DEFAULT;
  }
}

/** Traduce códigos conocidos a textos locales; nunca muestra mensajes arbitrarios del servidor. */
export function presentHttpError(error: HttpError): ErrorPresentation {
  if (error.kind === 'http') return presentHttpFailure(error);
  return Object.hasOwn(SDK_MESSAGES, error.sdkCode)
    ? (SDK_MESSAGES[error.sdkCode] ?? ERROR_MESSAGES.DEFAULT)
    : ERROR_MESSAGES.DEFAULT;
}
