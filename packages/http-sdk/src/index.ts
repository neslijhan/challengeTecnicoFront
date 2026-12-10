// Entrada pública de promesas: expone la fábrica y errores sin cargar el adaptador RxJS opcional.
export { createHttpClient } from './create-http-client.js';
export { HttpError, isHttpError, parseHttpError } from './core/errors/http-error.js';
export type { HttpErrorKind, HttpErrorDetails } from './core/errors/http-error.js';
// Contratos consumibles por las aplicaciones; la implementación del núcleo permanece privada.
export type {
  HttpClient,
  HttpClientConfig,
  HttpMethod,
  HeaderMap,
  QueryValue,
  RequestOptions,
  HttpResponse,
} from './core/contracts/http.js';
// Puntos de extensión para transportes y middleware propios de cada integración.
export type {
  HttpTransport,
  TransportRequest,
  TransportResponse,
} from './core/ports/http-transport.js';
export type { HttpMiddleware } from './core/pipeline/compose.js';
export type { LoadingSnapshot, LoadingStore } from './core/loading/loading-store.js';

// El consumidor decide por códigos estables y puede consultar el catálogo técnico.
export { SDK_ERROR_CATALOG } from './core/errors/error-catalog.js';
export type { SdkErrorCode } from './core/errors/error-catalog.js';

// Contrato explícito para intercambiar errores serializados entre aplicaciones o copias del SDK.
export { isHttpErrorData } from './core/errors/error-data.js';
export type { HttpErrorData } from './core/errors/error-data.js';
// Las integraciones opcionales reciben configuraciones de APIs nombradas sin introducir frameworks.
export type { HttpApiConfigurations } from './integrations/client-registry.js';
