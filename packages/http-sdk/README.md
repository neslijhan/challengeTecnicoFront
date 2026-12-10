# @neslijhan/http-sdk

[Español](https://github.com/neslijhan/challengeTecnicoFront/blob/main/packages/http-sdk/README.es.md) · [English](https://github.com/neslijhan/challengeTecnicoFront/blob/main/packages/http-sdk/README.md)

**Framework-agnostic HTTP SDK for frontend applications.**

TypeScript · ESM · Zero core runtime dependencies

[![CI](https://github.com/neslijhan/challengeTecnicoFront/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/neslijhan/challengeTecnicoFront/actions/workflows/ci.yml)
[npm](https://www.npmjs.com/package/@neslijhan/http-sdk) · [Documentation](https://github.com/neslijhan/challengeTecnicoFront/blob/main/README.en.md#documentation) · [Changelog](https://github.com/neslijhan/challengeTecnicoFront/blob/main/packages/http-sdk/CHANGELOG.md)

## Overview

Use one HTTP client contract across independent applications instead of repeating request configuration, error handling, cancellation and loading counters. The SDK handles the request lifecycle; your application owns its models, UI state and user-facing messages.

## Key features

- **Framework independence:** use promises from Angular, React, Vue or plain JavaScript, or choose the optional RxJS, Angular and React integrations.
- **Request control:** configurable timeouts, cancellation and explicit client disposal.
- **Concurrent loading:** observe active requests for each client instance.
- **Extensibility:** add middleware or supply your own transport.
- **Typed responses:** TypeScript contracts and optional runtime decoders.
- **Isolated clients:** separate configuration and lifecycles for independent applications and microfrontends.

## Installation

```sh
npm install @neslijhan/http-sdk
```

The promise entry has no runtime package dependencies. Each optional integration requires its corresponding peer dependencies, supplied by your application.

## Quick Start

Replace the example URL with your API endpoint:

```ts
import { createHttpClient, isHttpError } from '@neslijhan/http-sdk';

type Account = { id: string; name: string };

const client = createHttpClient({
  baseURL: 'https://api.example.com/v1',
  timeout: 10000,
});

try {
  const response = await client.get<Account[]>('/accounts');
  console.log(response.data);
} catch (error) {
  if (!isHttpError(error)) throw error;
  console.error(error.sdkCode, error.details.status);
}
```

The generic describes the expected response; it does not validate JSON. Use `decode` to validate data at runtime. A `204` or an empty body returns `data: undefined`. [Validation example](https://github.com/neslijhan/challengeTecnicoFront/blob/main/docs/integration-guide.md#validate-your-api-model).

## Architecture

A shared core handles configuration, errors, cancellation and loading. Fetch is the default transport; optional integrations adapt the same client to their framework.

[Architecture diagrams and design trade-offs](https://github.com/neslijhan/challengeTecnicoFront/blob/main/docs/architecture.md).

## Framework integrations

| Entry                         | API                                             | Application dependencies |
| ----------------------------- | ----------------------------------------------- | ------------------------ |
| `@neslijhan/http-sdk`         | `createHttpClient` → promises                   | None                     |
| `@neslijhan/http-sdk/rxjs`    | `createObservableHttpClient` → cold Observables | RxJS                     |
| `@neslijhan/http-sdk/angular` | `provideHttpSdk`, `injectHttpClient`            | Angular and RxJS         |
| `@neslijhan/http-sdk/react`   | `HttpSdkProvider`, `useHttpClient` → promises   | React                    |

[Quick integration examples](https://github.com/neslijhan/challengeTecnicoFront/blob/main/docs/integration-guide.md).

## HTTP methods

| Method | Usage                                                      |
| ------ | ---------------------------------------------------------- |
| GET    | `client.get<Account[]>('/accounts')`                       |
| POST   | `client.post<Account>('/accounts', { name: 'Savings' })`   |
| PUT    | `client.put<Account>('/accounts/a1', { name: 'Updated' })` |
| DELETE | `client.delete('/accounts/a1')`                            |

POST and PUT serialize JSON. All methods return a response with `data`, `status` and normalized `headers`. The table uses illustrative paths and bodies; match them to your API contract.

## Configuration

| Option       | Purpose                                                                              |
| ------------ | ------------------------------------------------------------------------------------ |
| `baseURL`    | HTTP(S) origin and optional path prefix; endpoints start with `/`.                   |
| `headers`    | Client defaults; request headers override matching names.                            |
| `timeout`    | Milliseconds, default `10000`; request settings override it. `0` disables the timer. |
| `middleware` | Ordered request/response extensions.                                                 |
| `transport`  | Replace the default Fetch adapter.                                                   |

Requests also accept `query`, `headers`, `timeout`, `signal`, `responseType` and `decode`. Resolved requests stay within the configured origin and path prefix. [Full contract](https://github.com/neslijhan/challengeTecnicoFront/blob/main/docs/sdk-reference.md).

## Error handling and loading

Use `isHttpError` to recognize failures, `sdkCode` for specific handling and `kind` for a category such as `http`, `network`, `timeout` or `cancelled`. Translate errors into messages in your application; `details.code` is the backend code, separate from `sdkCode`.

Observe concurrent requests with the same client:

```ts
const unsubscribe = client.loading.subscribe(({ activeCount, isLoading }) => {
  console.log({ activeCount, isLoading });
});

// When this observer's owner is destroyed:
unsubscribe();
```

## Middleware, cancellation and lifecycle

Middleware can add authorization or correlation headers; a custom transport can adapt another HTTP implementation. [Extension contracts](https://github.com/neslijhan/challengeTecnicoFront/blob/main/docs/sdk-reference.md#middleware-and-transport).

Pass an `AbortSignal` to cancel one request. Call `client.dispose()` when the scope that created the client is destroyed; this cancels pending requests and releases observers. Angular and React providers manage their own clients. Cancel individual operations when a component uses a client shared by a larger scope.

Clients are isolated by instance. Independent copies can recognize compatible SDK errors without sharing a constructor. [Microfrontend lifecycle and error exchange](https://github.com/neslijhan/challengeTecnicoFront/blob/main/docs/sdk-reference.md#lifecycle-and-microfrontends).

## Compatibility and quality

The package uses ESM. The default transport requires Fetch, URL, AbortController and timers. Verified environments include Node 22, Chromium, Angular 21 and React 19 for web. [Tested versions, peer ranges and reproducible quality evidence](https://github.com/neslijhan/challengeTecnicoFront/blob/main/docs/testing-strategy.md).

The pipeline runs lint, type checks, unit/integration tests, browser tests and an installation test outside the workspace. SDK coverage thresholds are enforced in CI; [reports and commands](https://github.com/neslijhan/challengeTecnicoFront/blob/main/docs/testing-strategy.md#quality-evidence).

## Versioning

Adopt an explicit package version and review the changelog before upgrading. The API is currently `0.x`; integration contracts and optional peer ranges are part of compatibility. [Evolution and compatibility strategy](https://github.com/neslijhan/challengeTecnicoFront/blob/main/docs/evolution.md).

License: `UNLICENSED`.
