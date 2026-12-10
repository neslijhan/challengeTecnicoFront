# Releases and maintenance

The SDK is published as [`@neslijhan/http-sdk`](https://www.npmjs.com/package/@neslijhan/http-sdk). End users install it from npm; they do not need a local tarball or publishing credentials.

## Release state

- SDK source candidate: **0.1.1**, prepared for review and publication.
- Angular consumers: **0.1.0**, pinned to the version already published on npm.
- The candidate includes the decoder receiver fix and documentation reorganization. It does not change the public method signatures or error-envelope version.

## Versioning policy

Use a new version for every publication; npm versions cannot be overwritten. Patch releases fix defects without intentionally changing supported contracts. During `0.x`, announce incompatible changes through a new minor version and explain the migration. Review exports, error codes, cancellation/loading behavior and optional peer ranges when assessing compatibility.

The error JSON protocol has its own version. An npm version change does not automatically change that envelope; receivers must keep a fallback for unknown codes or protocol versions.

## Authorize GitHub Actions in npm

In the package's npm settings, add a GitHub Actions **Trusted Publisher**:

| Field                | Value                                       |
| -------------------- | ------------------------------------------- |
| Organization or user | `neslijhan`                                 |
| Repository           | `challengeTecnicoFront`                     |
| Workflow filename    | `ci.yml`                                    |
| Environment          | Empty; this job does not select one         |
| Allowed actions      | Enable direct publishing with `npm publish` |

OIDC gives the authorized job short-lived credentials. No npm password or permanent `NPM_TOKEN` is stored in this workflow. New trusted-publisher configurations must complete their first successful publication within two days; configure it when ready to release. [npm Trusted Publishing documentation](https://docs.npmjs.com/trusted-publishers/).

## Publish a version

1. Set the SDK version in `packages/http-sdk/package.json`; update both changelogs with the release's actual changes. Keep consumers on an available published version until the new release exists.
2. Run `pnpm install --lockfile-only`, then the checks in the [quality guide](testing-strategy.md#reproduce-the-checks).
3. Commit the reviewed source, documentation and lockfile.
4. Push the commit to `main` and create/push a tag matching the SDK version. For this candidate, the tag would be `v0.1.1`.

```sh
# Run only when the reviewed SDK version is 0.1.1 and publication is intended.
git tag v0.1.1
git push origin main
git push origin v0.1.1
```

| Trigger              | Pipeline behavior                                                              |
| -------------------- | ------------------------------------------------------------------------------ |
| PR or push to `main` | Validate code and upload the tested `.tgz` and reports                         |
| Push of `v*` tag     | Validate first; publish the tested artifact if the tag matches the SDK version |

The publication job downloads the same `http-sdk-<commit-sha>` artifact produced by `verify`. It uses npm 11.21.0 and job-scoped `id-token: write`; it does not rebuild a different package. A successful verification job alone does not prove an npm publication occurred.

For a deliberate manual publication, `pnpm publish:sdk` builds and publishes the SDK using the maintainer's npm session and 2FA. Run the quality checks first. This command publishes; `pnpm pack:sdk` only generates a local package.

## Adopt a published version

After verifying that the new version exists in npm, update each application explicitly:

```sh
pnpm --filter @demo/accounts-angular add @neslijhan/http-sdk@0.1.1 --save-exact
pnpm --filter @demo/movements-angular add @neslijhan/http-sdk@0.1.1 --save-exact
pnpm typecheck
pnpm test
pnpm test:e2e
```

Commit the consumer manifests and lockfile. A regular install with a frozen lockfile reproduces that choice; it does not silently adopt a later SDK release. Keep SDK source version, published package version and consumer adoption distinct when reporting delivery status.

## Package contents

The `files` allowlist includes `dist/`, `README.md` and `CHANGELOG.md`, plus npm's mandatory package metadata. Repository-only architecture, quality and maintainer guides stay on GitHub. The package retains `UNLICENSED`; this release does not introduce a new license.
