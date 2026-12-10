# Frontend Platform Engineering

[Español](README.md) · [English](README.en.md)

Proposal for the [technical challenge](CASO_TECNICO.md): a reusable TypeScript HTTP library and two independent Angular consumers. The SDK centralizes REST requests, technical errors and concurrent HTTP activity; each application owns its models and business decisions.

| Deliverable                | Implementation                                                                                                                                                       |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Distributable library      | [`@neslijhan/http-sdk`](packages/http-sdk/README.md): GET, POST, PUT and DELETE, base URL and header configuration, typed responses and optional runtime validation. |
| Consumer A: Accounts       | List, details, recent movements, loading, errors and empty states. Uses Angular integration and Observables.                                                         |
| Consumer B: Movements      | List, details and simulated movement creation. Uses the promise client through local Angular providers.                                                              |
| Quality and automation     | Unit/integration tests, Playwright E2E, external package installation and [GitHub Actions](.github/workflows/ci.yml).                                                |
| Installation and evolution | Adoption instructions, architecture decisions and compatibility policy here and in the [SDK documentation](packages/http-sdk/README.md).                             |

All data and demo credentials are fictional. The mock stores records in memory: creating a movement does not transfer money or update balances. Restarting the server removes added records.

## Run locally

Requirements: **Node 22.23.2** ([`.nvmrc`](.nvmrc)) and **pnpm 10.34.9** (`packageManager` in [`package.json`](package.json)). Windows, macOS and Linux use the same installation and startup commands.

Node generates the HTTPS mock certificate using `selfsigned`, installed as a development dependency by `pnpm install`.

### Installation and startup

```sh
git clone https://github.com/neslijhan/challengeTecnicoFront.git
cd challengeTecnicoFront
corepack enable
pnpm install --frozen-lockfile
pnpm dev
```

If Corepack is unavailable, install pnpm 10.34.9 before running pnpm commands.

| Service           | URL                           |
| ----------------- | ----------------------------- |
| Accounts Angular  | http://localhost:4200         |
| Movements Angular | http://localhost:4201         |
| HTTP mock         | http://localhost:3001/health  |
| HTTPS mock        | https://localhost:3443/health |

`pnpm dev` generates or reuses a local certificate and starts all four services. Before using Movements, open **https://localhost:3443/health** and accept the development-certificate exception in your browser. The private key and certificate are stored in `artifacts/dev-tls/`, excluded from Git; no certificate authority is installed system-wide.

Run only one development stack at a time and keep ports **3001, 3443, 4200 and 4201** available. `EADDRINUSE` means another process occupies a port. Stop an earlier run with **Ctrl+C**. `pnpm dev:promises` is an alias of `pnpm dev`.

### Demo walkthrough

1. In Accounts, load the list and select an account to inspect its details and recent movements.
2. Select slow, error or empty scenarios to inspect UI states. Retry restores normal operation.
3. In Movements, inspect the history, open and close a detail and create a fictional movement with a valid session.
4. Simulate an expired session and restore it. A read-only session permits queries but movement creation returns 403.
5. Select an invalid response to exercise `decode`, or a slow response with a short timeout to exercise cancellation.

Browser Network tools display the requests: both applications use the HTTP/HTTPS mocks.

## Architecture and decisions

The SDK uses **ports and adapters (hexagonal architecture)** around a technical core. Applications are organized by feature, each retaining models, API adapters and presentation state. Simulated queries and records do not require a banking DDD model.

The **code dependencies** keep the core independent from a concrete transport:

```mermaid
flowchart LR
  F["createHttpClient · factory"] -->|"imports and builds"| C["buildHttpClient · core"]
  F -->|"selects by default"| T["fetchTransport · adapter"]
  C -->|"uses the contract"| H["HttpTransport · function type"]
  T -. "conforms to the contract" .-> H
```

Solid arrows represent code dependencies; the dotted arrow indicates contract conformance. The factory passes `config.transport ?? fetchTransport` to `buildHttpClient`. The core calls that function without importing Fetch. `HttpTransport` is a TypeScript type, not an intermediate service that sends requests.

The **runtime request flow** is different:

```mermaid
flowchart LR
  A["Angular, React, Vue or JavaScript consumer"] -->|"get / post / put / delete"| C["Core client"]
  C --> P["Middleware and final validation"]
  P -->|"calls the injected function"| T["Injected transport · Fetch by default"]
  T -->|"HTTP or HTTPS"| S["Configured API · mock in this demo"]
```

The transport returns status, headers and body. The core classifies errors, decodes data and finishes activity before settling the operation. Middleware may return a response without transport. Fetch is not limited to mocks: `baseURL` and the endpoint determine the destination.

| Decision                                            | Reason and trade-off                                                                                                                                                                                      |
| --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| TypeScript and promises at the root                 | Framework-agnostic core for Angular, React, Vue or plain JavaScript when the runtime supplies required APIs. Angular, React and RxJS optional entries require their peers; Vue can use promises directly. |
| `createHttpClient` factory and `HttpTransport` port | Composition selects Fetch or another transport. Enables substitution and testing while maintaining an explicit contract.                                                                                  |
| Middleware for integration policies                 | Dynamic headers and response observation keep application sessions outside the SDK. Server authorization remains authoritative.                                                                           |
| Central errors and loading                          | The SDK normalizes failures and counts concurrent operations. Screens choose titles, messages, retries and visual states.                                                                                 |
| Consumer-owned runtime validation                   | `decode` validates each application's model. The SDK runs it and normalizes failures without knowing accounts or movements.                                                                               |
| Explicit client lifetime                            | Each scope owns clients; `dispose()` cancels pending work and releases observers. No global singleton is required, but owners must close their scope.                                                     |
| Independent consumers of one published package      | Demonstrates external installation and independent adoption. Local SDK edits do not silently update applications.                                                                                         |

Applications reuse transport, error normalization and activity management. Decoders and session policies stay local because they describe each application's contract.

### Why this proposal

The challenge concerns repeated HTTP capabilities across teams: application-by-application fixes increase maintenance effort and allow inconsistent failure handling.

| Alternative                                                  | Benefit                                                    | Cost or risk                                               |
| ------------------------------------------------------------ | ---------------------------------------------------------- | ---------------------------------------------------------- |
| Implement HTTP in each application                           | Immediate team autonomy                                    | Duplicated policies and scattered fixes                    |
| Share an Angular-specific library                            | Direct Angular integration and interceptors                | Teams using other technologies need another implementation |
| Share an agnostic core with optional integrations —selected— | Reuse across technologies and independent version adoption | Maintain contracts, compatibility tests and publication    |

Expected benefits are less repeated work and more predictable integration. Actual adoption would measure integration time, changes per consumer and incidents after SDK upgrades. Two consumers and tests provide technical reuse evidence; they do not establish bank-wide financial savings or incident reduction.

### Repository layout

```text
packages/http-sdk/
  src/core/           Contracts, client, configuration, errors, pipeline and loading
  src/adapters/       Fetch transport
  src/angular/        Optional Angular integration
  src/rxjs/           Optional Observable adapter
  src/react/          Optional React integration
  tests/              SDK and integration tests
apps/accounts-angular/  Consumer A
apps/movements-angular/ Consumer B
mocks/server/           Simulated HTTP/HTTPS REST service
tests/integration/      HTTP integration, contracts and quality checks
tests/e2e/              Browser flows and independent-copy scenarios
tests/package/          External package consumer fixtures
scripts/                HTTPS setup, packaging and external installation test
docs/es/                Spanish technical guides
.github/workflows/      Validation and publication
```

The delivery includes two Angular applications. The optional `/react` SDK entry is not a third delivered application. Applications import neither SDK source files nor the other application's code.

## SDK installation and integration

Both applications pin **`@neslijhan/http-sdk: 0.1.2`** from npm. Repository SDK source is **0.1.2**. The root uses **`workspace:*`** for SDK development and tests. Application tests exercise the installed version; SDK tests exercise current source.

Install the SDK in another project:

```sh
npm install @neslijhan/http-sdk@0.1.2
```

A minimal example against the local mock:

```ts
import { createHttpClient, isHttpError } from '@neslijhan/http-sdk';

const client = createHttpClient({
  baseURL: 'http://localhost:3001/api/products/v1',
  timeout: 5000,
  headers: { Accept: 'application/json' },
});

try {
  const response = await client.get<unknown[]>('/accounts', {
    query: { scenario: 'normal' },
    headers: { 'X-Correlation-ID': 'demo-123' },
  });
  console.log(response.status, response.data);
} catch (error) {
  if (isHttpError(error)) console.error(error.sdkCode, error.details.status);
  else throw error;
} finally {
  // In an application, dispose when the owning scope is destroyed.
  client.dispose();
}
```

Responses include `data`, `status` and `headers`. TypeScript generics do not validate JSON at runtime: use **`decode`**, as both consumers do. Empty responses may return `data: undefined`. Synchronous and asynchronous decoders are supported.

Accounts registers bases using `provideHttpSdk` and obtains Observable clients with `injectHttpClient`. Movements registers promise clients through local InjectionTokens and applies its session middleware. Fictional bases are `/api/products/v1` and `/api/movements/v1`; application API adapters select endpoints.

The SDK uses Fetch, so Angular HttpClient interceptors do not intercept these requests. Supply policies through SDK middleware or an explicitly configured transport. [Detailed examples and contracts](docs/integration-guide.md).

## Tests and quality

From the repository root:

```sh
pnpm lint
pnpm typecheck
pnpm test --coverage
pnpm exec playwright install chromium
pnpm test:e2e
pnpm test:package
```

| Command                | Scope                                                                                                                                            |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `pnpm lint`            | ESLint, selected import restrictions and formatting; maximum classic cyclomatic complexity is 15 per SDK function.                               |
| `pnpm typecheck`       | SDK build, TypeScript test checking and both Angular applications.                                                                               |
| `pnpm test --coverage` | Vitest SDK, application and integration tests: errors, validation, middleware, cancellation, concurrency and lifecycle.                          |
| `pnpm test:e2e`        | Application builds and Playwright-managed servers: queries, details, movement creation, error scenarios and independent copies.                  |
| `pnpm test:package`    | Generate and install the `.tgz` outside the monorepo; verify types, runtime, private exports, optional peers and integrations. Does not publish. |

Coverage measures **SDK source only**, although Vitest also runs application tests. Enforced global minimums are **95% statements, 90% branches, 95% functions and 95% lines**. These are thresholds, not results from a particular run.

Stop `pnpm dev` before E2E: Playwright needs the same four ports and does not reuse servers. Certificate exceptions apply only to dedicated local HTTPS scenarios and healthchecks. `coverage/`, `playwright-report/` and `test-results/` are excluded from Git.

## Distributable package and pipeline

```sh
# In this repository:
pnpm pack:sdk

# In another project; adjust the path:
npm install /path/to/repository/artifacts/neslijhan-http-sdk-0.1.2.tgz
```

The package includes ESM JavaScript, `.d.ts` declarations, README and changelog in both languages. Applications, tests and certificates are excluded. The root has no runtime package dependencies; optional entries require their compatible peers.

[`ci.yml`](.github/workflows/ci.yml) runs for PRs targeting `main`, pushes to `main`, `v*` tags and manual dispatch. PRs are checked before merging; pushes to `main` verify the integrated result. Job `verify` runs:

```text
Install dependencies → lint → types → unit/integration tests
→ E2E → package and test external installation → upload .tgz
```

Failures block subsequent normal steps. A browser test that passes only on retry still fails CI. Report upload uses `always()` to preserve available diagnostics; Vitest emits JUnit and coverage on test failures.

GitHub branch protection requires PRs, the GitHub Actions `verify` check, an up-to-date branch and resolved conversations. It includes administrators and blocks force push/deletion. These restrictions belong to repository configuration rather than the workflow YAML.

The workflow is **work branch → push → PR to main → successful verify → merge**. Superseded runs of the same PR are cancelled; running tag publications are not interrupted by that policy.

Artifact **`http-sdk-<sha>`** contains the tested package. **`test-reports`** contains available JUnit, coverage and E2E reports. An artifact is downloadable output, not an application deployment.

### npm publication

Job `publish` depends on `verify` and runs only on a `v*` tag push. It checks the tag against `packages/http-sdk/package.json`, downloads artifact `http-sdk-<sha>` and publishes that same `.tgz` to [npm](https://www.npmjs.com/package/@neslijhan/http-sdk) without rebuilding it.

Authentication uses OIDC with `id-token: write` restricted to the publication job. Repository read and publication permissions are declared separately in the workflow.

Publication does not upgrade consumers: each application adopts an explicit version and commits its manifests and lockfile. The workflow does not deploy demos to GitHub Pages.

## Evolution and compatibility

The **0.x API is experimental**. Compatible fixes use patch versions (`0.1.x`); incompatible changes use a new minor (`0.2.0`) with migration instructions. From stable `1.0.0`, semantic versioning distinguishes compatible fixes, compatible additions and breaking changes through patch, minor and major versions.

Before publication, review public contracts, run SDK and external-package checks and update version, bilingual changelogs and lockfile. Tags match `packages/http-sdk/package.json`. Published versions cannot be overwritten; their actual availability is checked in npm.

Compatibility covers public API/types, HTTP behavior and the independently versioned error envelope. Receivers handle unknown codes/versions. Declared peer ranges are not a complete tested version matrix.

The proposed evolution would introduce opt-in capabilities based on verified team needs:

| Future capability       | Purpose and strategy                                                                              |
| ----------------------- | ------------------------------------------------------------------------------------------------- |
| Observability           | Instrument duration, outcome and correlation through a contract and optional telemetry adapter.   |
| Typed operation context | Supply middleware metadata for shared policies without turning it into client-side authorization. |
| Configurable resilience | Add limited, cancellable retries; writes require backend idempotency agreements.                  |
| Contract validation     | Reuse `decode` through optional schema and API-contract adapters.                                 |
| Extended compatibility  | Test framework versions, browsers and runtimes actually used by consuming teams.                  |

The [SDK evolution strategy](docs/evolution.md) details priority, extension points, acceptance criteria and gradual adoption without breaking consumers. These capabilities are future proposals, not current features.

Current scope excludes real bank authentication, token renewal, automatic retry, cache, business encryption, GraphQL, durable persistence and a Federation application. Coexistence tests verify SDK isolation/contracts, not an entire microfrontend platform.

<a id="documentation"></a>

## Documentation

| Guide                                    | Content                                                   |
| ---------------------------------------- | --------------------------------------------------------- |
| [SDK](packages/http-sdk/README.md)       | Package overview and Quick Start                          |
| [Architecture](docs/architecture.md)     | Diagrams, boundaries and decisions                        |
| [Integration](docs/integration-guide.md) | Configuration, validation and framework examples          |
| [Reference](docs/sdk-reference.md)       | Detailed contracts and behavior                           |
| [Testing](docs/testing-strategy.md)      | Compatibility, commands and revision-specific evidence    |
| [Evolution](docs/evolution.md)           | Future capabilities, priorities and version compatibility |

Each guide links to its Spanish counterpart.

## AI assistance

Codex was used as a supporting tool during the project's design, implementation, automated testing and documentation.

Generated proposals were evaluated against the challenge requirements, considering architecture, maintainability, decoupling and quality. Technical decisions were guided by the project's needs and validated through automated tests.
