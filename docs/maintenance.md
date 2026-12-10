# Releases and maintenance

[Español](es/maintenance.md) · [English](maintenance.md)

The SDK is published as [`@neslijhan/http-sdk`](https://www.npmjs.com/package/@neslijhan/http-sdk). End users install it from npm; they do not need a local tarball or publishing credentials.

## Project versions

- SDK source: **0.1.1**.
- Angular consumers: **0.1.0**, pinned to the version already published on npm.
- 0.1.1 includes the decoder receiver fix and bilingual documentation reorganization. Public method signatures and error-envelope version remain unchanged.
- Check actual registry availability with `npm view @neslijhan/http-sdk versions --json`; source version alone does not establish successful publication.

## Versioning policy

Use a new version for every publication; npm versions cannot be overwritten. Patch releases fix defects without intentionally changing supported contracts. During `0.x`, announce incompatible changes through a new minor version and explain the migration. Review exports, error codes, cancellation/loading behavior and optional peer ranges when assessing compatibility.

The error JSON protocol has its own version. An npm version change does not automatically change that envelope; receivers must keep a fallback for unknown codes or protocol versions.

## Authorize GitHub Actions in npm

1. Sign in to npm with an account that can manage `@neslijhan/http-sdk`.
2. Open the package page, select **Settings**, and find **Trusted Publisher**.
3. Select **GitHub Actions**, enter the values below, enable direct `npm publish`, and save the configuration.
4. After saving, push the intended version tag to trigger validation and publication. Changing `package.json` or pushing to `main` alone does not run the publication job.

| Field                | Value                                       |
| -------------------- | ------------------------------------------- |
| Organization or user | `neslijhan`                                 |
| Repository           | `challengeTecnicoFront`                     |
| Workflow filename    | `ci.yml`                                    |
| Environment          | Empty; this job does not select one         |
| Allowed actions      | Enable direct publishing with `npm publish` |

OIDC gives the authorized job short-lived credentials. No npm password or permanent `NPM_TOKEN` is stored in this workflow. New trusted-publisher configurations must complete their first successful publication within two days; configure it when ready to release. [npm Trusted Publishing documentation](https://docs.npmjs.com/trusted-publishers/).

## Protected main branch

Changes enter `main` through a pull request. Repository protection requires the `verify` check from GitHub Actions, an up-to-date branch and resolved conversations; it applies to administrators too. Force pushes and deletion are disabled. External approvals remain at zero for individual maintenance; pull requests and successful checks are still mandatory.

The workflow validates PRs targeting `main`, validates the integrated result on pushes to `main`, and retains version-tag and manual triggers. New PR runs cancel superseded runs for the same PR. Running publications are not cancelled by this policy. Branch protection is a GitHub repository setting, not a rule enforced by the workflow file itself.

## Publish a version

1. Set the SDK version in `packages/http-sdk/package.json`; update the repository and package changelogs in both languages with the release's actual changes. Keep consumers on an available published version until the new release exists.
2. Run `pnpm install --lockfile-only`, then the checks in the [quality guide](testing-strategy.md#reproduce-the-checks).
3. Commit the reviewed source, documentation and lockfile on a work branch, push that branch and open a PR targeting `main`.
4. Merge after the required checks pass, then update the local `main` from the remote and create/push a tag matching the SDK version. For version 0.1.1, the tag would be `v0.1.1`.

```sh
# Run only when the reviewed SDK version is 0.1.1 and publication is intended.
git switch main
git pull --ff-only origin main
git tag -a v0.1.1 -m "Release SDK 0.1.1"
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

The `files` allowlist includes `dist/`, English and Spanish README/changelog files, plus npm's mandatory package metadata. Repository-only architecture, quality and maintainer guides stay on GitHub. The package retains `UNLICENSED`; this release does not introduce a new license.
