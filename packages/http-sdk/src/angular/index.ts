import {
  DestroyRef,
  InjectionToken,
  inject,
  makeEnvironmentProviders,
  type EnvironmentProviders,
} from '@angular/core';
import {
  createHttpClients,
  disposeHttpClients,
  getHttpClient,
  type HttpApiConfigurations,
} from '../integrations/client-registry.js';
import type { HttpClient } from '../core/contracts/http.js';
import { createObservableHttpClient, type ObservableHttpClient } from '../rxjs/index.js';

// Angular identifica el registro por este token; las instancias pertenecen a su EnvironmentInjector.
const HTTP_SDK_CLIENTS = new InjectionToken<Readonly<Record<string, HttpClient>>>(
  'HTTP SDK named clients',
);

/** Registra APIs nombradas sin introducir Angular en el núcleo ni compartir clientes globales. */
export function provideHttpSdk(apis: HttpApiConfigurations): EnvironmentProviders {
  return makeEnvironmentProviders([
    {
      provide: HTTP_SDK_CLIENTS,
      useFactory: () => {
        const clients = createHttpClients(apis);
        // El mismo ámbito que crea los clientes cancela pendientes y libera observadores al cerrarse.
        inject(DestroyRef).onDestroy(() => disposeHttpClients(clients));
        return clients;
      },
    },
  ]);
}

/** Obtiene una API dentro de un contexto de inyección y la adapta a Observables fríos. */
export function injectHttpClient(name: string): ObservableHttpClient {
  const client = getHttpClient(inject(HTTP_SDK_CLIENTS), name);
  // El wrapper no crea otro cliente de red ni duplica loading; delega al cliente del registro.
  return createObservableHttpClient(client);
}

export type { HttpApiConfigurations } from '../integrations/client-registry.js';
