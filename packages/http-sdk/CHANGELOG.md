# Changelog

[Español](https://github.com/neslijhan/challengeTecnicoFront/blob/main/packages/http-sdk/CHANGELOG.es.md) · [English](https://github.com/neslijhan/challengeTecnicoFront/blob/main/packages/http-sdk/CHANGELOG.md)

## 0.1.2

- Publish the validated tarball using an explicit local `./artifacts/` path, avoiding Git shorthand resolution.
- Include the decoder receiver fix and bilingual package documentation prepared for 0.1.1.
- Preserve the failed v0.1.1 tag; version 0.1.1 was not published to npm.

## 0.1.1 — Unpublished

- Preserve the original `this` of request decoders when capturing options in the promise client and RxJS adapter, including inherited and asynchronous methods.
- Add regression tests for decoder receiver identity, private fields and repeated subscriptions.
- Rework the npm README around installation, Quick Start and integration choices; move the detailed reference to GitHub.
- Add public architecture diagrams, integration examples, verifiable quality evidence and a maintainer guide.
- Include English and Spanish README/changelog files and link bilingual public guides.
- Add npm keywords, documentation homepage and issue-tracker metadata.

Public method signatures and error-envelope version remain unchanged. Registry availability is verified independently from this changelog.

## 0.1.0

First public npm release of `@neslijhan/http-sdk`.

- GET, POST, PUT and DELETE with typed responses, endpoint/header configuration and optional runtime decoders.
- Centralized error catalog, timeout, cancellation, middleware and per-client concurrent loading.
- Fetch transport with an optional transport contract; ESM output and TypeScript declarations.
- Optional RxJS, Angular and React integrations with scoped client disposal.
- HTTP, lifecycle, framework-adapter and external-package tests.
