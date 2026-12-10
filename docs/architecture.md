# Architecture and design trade-offs

[Español](es/architecture.md) · [English](architecture.md)

The SDK standardizes a technical capability: HTTP requests. Account models, business rules, authentication policy and UI state belong to the consuming application.

The promise core is framework-agnostic: Angular, React, Vue and plain JavaScript applications can use it when their runtime supplies the required browser APIs. Vue needs no dedicated SDK adapter to use promises. Optional Angular, React and RxJS entries add their own peer dependencies. This design does not imply a tested compatibility matrix for every framework, SSR runtime or mobile platform.

## Composition and boundaries

```mermaid
flowchart LR
  A[Promise consumer] --> API[Root entry]
  B[Angular consumer] --> NG[Angular entry]
  C[React consumer] --> RE[React entry]
  NG --> REG[Scoped client registry]
  RE --> REG
  NG --> RX[RxJS adapter]
  REG --> FACTORY[Client factory]
  API --> FACTORY
  FACTORY --> CORE[Core policies]
  FACTORY --> FETCH[Fetch adapter]
  CORE --> PORT[HttpTransport contract]
  FETCH -. implements .-> PORT
  RX -. uses client contract .-> CORE
```

The diagram shows composition and code dependencies, not the chronological path of an HTTP request. The core owns the transport contract and does not import Fetch, Angular, React or RxJS. Optional integrations depend on public contracts and the shared factory; framework code is kept out of the root entry.

`HttpTransport` is a TypeScript function type, not an intermediate runtime service. Both core and adapter reference that contract; the dotted arrow means the adapter conforms to it. The factory passes `config.transport ?? fetchTransport` to `buildHttpClient`. During execution, core middleware calls that injected function, which performs HTTP against the configured API. Fetch can call a real service; the mock is only the backend used by this demonstration. The sequence diagram below shows that runtime interaction.

| Area               | Responsibility                                                                | Source                                                                                                                                  |
| ------------------ | ----------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Public API         | Explicit exports and types                                                    | [`src/index.ts`](../packages/http-sdk/src/index.ts)                                                                                     |
| Composition        | Choose Fetch or a custom transport                                            | [`create-http-client.ts`](../packages/http-sdk/src/create-http-client.ts)                                                               |
| Core               | URL/header validation, errors, middleware, cancellation, decoding and loading | [`core/`](../packages/http-sdk/src/core/)                                                                                               |
| Transport          | Translate the SDK contract to Fetch and consume the response body             | [`adapters/fetch/`](../packages/http-sdk/src/adapters/fetch/)                                                                           |
| Framework adapters | Observable conversion and scoped clients                                      | [`rxjs/`](../packages/http-sdk/src/rxjs/), [`angular/`](../packages/http-sdk/src/angular/), [`react/`](../packages/http-sdk/src/react/) |
| Applications       | Endpoints, decoders, session policy and presentation                          | [`apps/`](../apps/)                                                                                                                     |

Only the root, `/rxjs`, `/angular` and `/react` are public package entries. The package export map prevents consumers from importing internal files. ESLint checks selected import restrictions; the external installation test verifies that private subpaths are rejected.

## One request lifecycle

```mermaid
sequenceDiagram
  participant App as Consumer
  participant Client as HTTP client
  participant Loading as Loading tracker
  participant Pipeline as Middleware
  participant Transport as Injected transport
  participant Server as REST API
  App->>Client: get/post/put/delete with options
  Note over Client: Capture decoder and options; validate request
  Client->>Loading: Begin operation
  Client->>Pipeline: Execute with SDK-owned signal
  Pipeline->>Transport: Forward once, validate effective URL and headers
  Transport->>Server: HTTP request
  Server-->>Transport: Status, headers and body
  Transport-->>Pipeline: TransportResponse
  Pipeline-->>Client: Response
  Note over Client: Classify status and decode data
  Client->>Loading: Finish operation in finally
  Client-->>App: HttpResponse or HttpError
```

A request-level scope owns timeout, external cancellation listeners and in-flight registration. `finally` releases those resources on success and failure. Timeout covers middleware, transport, body download and asynchronous decoding; it cannot interrupt synchronous JavaScript. Cancellation does not undo work already applied by the server.

Middleware may also return a response without contacting a transport. Forwarding twice, continuing after the operation closes or returning while a forwarded transport is still pending produces a defined SDK error. The [reference](sdk-reference.md#middleware-and-transport) describes these edge cases.

## Design trade-offs

| Decision                                        | Benefit                                                                              | Cost or responsibility                                                                    |
| ----------------------------------------------- | ------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------- |
| Promise core; optional framework entries        | Applications adopt only the integration they need                                    | Applications install the peers required by that entry                                     |
| SDK-owned HTTP policies with Fetch by default   | Consistent behavior across consumers                                                 | Angular HttpClient interceptors are not invoked; use SDK middleware or a custom transport |
| Client-local loading and cancellation           | Independent clients and microfrontends do not share mutable request state            | The owner must dispose its client; components cancel their own operations                 |
| Explicit runtime decoder                        | Models and validation stay in the consuming application                              | A generic type alone does not validate the API payload                                    |
| Origin and path-prefix boundary                 | Middleware cannot forward a request with credentials to another origin or API prefix | Create a separate configured client for another API                                       |
| No automatic retries                            | Avoid replaying writes after ambiguous failures                                      | The application chooses retry and backend idempotency policies                            |
| ESM output with TypeScript declarations         | Direct imports and an explicit public export map                                     | Consumers need ESM-compatible tooling                                                     |
| Isolated copies with a versioned error envelope | Errors can cross compatible package copies and JSON boundaries                       | Receivers validate the envelope and handle unknown codes or versions                      |

The default Fetch adapter omits cookies and rejects redirects. A cookie-based integration needs a transport configured for that policy. This keeps credentials deliberate rather than inheriting browser settings silently.

## Independent consumers in this repository

- **Accounts:** Angular DI adapter and cold Observables; route-level operations handle replacement, errors and teardown.
- **Movements:** root promise client through local Angular InjectionTokens; local Signals model view state, and an application middleware reads the current simulated session for each request.

Both applications install the public npm package. Their dependency stays pinned until they adopt a new published version. Root workspace tests build and validate the current SDK source separately. The React integration is verified through its own tests and the external consumer fixture; the two delivered applications use Angular.

## Microfrontend ownership

Create a client per owning scope. Disposal is terminal and idempotent; mounting again creates a new client. Framework providers dispose their own scopes. A child component using a shared client cancels its request rather than disposing the shared client.

Independent-copy tests verify error recognition, cancellation, disposal and remounting. They use a minimal ESM host; platform-specific Federation configuration remains an integration decision. [Lifecycle and error protocol](sdk-reference.md#errors-between-package-copies).
