import {
  DestroyRef,
  InjectionToken,
  inject,
  makeEnvironmentProviders,
  signal,
} from '@angular/core';
import {
  createHttpClient,
  type HttpClient,
  type HttpClientConfig,
  type LoadingStore,
} from '@neslijhan/http-sdk';
import { apiConfig } from './api-config';
import { createDemoSession } from './demo-session';
import { sessionMiddleware } from './session.middleware';

export const DEMO_SESSION = new InjectionToken<ReturnType<typeof createDemoSession>>(
  'demo session',
);
export const PRODUCTS_HTTP = new InjectionToken<HttpClient>('products promise client');
export const MOVEMENTS_HTTP = new InjectionToken<HttpClient>('movements promise client');

type PromiseApiConfigurations = Readonly<Record<'products' | 'movements', HttpClientConfig>>;

function applicationClient(config: HttpClientConfig): HttpClient {
  const session = inject(DEMO_SESSION);
  const client = createHttpClient({
    ...config,
    // La sesión aporta identidad y observa las respuestas, incluso si una extensión corta la cadena.
    middleware: [
      sessionMiddleware(session.token, session.unauthorized),
      ...(config.middleware ?? []),
    ],
  });
  // Esta fábrica vive en el injector de aplicación, no en el componente consumidor.
  inject(DestroyRef).onDestroy(() => client.dispose());
  return client;
}

export function providePromiseApis(apis: PromiseApiConfigurations = apiConfig) {
  return makeEnvironmentProviders([
    { provide: DEMO_SESSION, useFactory: createDemoSession },
    { provide: PRODUCTS_HTTP, useFactory: () => applicationClient(apis.products) },
    { provide: MOVEMENTS_HTTP, useFactory: () => applicationClient(apis.movements) },
  ]);
}

/** La suscripción de UI tiene su propia limpieza y no es dueña del cliente HTTP. */
export function loadingSignal(store: LoadingStore, owner: DestroyRef) {
  const snapshot = signal(store.getSnapshot());
  if (!owner.destroyed) {
    const unsubscribe = store.subscribe((value) => {
      if (!owner.destroyed) snapshot.set(value);
    });
    owner.onDestroy(unsubscribe);
  }
  return snapshot.asReadonly();
}
