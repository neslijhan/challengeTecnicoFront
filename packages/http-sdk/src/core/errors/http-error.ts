import {
  isValidBackendCode,
  isValidCorrelationId,
  isValidHttpStatus,
} from './error-metadata-validators.js';
import {
  HTTP_ERROR_TYPE,
  HTTP_ERROR_VERSION,
  isHttpErrorData,
  type HttpErrorData,
} from './error-data.js';
import { SDK_ERROR_CATALOG, type SdkErrorCode, type HttpErrorKind } from './error-catalog.js';
export type { HttpErrorKind } from './error-catalog.js';
/** Metadata técnica permitida; no contiene el cuerpo ni mensajes arbitrarios del servicio. */
export interface HttpErrorDetails {
  readonly status?: number;
  /** Código aportado por el backend, independiente de sdkCode. */
  readonly code?: string;
  readonly correlationId?: string;
}
/** Error uniforme de la API pública, con categoría, código estable y serialización controlada. */
export class HttpError extends Error {
  override readonly name = 'HttpError';
  readonly type = HTTP_ERROR_TYPE;
  readonly version = HTTP_ERROR_VERSION;
  readonly kind: HttpErrorKind;
  readonly sdkCode: SdkErrorCode;
  readonly details: HttpErrorDetails;
  /** Firma recomendada: el catálogo determina la categoría y el mensaje. */
  constructor(sdkCode: SdkErrorCode, details?: HttpErrorDetails);
  /** @deprecated Usa un código del catálogo. Se conserva para transportes personalizados existentes. */
  constructor(kind: HttpErrorKind, message: string, details?: HttpErrorDetails);
  constructor(
    codeOrKind: SdkErrorCode | HttpErrorKind,
    messageOrDetails: string | HttpErrorDetails = {},
    legacyDetails: HttpErrorDetails = {},
  ) {
    if (typeof messageOrDetails === 'string') {
      // La firma anterior conserva su mensaje local; toJSON no lo comparte entre aplicaciones.
      super(messageOrDetails);
      this.kind = codeOrKind as HttpErrorKind;
      this.sdkCode = 'SDK_CUSTOM_ERROR';
      this.details = Object.freeze({ ...legacyDetails });
    } else {
      // El código técnico selecciona una definición conocida, sin aceptar mensajes del backend.
      const code = codeOrKind as SdkErrorCode;
      const definition = SDK_ERROR_CATALOG[code];
      super(
        definition.message.replace('{status}', String(messageOrDetails.status ?? 'desconocido')),
      );
      this.kind = definition.kind;
      this.sdkCode = code;
      this.details = Object.freeze({ ...messageOrDetails });
    }
  }
  /** JSON.stringify usa esta proyección y evita serializar mensajes arbitrarios o stacks. */
  toJSON(): HttpErrorData {
    // Solo se copian campos primitivos válidos de la lista permitida, aunque details tenga extras.
    const { status, code, correlationId } = this.details;
    const details: HttpErrorDetails = {
      ...(isValidHttpStatus(status) ? { status } : {}),
      ...(isValidBackendCode(code) ? { code } : {}),
      ...(isValidCorrelationId(correlationId) ? { correlationId } : {}),
    };
    return {
      type: this.type,
      version: this.version,
      sdkCode: this.sdkCode,
      kind: this.kind,
      details,
    };
  }
}
/** Reconoce errores locales y de otras copias compatibles del paquete en distintos microfrontends. */
export function isHttpError(error: unknown): error is HttpError {
  try {
    if (error instanceof HttpError) return true;
    // Un JSON de error no es una instancia: además del envelope se comprueba su API de error.
    return (
      isHttpErrorData(error) &&
      'name' in error &&
      error.name === 'HttpError' &&
      'message' in error &&
      typeof error.message === 'string' &&
      'toJSON' in error &&
      typeof error.toJSON === 'function'
    );
  } catch {
    // La inspección de objetos ajenos nunca debe sustituir el error por una excepción del guard.
    return false;
  }
}
/** Reconstruye un error local desde el envelope v1; undefined indica que hace falta un fallback. */
export function parseHttpError(value: unknown): HttpError | undefined {
  try {
    if (!isHttpErrorData(value)) return undefined;
    // Los mensajes se reconstruyen localmente; el mensaje personalizado antiguo no viaja en JSON.
    if (value.sdkCode === 'SDK_CUSTOM_ERROR')
      return new HttpError(value.kind, SDK_ERROR_CATALOG.SDK_CUSTOM_ERROR.message, value.details);
    return new HttpError(value.sdkCode, value.details);
  } catch {
    return undefined;
  }
}
/** Conserva errores reconocidos y sustituye excepciones desconocidas sin exponer sus mensajes. */
export function normalizeError(error: unknown): HttpError {
  return isHttpError(error) ? error : new HttpError('SDK_UNKNOWN_FAILURE');
}
