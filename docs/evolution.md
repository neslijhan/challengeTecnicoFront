# SDK evolution strategy

[Español](es/evolution.md) · [English](evolution.md)

The proposed evolution extends shared HTTP capabilities while preserving a framework-agnostic core and independent application adoption. The improvements below are future proposals, not implemented features of the current version.

## Starting point

The SDK already provides GET, POST, PUT and DELETE, client/request configuration, normalized errors, timeout, cancellation, concurrent loading and synchronous/asynchronous decoders. It supports middleware, replaceable transport and optional Angular, React and RxJS integrations.

These extension points allow new capabilities without introducing banking models or framework dependencies into the core. A need already addressable through consumer middleware or a decoder does not automatically require an SDK change.

## Future capabilities and priority

The proposed order prioritizes diagnostics and integration consistency before automation that might replay operations or share sensitive data. Final priorities would depend on verified consumer-team needs.

| Priority | Capability                    | Problem                                                                                                               | Technical proposal                                                                                                                                                        | Acceptance criterion                                                                                                                                                      |
| -------- | ----------------------------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1        | Optional observability        | Distinguishing network, timeout, contract and backend failures across applications.                                   | Instrumentation contract with an optional OpenTelemetry adapter; operation duration, outcome and correlation.                                                             | Observe success, failure and cancellation without payloads, tokens or URLs containing sensitive data; no telemetry dependency in the root entry.                          |
| 1        | Typed operation context       | Applications need to convey intent to shared policies without using headers as a container for all internal metadata. | Optional metadata such as `operationId` and `criticalOperation`, available to middleware. An idempotency key could be propagated according to an agreed backend contract. | Preserve per-operation context and client isolation; existing calls remain valid.                                                                                         |
| 2        | Configurable resilience       | Transient query failures and inconsistent retry handling.                                                             | Opt-in retries with attempt limits, backoff with jitter, `Retry-After` handling and a total timeout/cancellation budget.                                                  | Test attempt count, cancellation during backoff and absence of retries by default. Replaying writes requires server-agreed idempotency.                                   |
| 2        | Contract validation adapters  | Repeated decoders and divergence from API contracts.                                                                  | Optional schema adapters using `decode`; generate types and validators from agreed contracts where appropriate.                                                           | Keep `unknown` at the trust boundary; test incompatible data, empty responses and asynchronous validation. Generating TypeScript interfaces alone does not validate JSON. |
| 3        | Extended compatibility matrix | Declared peer ranges do not have an executed test for every combination.                                              | CI covering selected framework versions and additional browsers; validate Vue promise usage and other runtimes according to demand.                                       | Publish verified combinations and exercise installation, cancellation and disposal on supported platforms.                                                                |

## Responsibility boundaries

Operation context expresses intent. A critical-operation flag or frontend-supplied role does not grant permissions. Authentication, authorization, additional verification and idempotency require host/backend coordination. The SDK supplies contracts and extension points, not a security authority.

Business-data encryption would require agreements with backend and security teams covering keys, formats, exchange and response handling. Encrypting URLs is not proposed as a standalone SDK protection mechanism.

Response caching would require explicit freshness, session identity, invalidation and sensitive-operation exclusion policies. It would not be introduced as an implicit global behavior.

## Adoption without breaking consumers

1. Preserve existing signatures and introduce opt-in features with defaults that retain current behavior.
2. Keep specialized integrations and dependencies in optional entries. Models and endpoints remain consumer-owned.
3. Validate SDK contracts, regressions and an external consumer installing the actual package.
4. During `0.x`, use patch versions for compatible fixes and a new minor with migration instructions for incompatible changes. After `1.0.0`, use major versions for breaking changes.
5. Version the error envelope independently; receivers keep fallbacks for unknown codes or versions.
6. Start with a pilot consumer and let each application explicitly upgrade its dependency.

The current pipeline checks types, behavior, coverage, installation and tag/version consistency. Semantic compatibility still requires contract review; automated public-declaration comparison would be an additional process improvement.

## Evaluating outcomes

Adoption would measure integration time, upgrade effort per consumer, incidents after upgrades and diagnostic time. Thresholds would follow an actual baseline. Current tests establish contracts and reuse, not quantified operational results in a bank.

[Architecture and decisions](architecture.md) · [SDK reference](sdk-reference.md) · [Testing and compatibility](testing-strategy.md).
