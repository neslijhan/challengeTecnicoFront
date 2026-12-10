# Changelog

## 0.1.1 — Release candidate

- Preserve the original `this` of request decoders when capturing options in the promise client and RxJS adapter, including inherited and asynchronous methods.
- Add regression tests for decoder receiver identity, private fields and repeated subscriptions.
- Rework the npm README around installation, Quick Start and integration choices; move the detailed reference to GitHub.
- Add public architecture diagrams, integration examples, verifiable quality evidence and a maintainer guide.
- Add npm keywords, documentation homepage and issue-tracker metadata.

Public method signatures and error-envelope version remain unchanged. This candidate is prepared locally; publication is a separate release step.

## 0.1.0

First public npm release of `@neslijhan/http-sdk`.

- GET, POST, PUT and DELETE with typed responses, endpoint/header configuration and optional runtime decoders.
- Centralized error catalog, timeout, cancellation, middleware and per-client concurrent loading.
- Fetch transport with an optional transport contract; ESM output and TypeScript declarations.
- Optional RxJS, Angular and React integrations with scoped client disposal.
- HTTP, lifecycle, framework-adapter and external-package tests.
