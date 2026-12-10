# Changelog

[Español](CHANGELOG.md) · [English](CHANGELOG.en.md)

## Unreleased

- Both Angular consumers adopt published `@neslijhan/http-sdk@0.1.2` with exact dependencies and an updated lockfile.

## 0.1.2

- Publish the validated tarball using an explicit local `./artifacts/` path, avoiding Git shorthand resolution.
- Include the decoder receiver fix and bilingual package documentation prepared for 0.1.1.
- Preserve the failed v0.1.1 tag; version 0.1.1 was not published to npm.

## 0.1.1 — Unpublished

- Remove GitHub Pages and the optional architecture-boundary and isolated E2E scripts.
- Organize external installation verification into named steps with reusable commands.
- Preserve the original decoder receiver in promises and RxJS, with regression tests.
- Focus the npm README on adoption, installation and Quick Start; keep advanced guides on GitHub.
- Document architecture diagrams, integrations, revision-specific quality evidence and trade-offs.
- Add package keywords, documentation homepage and issue tracker.
- Provide English and Spanish README/changelog files and five public guides with language navigation.
- Require PRs and `verify` before merging to `main`; retain post-merge validation and tag publication.
- Keep Angular consumers pinned to `@neslijhan/http-sdk@0.1.0` until they adopt the new publication.

## 0.1.0

- First public release of `@neslijhan/http-sdk`, with promises and optional RxJS, Angular and React integrations.
- Two independent Angular consumers with queries, details and registration over simulated services.
- CI with coverage, Playwright, external installation, artifacts and OIDC tag publication.
