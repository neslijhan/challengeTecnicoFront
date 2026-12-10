# Integration examples

[Español](es/integration-guide.md) · [English](integration-guide.md)

Install the package with `npm install @neslijhan/http-sdk`. Use the root entry for promises, or add the peers needed by an optional integration. All URLs below are examples to replace with your API endpoints.

## Validate your API model

Define the model and decoder in your application, for example in `account.ts`:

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

The SDK normalizes a decoder failure to `SDK_RESPONSE_INVALID`. Empty responses have `data: undefined`; handle that case when your endpoint requires a body. Starting with **0.1.2**, methods used as decoders keep their original `this`, including inherited methods and asynchronous decoders.

## Promises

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

For a long-lived application, reuse its scoped client and dispose it when that scope is destroyed. The one-shot example above owns and closes its client.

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

// Invoke when the scope that created this client is destroyed.
export function closeAccountScope() {
  subscription.unsubscribe();
  client.dispose();
}
```

Each subscription starts a new request. Unsubscribing cancels only that operation; it does not close the client. The adapter does not add caching or replay.

## Angular

An existing Angular application needs Angular and RxJS, plus the SDK. Register named APIs in the application's bootstrap providers:

```ts
import { provideHttpSdk } from '@neslijhan/http-sdk/angular';

// Add this value to bootstrapApplication(AppComponent, { providers: [...] }).
export const accountsProvider = provideHttpSdk({
  products: { baseURL: 'https://api.example.com/v1' },
});
```

Use the registered name within an injection context:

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

The service returns a cold Observable. Subscribe from your UI and release subscriptions when their owner is destroyed. The EnvironmentInjector owns the clients and disposes them through DestroyRef. An unknown API name fails explicitly.

The transport is Fetch; Angular HttpClient interceptors do not run through this adapter. Use SDK middleware for headers and request policies. See the [Accounts application](../apps/accounts-angular/src/main.ts) for an executable integration.

## React

An existing React application needs React and the SDK. Keep the API configuration stable outside the render, or memoize it when it depends on props:

```tsx
import { useEffect, useState } from 'react';
import { HttpSdkProvider, useHttpClient } from '@neslijhan/http-sdk/react';
import { isHttpError } from '@neslijhan/http-sdk';
import { decodeAccount } from './account.js';

const apis = { products: { baseURL: 'https://api.example.com/v1' } };

function AccountName() {
  const client = useHttpClient('products');
  const [name, setName] = useState('Loading account…');

  useEffect(() => {
    const controller = new AbortController();
    void client
      .get('/accounts/a1', { signal: controller.signal, decode: decodeAccount })
      .then(({ data }) => {
        if (!controller.signal.aborted) setName(data?.name ?? 'No account returned');
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setName(isHttpError(error) ? error.sdkCode : 'Unexpected error');
        }
      });
    return () => controller.abort();
  }, [client]);

  return <p>{name}</p>;
}

export function App() {
  return (
    <HttpSdkProvider apis={apis} fallback={<p>Preparing API clients…</p>}>
      <AccountName />
    </HttpSdkProvider>
  );
}
```

The Provider creates clients in an effect and releases them on cleanup. It presents its fallback while a scope is being prepared, including after a configuration change. Replacing the `apis` reference replaces the entire scope and remounts its consumers. This also supports StrictMode's setup/cleanup cycle. Components cancel individual requests; they do not dispose clients owned by the Provider.

## Middleware and custom transports

Add a header while preserving the request and SDK-owned signal:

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

Read session credentials from your application's current session in middleware, rather than storing a token in a shared SDK module. A custom `HttpTransport` can replace Fetch while retaining the client contract. [Middleware and transport reference](sdk-reference.md#middleware-and-transport).

## Runnable examples

- [Accounts: Angular and Observables](../apps/accounts-angular/src/main.ts).
- [Movements: Angular and promises](../apps/movements-angular/src/promise-http.providers.ts).
- [RxJS package consumer](../tests/package/observable-consumer.ts.fixture).
- [Angular/React package consumer](../tests/package/framework-consumer.ts.fixture).

[Architecture and trade-offs](architecture.md) · [Compatibility and quality](testing-strategy.md) · [Full API reference](sdk-reference.md).
