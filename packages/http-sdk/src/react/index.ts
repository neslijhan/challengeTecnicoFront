import {
  createContext,
  createElement,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import type { HttpClient } from '../core/contracts/http.js';
import {
  createHttpClients,
  disposeHttpClients,
  getHttpClient,
  type HttpApiConfigurations,
  type HttpClients,
} from '../integrations/client-registry.js';

export type { HttpApiConfigurations } from '../integrations/client-registry.js';

// Solo la definición del contexto es global al módulo; sus clientes pertenecen a cada Provider.
const HttpSdkContext = createContext<HttpClients | undefined>(undefined);

export interface HttpSdkProviderProps {
  readonly apis: HttpApiConfigurations;
  readonly children: ReactNode;
  /** Se muestra mientras se crea un nuevo ámbito; por defecto no se renderiza contenido. */
  readonly fallback?: ReactNode;
}

/** Proporciona clientes de promesas por nombre, sin crear recursos durante el render. */
export function HttpSdkProvider({
  apis,
  children,
  fallback = null,
}: HttpSdkProviderProps): ReactNode {
  const [scope, setScope] = useState<{ apis: HttpApiConfigurations; clients: HttpClients }>();
  useEffect(() => {
    // Cada setup crea su ámbito: el replay de StrictMode recibe clientes nuevos tras la limpieza.
    const clients = createHttpClients(apis);
    setScope({ apis, clients });
    return () => disposeHttpClients(clients);
  }, [apis]);

  // Al cambiar apis se retiran los consumidores antes de liberar y reemplazar el ámbito anterior.
  if (!scope || scope.apis !== apis) return fallback;
  return createElement(HttpSdkContext.Provider, { value: scope.clients }, children);
}

/** Selecciona una API del Provider más cercano; un nombre desconocido falla explícitamente. */
export function useHttpClient(name: string): HttpClient {
  const clients = useContext(HttpSdkContext);
  if (!clients) throw new Error('useHttpClient requiere un HttpSdkProvider.');
  return getHttpClient(clients, name);
}
