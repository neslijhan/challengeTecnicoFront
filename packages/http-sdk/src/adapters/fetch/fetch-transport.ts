import type { HttpTransport } from '../../core/ports/http-transport.js';
import { HttpError } from '../../core/errors/http-error.js';
/** Traduce el puerto del SDK a Fetch; no valida modelos de negocio ni interpreta JSON. */
export const fetchTransport: HttpTransport = async (request) => {
  try {
    const response = await globalThis.fetch(request.url, {
      method: request.method,
      headers: request.headers,
      ...(request.body === undefined ? {} : { body: request.body }),
      signal: request.signal,
      // Las cookies y redirecciones requieren una integración deliberada con otro transporte.
      credentials: 'omit',
      redirect: 'error',
    });
    // Se devuelve un objeto propio para no acoplar el núcleo a la clase Headers de Fetch.
    const headers: Record<string, string> = {};
    response.headers.forEach((value, key) => {
      headers[key] = value;
    });
    // Leer aquí el cuerpo hace que el timeout cubra también su descarga, no solo los headers.
    return { status: response.status, headers, body: await response.text() };
  } catch {
    // La cancelación conserva su motivo; los demás fallos de Fetch se clasifican como red.
    if (request.signal.aborted) throw request.signal.reason;
    throw new HttpError('SDK_NETWORK_FAILURE');
  }
};
