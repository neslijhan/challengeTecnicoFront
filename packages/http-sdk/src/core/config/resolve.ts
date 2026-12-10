import type { HeaderMap, HttpClientConfig, RequestOptions } from '../contracts/http.js';
import { HttpError } from '../errors/http-error.js';
import { DEFAULT_TIMEOUT_MS, MAX_TIMEOUT_MS } from './http-defaults.js';
import { isValidHeaderName, isValidHeaderValue } from './header-validators.js';

// Solo recorta espacios y tabulaciones exteriores; conserva el contenido interno del header.
const OUTER_HEADER_WHITESPACE = /^[\t ]+|[\t ]+$/g;

/** Evita duplicar la barra al concatenar la base con un endpoint que ya empieza con /. */
function removeTrailingSlash(value: string): string {
  return value.endsWith('/') ? value.slice(0, -1) : value;
}

/** Normaliza nombres y valores; las fuentes posteriores reemplazan a las anteriores. */
export function mergeHeaders(...sources: (HeaderMap | undefined)[]): HeaderMap {
  const entries: [string, string][] = [];
  for (const source of sources) {
    for (const [name, value] of Object.entries(source ?? {})) {
      if (!isValidHeaderName(name) || !isValidHeaderValue(value)) {
        throw new HttpError('SDK_INVALID_HEADERS');
      }
      entries.push([name.toLowerCase(), value.replace(OUTER_HEADER_WHITESPACE, '')]);
    }
  }
  // Al normalizar primero las claves, Authorization y authorization representan el mismo header.
  return Object.freeze(Object.fromEntries(entries));
}
/** Impide que un timeout inválido se convierta en un temporizador inesperadamente corto. */
export function validateTimeout(timeout: number): number {
  if (!Number.isInteger(timeout) || timeout < 0 || timeout > MAX_TIMEOUT_MS) {
    throw new HttpError('SDK_INVALID_TIMEOUT');
  }
  return timeout;
}
/** Acepta una base HTTP(S) con prefijo, sin credenciales, query ni fragmento. */
export function resolveBaseURL(baseURL: string): string {
  try {
    const url = new URL(baseURL);
    if (
      !['http:', 'https:'].includes(url.protocol) ||
      url.username ||
      url.password ||
      // search/hash vacíos no distinguen ausencia de un delimitador sin contenido.
      url.href.includes('?') ||
      url.href.includes('#')
    )
      throw new Error();
    return removeTrailingSlash(url.href);
  } catch {
    // Tanto un fallo de URL como una restricción incumplida producen el mismo error público.
    throw new HttpError('SDK_INVALID_BASE_URL');
  }
}
/** Comprueba el destino efectivo, incluso si un middleware reemplaza la URL de la solicitud. */
export function validateRequestURL(baseURL: string, value: string): URL {
  try {
    const url = new URL(value);
    const base = new URL(baseURL);
    const prefix = removeTrailingSlash(base.pathname);
    if (
      url.origin !== base.origin ||
      url.username ||
      url.password ||
      url.href.includes('#') ||
      (url.pathname !== prefix && !url.pathname.startsWith(prefix + '/'))
    )
      throw new Error();
    return url;
  } catch {
    throw new HttpError('SDK_INVALID_ENDPOINT');
  }
}

/** Construye la URL final sin permitir que el endpoint abandone el origen o prefijo configurados. */
export function resolveURL(baseURL: string, path: string, query: RequestOptions['query']): string {
  // Se rechazan URLs absolutas, rutas de otro host, barras inversas y fragmentos.
  if (
    typeof path !== 'string' ||
    !path.startsWith('/') ||
    path.startsWith('//') ||
    path.includes('\\') ||
    path.includes('#')
  )
    throw new HttpError('SDK_INVALID_ENDPOINT');
  // URL normaliza segmentos como .. y sus variantes codificadas antes de comprobar el prefijo.
  const url = validateRequestURL(baseURL, baseURL + path);
  // Una query explícita reemplaza la clave del endpoint; sus arrays se codifican como repeticiones.
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value === null || value === undefined) continue;
    url.searchParams.delete(key);
    for (const item of Array.isArray(value) ? value : [value])
      url.searchParams.append(key, String(item));
  }
  return url.href;
}
/** Valida y copia los defaults una sola vez al crear el cliente. */
export function resolveConfig(config: HttpClientConfig) {
  return {
    baseURL: resolveBaseURL(config.baseURL),
    headers: mergeHeaders(config.headers),
    timeout: validateTimeout(config.timeout ?? DEFAULT_TIMEOUT_MS),
  };
}
