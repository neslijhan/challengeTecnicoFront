import type {
  HttpClient,
  HttpClientConfig,
  HttpMethod,
  RequestOptions,
  HttpResponse,
} from '../contracts/http.js';
import type { HttpTransport } from '../ports/http-transport.js';
import { resolveConfig, resolveURL, mergeHeaders, validateTimeout } from '../config/resolve.js';
import { HttpError, normalizeError } from '../errors/http-error.js';
import { createLoadingTracker } from '../loading/loading-store.js';
import { compose } from '../pipeline/compose.js';
import { createCancellation } from './cancellation.js';
import { decodeResponse } from './decode-response.js';
/** Coordina las políticas del SDK y delega la comunicación al puerto de transporte. */
export function buildHttpClient(config: HttpClientConfig, transport: HttpTransport): HttpClient {
  const defaults = resolveConfig(config);
  const tracker = createLoadingTracker();
  // El registro pertenece a esta instancia: disponer un cliente no cancela solicitudes de otro.
  const inFlight = new Set<ReturnType<typeof createCancellation>>();
  let disposed = false;
  function assertActive(signal: AbortSignal): void {
    if (signal.aborted) throw signal.reason;
    // La preparación puede ejecutar toJSON/getters que cierren el cliente antes de registrar la operación.
    if (disposed) throw new HttpError('SDK_REQUEST_CANCELLED');
  }
  const execute = compose([...(config.middleware ?? [])], (request) => {
    // Un middleware puede reanudarse tarde o agregar headers; se verifica justo antes de enviar.
    const outgoing = { ...request, headers: mergeHeaders(request.headers) };
    assertActive(outgoing.signal);
    return transport(outgoing);
  });
  /** GET, POST, PUT y DELETE comparten este flujo para evitar políticas duplicadas. */
  async function request<T>(
    method: HttpMethod,
    path: string,
    body: unknown,
    options: RequestOptions<T> = {},
  ): Promise<HttpResponse<T>> {
    // La limpieza admite fallos de validación que ocurran antes de crear estos recursos.
    let release: (() => void) | undefined;
    let cancellation: ReturnType<typeof createCancellation> | undefined;
    try {
      if (disposed) throw new HttpError('SDK_CLIENT_DISPOSED');
      // Se valida la configuración de la operación antes de activar loading o contactar la red.
      const url = resolveURL(defaults.baseURL, path, options.query);
      const timeout = validateTimeout(options.timeout ?? defaults.timeout);
      let serialized: string | undefined;
      if (body !== undefined) {
        // JSON.stringify puede lanzar (ciclos, BigInt) o devolver undefined sin lanzar.
        try {
          serialized = JSON.stringify(body);
        } catch {
          throw new HttpError('SDK_BODY_NOT_SERIALIZABLE');
        }
        if (serialized === undefined) throw new HttpError('SDK_BODY_NOT_SERIALIZABLE');
      }
      // Prioridad: headers de la operación, defaults del cliente y Content-Type automático.
      const headers = mergeHeaders(
        serialized === undefined ? undefined : { 'content-type': 'application/json' },
        defaults.headers,
        options.headers,
      );
      // Se registra antes de notificar loading para permitir dispose desde un observador.
      cancellation = createCancellation(options.signal, timeout);
      inFlight.add(cancellation);
      release = tracker.begin();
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
          ...(serialized === undefined ? {} : { body: serialized }),
        });
        // Un transporte que ignore la cancelación no debe decodificar una respuesta tardía.
        assertActive(signal);
        return decodeResponse(response, options);
      });
    } catch (error) {
      // Las excepciones ajenas al SDK se convierten en un error técnico sin exponer su mensaje.
      throw normalizeError(error);
    } finally {
      // Se liberan timer, listener, registro y loading en éxito, error, timeout o cancelación.
      cancellation?.dispose();
      if (cancellation) inFlight.delete(cancellation);
      release?.();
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
