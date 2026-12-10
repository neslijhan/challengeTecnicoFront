import type {
  HttpClient,
  HttpClientConfig,
  HttpMethod,
  RequestOptions,
  HttpResponse,
} from '../contracts/http.js';
import type { HttpTransport } from '../ports/http-transport.js';
import {
  resolveConfig,
  resolveURL,
  mergeHeaders,
  validateTimeout,
  validateRequestURL,
} from '../config/resolve.js';
import { HttpError, normalizeError } from '../errors/http-error.js';
import { createLoadingTracker } from '../loading/loading-store.js';
import { compose } from '../pipeline/compose.js';
import { createCancellation } from './cancellation.js';
import { decodeResponse } from './decode-response.js';

/** Serializa el cuerpo y unifica los fallos de JSON, incluidos resultados undefined. */
function serializeRequestBody(body: unknown): string | undefined {
  if (body === undefined) return undefined;
  let serializedBody: string | undefined;
  try {
    serializedBody = JSON.stringify(body);
  } catch {
    throw new HttpError('SDK_BODY_NOT_SERIALIZABLE');
  }
  if (serializedBody === undefined) throw new HttpError('SDK_BODY_NOT_SERIALIZABLE');
  return serializedBody;
}

/** Coordina las políticas del SDK y delega la comunicación al puerto de transporte. */
export function buildHttpClient(config: HttpClientConfig, transport: HttpTransport): HttpClient {
  const defaults = resolveConfig(config);
  const tracker = createLoadingTracker();
  // El registro pertenece a esta instancia: disponer un cliente no cancela solicitudes de otro.
  const inFlight = new Set<ReturnType<typeof createCancellation>>();
  let disposed = false;

  /** Prepara y valida la solicitud antes de crear recursos o activar loading. */
  function prepareRequest(path: string, body: unknown, options: RequestOptions) {
    const url = resolveURL(defaults.baseURL, path, options.query);
    const timeout = validateTimeout(options.timeout ?? defaults.timeout);
    const serializedBody = serializeRequestBody(body);
    // Prioridad: headers de la operación, defaults del cliente y Content-Type automático.
    const headers = mergeHeaders(
      serializedBody === undefined ? undefined : { 'content-type': 'application/json' },
      defaults.headers,
      options.headers,
    );
    return { url, timeout, serializedBody, headers };
  }

  function assertActive(signal: AbortSignal): void {
    if (signal.aborted) throw signal.reason;
    // La preparación puede ejecutar toJSON/getters que cierren el cliente antes de registrar la operación.
    if (disposed) throw new HttpError('SDK_REQUEST_CANCELLED');
  }

  const execute = compose([...(config.middleware ?? [])], (request) => {
    // Se captura la solicitud y se comprueba su destino efectivo tras ejecutar los middleware.
    const outgoing = { ...request, headers: mergeHeaders(request.headers) };
    const url = validateRequestURL(defaults.baseURL, outgoing.url).href;
    assertActive(outgoing.signal);
    return transport({ ...outgoing, url });
  });

  /** GET, POST, PUT y DELETE comparten este flujo para evitar políticas duplicadas. */
  async function request<T>(
    method: HttpMethod,
    path: string,
    body: unknown,
    options: RequestOptions<T> = {},
  ): Promise<HttpResponse<T>> {
    // La limpieza admite fallos de validación que ocurran antes de crear estos recursos.
    let finishLoading: (() => void) | undefined;
    let cancellation: ReturnType<typeof createCancellation> | undefined;
    try {
      if (disposed) throw new HttpError('SDK_CLIENT_DISPOSED');
      // Una mutación posterior del objeto del consumidor no cambia la interpretación de esta respuesta.
      const { decode, responseType } = options;
      const responseOptions: RequestOptions<T> = {
        // Los métodos del consumidor conservan el objeto original como this.
        ...(decode === undefined ? {} : { decode: decode.bind(options) }),
        ...(responseType === undefined ? {} : { responseType }),
      };
      const { url, timeout, serializedBody, headers } = prepareRequest(path, body, options);
      // Se registra antes de notificar loading para permitir dispose desde un observador.
      cancellation = createCancellation(options.signal, timeout);
      inFlight.add(cancellation);
      finishLoading = tracker.begin();
      const signal = cancellation.signal;
      // El await mantiene la operación dentro del try/finally hasta que termina o se cancela.
      return await cancellation.run(async () => {
        // Se comprueba de nuevo tras ejecutar código del consumidor durante la preparación.
        assertActive(signal);
        const response = await execute({
          method,
          url,
          headers,
          signal,
          ...(serializedBody === undefined ? {} : { body: serializedBody }),
        });
        // Un transporte que ignore la cancelación no debe decodificar una respuesta tardía.
        assertActive(signal);
        const decodedResponse = await decodeResponse(response, responseOptions);
        // Un decoder asíncrono puede terminar después del timeout o del cierre del cliente.
        assertActive(signal);
        return decodedResponse;
      });
    } catch (error) {
      // Las excepciones ajenas al SDK se convierten en un error técnico sin exponer su mensaje.
      throw normalizeError(error);
    } finally {
      // Se liberan timer, listener, registro y loading en éxito, error, timeout o cancelación.
      cancellation?.dispose();
      if (cancellation) inFlight.delete(cancellation);
      finishLoading?.();
    }
  }

  return Object.freeze({
    loading: tracker.store,
    dispose() {
      // El cierre es definitivo e idempotente; un remontaje debe crear una nueva instancia.
      if (disposed) return;
      disposed = true;
      for (const operation of inFlight) operation.cancel();
      inFlight.clear();
      tracker.dispose();
    },
    // Los métodos públicos solo aportan verbo/cuerpo; la ejecución permanece centralizada.
    get: <T>(path: string, options?: RequestOptions<T>) =>
      request<T>('GET', path, undefined, options),
    post: <T, B = unknown>(path: string, body: B, options?: RequestOptions<T>) =>
      request<T>('POST', path, body, options),
    put: <T, B = unknown>(path: string, body: B, options?: RequestOptions<T>) =>
      request<T>('PUT', path, body, options),
    delete: <T = void>(path: string, options?: RequestOptions<T>) =>
      request<T>('DELETE', path, undefined, options),
  });
}
