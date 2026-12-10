# Ejemplos de integración

[Español](integration-guide.md) · [English](../integration-guide.md)

Instala el paquete con `npm install @neslijhan/http-sdk`. Utiliza la entrada principal para promesas o añade los peers de la integración opcional elegida. Sustituye las URLs de ejemplo por los endpoints de tu API.

## Validar el modelo de la API

Define el modelo y su decoder en la aplicación, por ejemplo en `account.ts`:

```ts
export interface Account {
  id: string;
  name: string;
}

export function decodeAccount(value: unknown): Account {
  if (
    typeof value !== 'object' ||
    value === null ||
    !('id' in value) ||
    typeof value.id !== 'string' ||
    !('name' in value) ||
    typeof value.name !== 'string'
  ) {
    throw new Error('Invalid account');
  }
  return { id: value.id, name: value.name };
}
```

El SDK convierte un fallo del decoder en `SDK_RESPONSE_INVALID`. Una respuesta vacía entrega `data: undefined`; compruébalo si tu endpoint requiere cuerpo. Desde **0.1.2**, los métodos utilizados como decoder conservan el `this` original, incluidos métodos heredados y asíncronos.

## Promesas

```ts
import { createHttpClient, isHttpError } from '@neslijhan/http-sdk';
import { decodeAccount } from './account.js';

const client = createHttpClient({ baseURL: 'https://api.example.com/v1' });

try {
  const response = await client.get('/accounts/a1', { decode: decodeAccount });
  console.log(response.data?.name);
} catch (error) {
  if (!isHttpError(error)) throw error;
  console.error(error.sdkCode, error.details.status);
} finally {
  client.dispose();
}
```

En una aplicación de larga duración, reutiliza el cliente de su ámbito y dispón ese cliente al destruir el ámbito. El ejemplo anterior es una operación aislada que crea y cierra su propio cliente.

## RxJS

```sh
npm install @neslijhan/http-sdk rxjs
```

```ts
import { createHttpClient } from '@neslijhan/http-sdk';
import { createObservableHttpClient } from '@neslijhan/http-sdk/rxjs';
import { decodeAccount } from './account.js';

const client = createObservableHttpClient(
  createHttpClient({ baseURL: 'https://api.example.com/v1' }),
);

const subscription = client.get('/accounts/a1', { decode: decodeAccount }).subscribe({
  next: ({ data }) => console.log(data?.name),
  error: (error: unknown) => console.error(error),
});

// Invocar cuando se destruya el ámbito que creó este cliente.
export function closeAccountScope() {
  subscription.unsubscribe();
  client.dispose();
}
```

Cada suscripción inicia otra petición. Desuscribirse cancela únicamente esa operación y no cierra el cliente. El adaptador no añade caché ni reproducción de respuestas.

## Angular

Una aplicación Angular necesita Angular, RxJS y el SDK. Registra APIs nombradas en los providers del arranque:

```ts
import { provideHttpSdk } from '@neslijhan/http-sdk/angular';

// Añadir a bootstrapApplication(AppComponent, { providers: [...] }).
export const accountsProvider = provideHttpSdk({
  products: { baseURL: 'https://api.example.com/v1' },
});
```

Utiliza el nombre registrado dentro de un contexto de inyección:

```ts
import { Injectable } from '@angular/core';
import { injectHttpClient } from '@neslijhan/http-sdk/angular';
import { decodeAccount } from './account.js';

@Injectable({ providedIn: 'root' })
export class AccountsApi {
  private readonly client = injectHttpClient('products');

  account(id: string) {
    return this.client.get(`/accounts/${encodeURIComponent(id)}`, { decode: decodeAccount });
  }
}
```

El servicio devuelve un Observable frío. La UI debe suscribirse y liberar la suscripción al terminar su ámbito. El EnvironmentInjector posee los clientes y los dispone mediante DestroyRef. Un nombre de API desconocido produce un error explícito.

El transporte es Fetch: los interceptores de HttpClient de Angular no se ejecutan. Utiliza middleware del SDK para headers y políticas de petición. La [aplicación Cuentas](../../apps/accounts-angular/src/main.ts) contiene una integración ejecutable.

## React

Una aplicación React necesita React y el SDK. Conserva la configuración estable fuera del render o memorízala si depende de props:

```tsx
import { useEffect, useState } from 'react';
import { HttpSdkProvider, useHttpClient } from '@neslijhan/http-sdk/react';
import { isHttpError } from '@neslijhan/http-sdk';
import { decodeAccount } from './account.js';

const apis = { products: { baseURL: 'https://api.example.com/v1' } };

function AccountName() {
  const client = useHttpClient('products');
  const [name, setName] = useState('Cargando cuenta…');

  useEffect(() => {
    const controller = new AbortController();
    void client
      .get('/accounts/a1', { signal: controller.signal, decode: decodeAccount })
      .then(({ data }) => {
        if (!controller.signal.aborted) setName(data?.name ?? 'Sin cuenta');
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setName(isHttpError(error) ? error.sdkCode : 'Error inesperado');
        }
      });
    return () => controller.abort();
  }, [client]);

  return <p>{name}</p>;
}

export function App() {
  return (
    <HttpSdkProvider apis={apis} fallback={<p>Preparando clientes…</p>}>
      <AccountName />
    </HttpSdkProvider>
  );
}
```

El Provider crea clientes en un efecto y los libera en cleanup. Presenta el fallback mientras prepara el ámbito, también tras cambiar la configuración. Reemplazar la referencia de `apis` reemplaza todo el ámbito y remonta sus consumidores. Este comportamiento admite el ciclo setup/cleanup de StrictMode. Los componentes cancelan sus peticiones; no disponen clientes del Provider.

## Middleware y transportes personalizados

Añade un header conservando la solicitud y la señal del SDK:

```ts
import { createHttpClient, type HttpMiddleware } from '@neslijhan/http-sdk';

const correlation: HttpMiddleware = (request, next) =>
  next({
    ...request,
    headers: { ...request.headers, 'x-correlation-id': crypto.randomUUID() },
  });

export const client = createHttpClient({
  baseURL: 'https://api.example.com/v1',
  middleware: [correlation],
});
```

Consulta las credenciales vigentes de la sesión desde el middleware de la aplicación, en lugar de guardar un token en un módulo compartido del SDK. Un `HttpTransport` personalizado puede sustituir Fetch conservando el contrato. [Referencia de middleware y transporte](sdk-reference.md#middleware-y-transporte).

## Ejemplos ejecutables

- [Cuentas: Angular y observables](../../apps/accounts-angular/src/main.ts).
- [Movimientos: Angular y promesas](../../apps/movements-angular/src/promise-http.providers.ts).
- [Consumidor RxJS del paquete](../../tests/package/observable-consumer.ts.fixture).
- [Consumidor Angular/React del paquete](../../tests/package/framework-consumer.ts.fixture).

[Arquitectura](architecture.md) · [Compatibilidad y calidad](testing-strategy.md) · [Referencia completa](sdk-reference.md).
