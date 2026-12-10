import {
  isValidBackendCode,
  isValidCorrelationId,
  isValidHttpStatus,
} from './error-metadata-validators.js';
import { SDK_ERROR_CATALOG, type HttpErrorKind, type SdkErrorCode } from './error-catalog.js';
import type { HttpErrorDetails } from './http-error.js';

// Identifican el contrato de intercambio; su versión es independiente de la versión npm del SDK.
export const HTTP_ERROR_TYPE = 'frontend-platform.http-error';
export const HTTP_ERROR_VERSION = 1;
// Se derivan las categorías del catálogo para evitar una segunda lista que pueda desactualizarse.
const knownKinds = new Set<string>(
  Object.values(SDK_ERROR_CATALOG).map((definition) => definition.kind),
);
// Cada campo admitido se asocia a su regla; satisfies exige cubrir las claves de HttpErrorDetails.
const metadataValidators = {
  status: isValidHttpStatus,
  code: isValidBackendCode,
  correlationId: isValidCorrelationId,
} satisfies Record<keyof HttpErrorDetails, (value: unknown) => boolean>;

/** Contrato serializable para intercambiar errores sin payloads, credenciales ni stack. */
export interface HttpErrorData {
  readonly type: typeof HTTP_ERROR_TYPE;
  readonly version: typeof HTTP_ERROR_VERSION;
  readonly sdkCode: SdkErrorCode;
  readonly kind: HttpErrorKind;
  readonly details: HttpErrorDetails;
}

/** Descarta null, arrays y valores primitivos antes de inspeccionar sus propiedades. */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Comprueba que código y categoría coincidan con el catálogo conocido por esta copia del SDK. */
function hasCompatibleKind(code: unknown, kind: unknown): boolean {
  if (typeof code !== 'string' || !Object.hasOwn(SDK_ERROR_CATALOG, code)) return false;
  // La firma antigua conserva una categoría conocida, sin derivarla del código SDK_CUSTOM_ERROR.
  if (code === 'SDK_CUSTOM_ERROR') return typeof kind === 'string' && knownKinds.has(kind);
  return kind === SDK_ERROR_CATALOG[code as SdkErrorCode].kind;
}

/** Rechaza campos desconocidos y valida cada campo opcional presente usando el mismo catálogo. */
function hasValidMetadata(value: unknown): value is HttpErrorDetails {
  if (!isRecord(value)) return false;
  const hasUnknownFields = Object.keys(value).some(
    // hasOwn impide aceptar por accidente claves heredadas del prototipo del catálogo.
    (key) => !Object.hasOwn(metadataValidators, key),
  );
  if (hasUnknownFields) return false;
  return Object.entries(metadataValidators).every(([key, validate]) => {
    const field = value[key];
    return field === undefined || validate(field);
  });
}

/** Valida el envelope recibido; reconocer su formato no autentica a quien lo envía. */
export function isHttpErrorData(value: unknown): value is HttpErrorData {
  try {
    if (!isRecord(value)) return false;
    return (
      value['type'] === HTTP_ERROR_TYPE &&
      value['version'] === HTTP_ERROR_VERSION &&
      hasCompatibleKind(value['sdkCode'], value['kind']) &&
      hasValidMetadata(value['details'])
    );
  } catch {
    // Un getter o Proxy que lance se trata como contrato inválido, sin propagar su excepción.
    return false;
  }
}
