import { defer, finalize, from, type Observable } from 'rxjs';
import type { HttpClient, HttpResponse, RequestOptions, LoadingStore } from '../index.js';

/** Entrada opcional: ofrece el mismo cliente con Observables, sin imponer RxJS al núcleo. */
export interface ObservableHttpClient {
  readonly loading: LoadingStore;
  /** Cierra el cliente base completo; desuscribir una operación nunca invoca este método. */
  dispose(): void;
  get<T>(path: string, options?: RequestOptions<T>): Observable<HttpResponse<T>>;
  post<T, B = unknown>(
    path: string,
    body: B,
    options?: RequestOptions<T>,
  ): Observable<HttpResponse<T>>;
  put<T, B = unknown>(
    path: string,
    body: B,
    options?: RequestOptions<T>,
  ): Observable<HttpResponse<T>>;
  delete<T = void>(path: string, options?: RequestOptions<T>): Observable<HttpResponse<T>>;
}

/** Conserva opciones propias o heredadas y asigna la señal de la suscripción. */
function withSignal<T>(
  options: RequestOptions<T> | undefined,
  signal: AbortSignal,
): RequestOptions<T> {
  const result: RequestOptions<T> = { signal };
  const keys = ['headers', 'query', 'timeout', 'responseType'] as const;

  for (const key of keys) {
    const value = options?.[key];

    if (value !== undefined) {
      Object.assign(result, { [key]: value });
    }
  }

  // La copia de opciones no debe cambiar el this de un decoder heredado.
  const decode = options?.decode;
  return decode === undefined ? result : { ...result, decode: decode.bind(options) };
}

/** Adaptador frío: cada suscripción crea su petición y las políticas HTTP siguen en el cliente base. */
export function createObservableHttpClient(client: HttpClient): ObservableHttpClient {
  /** Asocia el ciclo de vida de una suscripción con un AbortController exclusivo de esa operación. */
  function request<T>(
    execute: (signal: AbortSignal) => Promise<HttpResponse<T>>,
    external?: AbortSignal,
  ) {
    return defer(() => {
      // Crear el Observable no ejecuta HTTP; este bloque se ejecuta recién al suscribirse.
      const controller = new AbortController();
      const cancel = () => controller.abort();
      external?.addEventListener('abort', cancel, { once: true });
      // Una señal ya abortada no emitirá otro evento; se transfiere también su estado inicial.
      if (external?.aborted) cancel();
      // El defer interno convierte también un lanzamiento síncrono de execute en error observable.
      return defer(() => from(execute(controller.signal))).pipe(
        finalize(() => {
          // Éxito, error o desuscripción retiran el listener y abortan solo esta operación.
          external?.removeEventListener('abort', cancel);
          controller.abort();
        }),
      );
    });
  }
  return Object.freeze({
    // Se delegan actividad y cierre; el adaptador no mantiene un segundo contador o transporte.
    loading: client.loading,
    dispose: () => client.dispose(),
    // Las opciones se leen al suscribirse y solo se reemplaza la señal de la operación.
    get: <T>(path: string, options?: RequestOptions<T>) =>
      request((signal) => client.get<T>(path, withSignal(options, signal)), options?.signal),
    post: <T, B = unknown>(path: string, body: B, options?: RequestOptions<T>) =>
      request(
        (signal) => client.post<T, B>(path, body, withSignal(options, signal)),
        options?.signal,
      ),
    put: <T, B = unknown>(path: string, body: B, options?: RequestOptions<T>) =>
      request(
        (signal) => client.put<T, B>(path, body, withSignal(options, signal)),
        options?.signal,
      ),
    delete: <T = void>(path: string, options?: RequestOptions<T>) =>
      request((signal) => client.delete<T>(path, withSignal(options, signal)), options?.signal),
  });
}
