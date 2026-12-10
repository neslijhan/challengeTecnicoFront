import type { HeaderMap, HttpMethod } from '../contracts/http.js';
/** Solicitud ya resuelta por el núcleo: URL completa, headers normalizados y cuerpo serializado. */
export interface TransportRequest {
  readonly url: string;
  readonly method: HttpMethod;
  readonly headers: HeaderMap;
  readonly body?: string;
  /** Señal administrada por el SDK; los middleware no sustituyen la cancelación de la operación. */
  readonly signal: AbortSignal;
}
/** Resultado de transporte sin interpretar: el núcleo decide cómo decodificar el texto. */
export interface TransportResponse {
  readonly status: number;
  readonly headers: HeaderMap;
  readonly body: string;
}
/** Debe respetar signal y resolver solo después de leer el cuerpo completo de la respuesta. */
export type HttpTransport = (request: TransportRequest) => Promise<TransportResponse>;
