# Compatibility, testing and quality

[Español](es/testing-strategy.md) · [English](testing-strategy.md)

This page separates the versions exercised by the test suite from the compatibility ranges declared in package metadata. [Package metadata](../packages/http-sdk/package.json).

## Verified environments

| Area          | Version exercised                  | Evidence                                                            |
| ------------- | ---------------------------------- | ------------------------------------------------------------------- |
| Runtime       | Node 22.23.2                       | CI and external package installation                                |
| Browser       | Chromium through Playwright 1.65.2 | Both Angular consumers and independent SDK copies                   |
| Angular       | 21.2.27 with RxJS 7.8.2            | EnvironmentInjector tests, application builds and browser scenarios |
| React for web | React/React DOM 19.2.9             | StrictMode tests in jsdom and an external package consumer          |
| TypeScript    | 5.9.3                              | SDK, application and external consumer compilation                  |

Declared optional peers are Angular `>=18 <22`, React `>=18.2 <20` and RxJS `>=7.8.0 <8`. These ranges are not an executed historical version matrix. Other environments remain pending validation.

The package is ESM. The default Fetch adapter requires Fetch, URL, AbortController and timers. Package metadata declares Node `>=22.12.0`; this repository's development and CI configuration pins Node 22.23.2.

## Quality evidence

Verified public baseline: commit [`deeaa02`](https://github.com/neslijhan/challengeTecnicoFront/commit/deeaa0254e5b36449ed6d7326edfbde8d17a25fe), [successful CI run 48648334819](https://github.com/neslijhan/challengeTecnicoFront/actions/runs/48648334819), December 10, 2026. The figures below describe that revision, not an automatically updated promise for future versions.

| Check                        | Result at that revision | Where to verify                                           |
| ---------------------------- | ----------------------- | --------------------------------------------------------- |
| Unit and integration tests   | 263 passed              | `verify` job; JUnit report in `test-reports`              |
| Browser tests                | 10 passed               | Playwright step and HTML report in `test-reports`         |
| External package consumption | Passed                  | `pnpm test:package` step and installable package artifact |
| SDK statement coverage       | 98.93%                  | Coverage output and HTML report                           |
| SDK branch coverage          | 96.00%                  | Coverage output and HTML report                           |
| SDK function coverage        | 98.97%                  | Coverage output and HTML report                           |
| SDK line coverage            | 99.39%                  | Coverage output and HTML report                           |

The run's **Artifacts** section contains `test-reports` and `http-sdk-<commit-sha>`. Reports include coverage HTML, Playwright HTML, failure traces/screenshots when generated, and `artifacts/unit-tests/junit.xml`. Artifact availability follows GitHub Actions retention; commands and test sources remain in the repository for reproduction.

## What the tests establish

| Layer             | Behaviors                                                                                                                     | Source                                                                                           |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| SDK unit tests    | Methods, configuration, decoders, error contracts, concurrent loading, timeout/cancellation and middleware lifecycle          | [`packages/http-sdk/tests/`](../packages/http-sdk/tests/)                                        |
| HTTP integration  | Real HTTP request/response handling, CORS, timeout while downloading a body, redirects and mock authorization                 | [`tests/integration/`](../tests/integration/)                                                    |
| Application tests | Local response validation, state replacement, session restoration, duplicate-submit prevention and focus restoration          | [`apps/`](../apps/)                                                                              |
| Browser E2E       | Accounts list/detail/loading/error; Movements list/detail/registration, permissions, cancellation and recovery                | [`tests/e2e/`](../tests/e2e/)                                                                    |
| Distribution      | Install the `.tgz` outside the workspace; check public types, runtime, private exports, optional peers and independent copies | [`scripts/test-package.mjs`](../scripts/test-package.mjs), [`tests/package/`](../tests/package/) |

Independent-copy tests use an ESM harness, not a specific Federation host. Functional browser tests do not constitute an accessibility audit, performance benchmark or certification for additional runtimes.

## Critical regression scenarios

| Scenario                                             | Expected behavior                                                                        | Regression                                                                    |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Middleware changes the request destination           | Reject an origin or path-prefix escape before transport                                  | [Request boundaries](../packages/http-sdk/tests/request-boundaries.test.ts)   |
| A decoder rejects or outlives cancellation           | Normalize invalid data and suppress late results; loading includes asynchronous decoding | [Asynchronous decoding](../packages/http-sdk/tests/async-decoding.test.ts)    |
| Options inherit headers or decoder methods           | Preserve option values and the original decoder receiver in the Observable adapter       | [RxJS options](../packages/http-sdk/tests/rxjs-options.test.ts)               |
| Loading observers start operations or unsubscribe    | Deliver ordered transitions and preserve independent subscriptions                       | [Loading store](../packages/http-sdk/tests/loading-store.test.ts)             |
| Middleware returns with forwarded HTTP still pending | Abort pending transport and reject with `SDK_MIDDLEWARE_INCOMPLETE`                      | [Middleware lifetime](../packages/http-sdk/tests/middleware-lifetime.test.ts) |
| Independent installed copies exchange errors         | Recognize compatible errors without sharing constructors and isolate client disposal     | [External copies](../tests/package/independent-copies.mjs)                    |

## Reproduce the checks

From the repository root after installing the declared Node and pnpm versions:

```sh
pnpm install --frozen-lockfile
pnpm lint
pnpm typecheck
pnpm test --coverage
pnpm exec playwright install chromium
pnpm test:e2e
pnpm test:package
```

The browser command needs ports 3001, 3443, 4200 and 4201 free. It builds both apps and starts its own mock servers. The HTTPS mock uses a generated local certificate, accepted only in its dedicated test scenario and healthcheck.

## Enforced gates

[V8 coverage configuration](../vitest.config.ts) enforces global SDK minimums of **95% statements, 90% branches, 95% functions and 95% lines**. These are not per-file thresholds, and coverage percentages do not replace behavioral assertions.

[ESLint configuration](../eslint.config.mjs) enforces selected import restrictions and a maximum classic cyclomatic complexity of **15** per SDK function. A regression test checks that 15 is accepted and 16 is rejected.

The [workflow](../.github/workflows/ci.yml) runs lint, type checks, tests with coverage, Playwright with flaky-test failures enabled, and external installation before uploading the SDK package. Only a matching version tag can trigger the subsequent npm publication job.

Applications consume their pinned public npm version. SDK unit and distribution tests validate the current SDK source; application tests validate their installed package. Updating a consumer's SDK version is an explicit adoption step after publication.
