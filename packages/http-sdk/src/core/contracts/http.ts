import type { HttpTransport } from '../ports/http-transport.js';
import type { HttpMiddleware } from '../pipeline/compose.js';
import type { LoadingStore } from '../loading/loading-store.js';
// Los contratos usan tipos propios y estándares del navegador, sin depender de Angular o React.
export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE';
/** Encabezados de texto que el consumidor no debe modificar mediante este contrato. */
export type HeaderMap = Readonly<Record<string, string>>;
export type QueryValue = string | number | boolean;
/** Opciones de una operación; sus valores tienen prioridad sobre los defaults del cliente. */
export interface RequestOptions<T = unknown> {
  readonly headers?: HeaderMap;
  /** Los arrays generan claves repetidas; null y undefined se omiten. */
  readonly query?: Readonly<Record<string, QueryValue | readonly QueryValue[] | null | undefined>>;
  /** Cancela únicamente esta operación, sin cerrar el cliente ni otras solicitudes. */
  readonly signal?: AbortSignal;
  /** Tiempo máximo en milisegundos; cero desactiva el límite. */
  readonly timeout?: number;
  /** JSON por defecto; text conserva el texto y empty descarta el cuerpo ya leído. */
  readonly responseType?: 'json' | 'text' | 'empty';
  /** Valida y transforma datos desconocidos; el SDK espera tanto valores como promesas. */
  readonly decode?: (value: unknown) => T | Promise<T>;
}
/** La metadata HTTP acompaña a los datos; una respuesta vacía entrega undefined. */
export interface HttpResponse<T> {
  readonly data: T | undefined;
  readonly status: number;
  readonly headers: HeaderMap;
}
/** Configuración de una instancia independiente, reutilizable por varias operaciones. */
export interface HttpClientConfig {
  /** Origen HTTP(S) y prefijo de ruta al que se agregan los endpoints. */
  readonly baseURL: string;
  readonly headers?: HeaderMap;
  /** Milisegundos. Cero desactiva el timeout. */
  readonly timeout?: number;
  /** Permite sustituir Fetch por otro transporte que respete el mismo contrato. */
  readonly transport?: HttpTransport;
  /** Extensiones ejecutadas en el orden declarado antes de llegar al transporte. */
  readonly middleware?: readonly HttpMiddleware[];
}
/** API pública de promesas; centraliza HTTP, errores y actividad concurrente. */
export interface HttpClient {
  readonly loading: LoadingStore;
  /** Cancela pendientes y libera observadores; repetirlo es seguro. Un remontaje crea otro cliente. */
  dispose(): void;
  /** Consulta sin cuerpo. El consumidor puede aportar decode para validar la respuesta. */
  get<T>(path: string, options?: RequestOptions<T>): Promise<HttpResponse<T>>;
  /** Envía un cuerpo JSON; B describe el envío y T la respuesta. */
  post<T, B = unknown>(
    path: string,
    body: B,
    options?: RequestOptions<T>,
  ): Promise<HttpResponse<T>>;
  /** Envía una actualización JSON mediante el mismo flujo central de ejecución. */
  put<T, B = unknown>(path: string, body: B, options?: RequestOptions<T>): Promise<HttpResponse<T>>;
  /** Elimina sin enviar cuerpo; por defecto se espera una respuesta sin datos de negocio. */
  delete<T = void>(path: string, options?: RequestOptions<T>): Promise<HttpResponse<T>>;
}
