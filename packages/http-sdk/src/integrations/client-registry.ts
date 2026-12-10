import type { HttpClient, HttpClientConfig } from '../core/contracts/http.js';
import { createHttpClient } from '../create-http-client.js';

// Mensajes técnicos propios del registro; no amplían el catálogo público de errores HTTP.
const REGISTRY_ERROR_MESSAGES = {
  EMPTY_CONFIGURATION: 'Configura al menos una API del SDK.',
  EMPTY_API_NAME: 'El nombre de una API no puede estar vacío.',
  API_NOT_CONFIGURED: 'API del SDK no configurada',
} as const;

/** Cada aplicación asigna nombres a sus bases; el SDK no conoce productos ni rutas bancarias. */
export type HttpApiConfigurations = Readonly<Record<string, HttpClientConfig>>;
export type HttpClients = Readonly<Record<string, HttpClient>>;

/** Construye clientes aislados y libera los ya creados si otra configuración falla. */
export function createHttpClients(apis: HttpApiConfigurations): HttpClients {
  const entries: [string, HttpClient][] = [];
  try {
    // Se obtienen una sola vez las parejas de nombre/configuración para validarlas y recorrerlas.
    const configurations = Object.entries(apis);
    if (configurations.length === 0) throw new Error(REGISTRY_ERROR_MESSAGES.EMPTY_CONFIGURATION);
    for (const [name, config] of configurations) {
      if (!name.trim()) throw new Error(REGISTRY_ERROR_MESSAGES.EMPTY_API_NAME);
      entries.push([name, createHttpClient(config)]);
    }
    // Las parejas se convierten en un registro cuyas entradas quedan protegidas frente a cambios.
    return Object.freeze(Object.fromEntries(entries));
  } catch (error) {
    // Se ignora el nombre de cada pareja y se cierra el cliente antes de propagar el fallo original.
    for (const [, client] of entries) client.dispose();
    throw error;
  }
}

/** La búsqueda exige una clave propia; nombres como constructor no acceden al prototipo. */
export function getHttpClient(clients: HttpClients, name: string): HttpClient {
  if (!Object.hasOwn(clients, name))
    throw new Error(`${REGISTRY_ERROR_MESSAGES.API_NOT_CONFIGURED}: ${name}`);
  return clients[name]!;
}

/** El ámbito de Angular o React es propietario del cierre de todos sus clientes. */
export function disposeHttpClients(clients: HttpClients): void {
  for (const client of Object.values(clients)) client.dispose();
}
