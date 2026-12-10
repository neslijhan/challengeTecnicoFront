import type { HttpClient, HttpClientConfig } from './core/contracts/http.js';
import { buildHttpClient } from './core/client/http-client.js';
import { fetchTransport } from './adapters/fetch/fetch-transport.js';
/** Raíz de composición: conecta el núcleo con el transporte elegido, o con Fetch por defecto. */
export function createHttpClient(config: HttpClientConfig): HttpClient {
  return buildHttpClient(config, config.transport ?? fetchTransport);
}
