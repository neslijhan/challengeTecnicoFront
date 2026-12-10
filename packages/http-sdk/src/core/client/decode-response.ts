import type { HeaderMap, HttpResponse, RequestOptions } from '../contracts/http.js';
import type { TransportResponse } from '../ports/http-transport.js';
import { mergeHeaders } from '../config/resolve.js';
import { HttpError } from '../errors/http-error.js';
import {
  isValidBackendCode,
  isValidCorrelationId,
  isValidHttpStatus,
} from '../errors/error-metadata-validators.js';
/** Conserva solo metadata permitida; nunca incorpora el mensaje ni el payload del backend. */
function createHttpFailure(response: TransportResponse, headers: HeaderMap): HttpError {
  let code: string | undefined;
  try {
    const payload: unknown = JSON.parse(response.body);
    if (
      typeof payload === 'object' &&
      payload !== null &&
      'code' in payload &&
      isValidBackendCode(payload.code)
    )
      code = payload.code;
  } catch {
    /* Un cuerpo de error ilegible no sustituye la clasificación HTTP por un error de parseo. */
  }
  const correlationId = headers['x-correlation-id'];
  return new HttpError('SDK_HTTP_FAILURE', {
    status: response.status,
    ...(code ? { code } : {}),
    ...(isValidCorrelationId(correlationId) ? { correlationId } : {}),
  });
}

/** Clasifica primero el estado HTTP y luego interpreta el cuerpo según las opciones del consumidor. */
export async function decodeResponse<T>(
  response: TransportResponse,
  options: RequestOptions<T>,
): Promise<HttpResponse<T>> {
  // También valida transportes personalizados y respuestas generadas por middleware.
  if (!isValidHttpStatus(response.status)) throw new HttpError('SDK_RESPONSE_INVALID');
  const headers = mergeHeaders(response.headers);
  if (response.status < 200 || response.status >= 300) throw createHttpFailure(response, headers);
  // En texto se conservan los espacios; en JSON, un cuerpo de solo espacios se considera vacío.
  if (
    response.status === 204 ||
    response.body === '' ||
    (options.responseType !== 'text' && response.body.trim() === '') ||
    options.responseType === 'empty'
  )
    return { data: undefined, status: response.status, headers };
  let value: unknown;
  try {
    // El JSON se mantiene como unknown hasta validar su forma o aceptar la aserción del consumidor.
    value = options.responseType === 'text' ? response.body : JSON.parse(response.body);
  } catch {
    throw new HttpError('SDK_RESPONSE_PARSE_FAILED');
  }
  if (options.decode) {
    // El consumidor conoce el modelo de negocio; el SDK solo centraliza el fallo de su contrato.
    try {
      // El await normaliza también rechazos asíncronos y mantiene la validación en la operación.
      const data = await options.decode(value);
      return { data, status: response.status, headers };
    } catch {
      throw new HttpError('SDK_RESPONSE_INVALID');
    }
  }
  // El genérico expresa una aserción del consumidor; solo decode realiza validación en ejecución.
  return { data: value as T, status: response.status, headers };
}
