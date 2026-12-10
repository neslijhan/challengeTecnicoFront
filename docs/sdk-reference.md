# SDK reference

[Español](es/sdk-reference.md) · [English](sdk-reference.md)

Detailed contracts for `@neslijhan/http-sdk`. Start with the [Quick Start](../packages/http-sdk/README.md) for adoption, or the [integration guide](integration-guide.md) for framework examples.

## Public entries and HTTP methods

The package exports the promise root and optional `/rxjs`, `/angular` and `/react` entries. Other subpaths are private. Output is ESM JavaScript with TypeScript declarations.

| Method                                         | Body | Result                             |
| ---------------------------------------------- | ---- | ---------------------------------- |
| `get<T>(path, options?)`                       | None | `Promise<HttpResponse<T>>`         |
| `post<TResponse, TBody>(path, body, options?)` | JSON | `Promise<HttpResponse<TResponse>>` |
| `put<TResponse, TBody>(path, body, options?)`  | JSON | `Promise<HttpResponse<TResponse>>` |
| `delete<T = void>(path, options?)`             | None | `Promise<HttpResponse<T>>`         |

RxJS and Angular return cold Observables with the same response shape. Every response has `data`, `status` and normalized `headers`; `data` can be undefined. File uploads, streams and FormData are outside this JSON client contract.

## Request configuration

`baseURL` is an HTTP(S) origin with an optional path prefix. It cannot contain credentials, a query or a fragment, including empty `?` and `#` delimiters. Encoded path characters such as `%3F` and `%23` remain valid. An invalid base throws `SDK_INVALID_BASE_URL` when creating a client.

Endpoints start with `/` and are appended to the configured prefix: `/v1` plus `/accounts` becomes `/v1/accounts`. Absolute URLs, another host, backslashes and fragments are rejected. URL normalization may resolve dot segments only while staying inside the configured prefix; `/../admin` and encoded equivalents cannot escape it. The final URL is checked again after middleware, before transport. These checks do not replace server authorization or server-side path validation.

Headers are case-insensitive. Precedence is request headers, client defaults, then automatic JSON Content-Type. Names are normalized to lowercase; outer spaces and tabs are trimmed from values. Invalid names or control characters produce `SDK_INVALID_HEADERS` before transport. Defaults are copied and frozen, and final middleware headers are validated again.

Query values accept strings, numbers, booleans and arrays. Arrays produce repeated keys; null and undefined are omitted. An explicit query option replaces matching keys already in the endpoint.

POST/PUT serialize their body as JSON. Serialization failures, including a supplied value that serializes to undefined, produce `SDK_BODY_NOT_SERIALIZABLE`. Omitting the body value leaves it absent.

Timeout precedence is request, client, then **10000 ms**. Accepted values are integers from `0` through `2147483647`; `0` disables the timer. Invalid values produce `SDK_INVALID_TIMEOUT` without creating a timer.

## Responses and decoders

| `responseType`   | Behavior                                             |
| ---------------- | ---------------------------------------------------- |
| `json` (default) | Parse JSON; whitespace-only content is empty         |
| `text`           | Preserve text, including whitespace                  |
| `empty`          | Return no data after the transport has read the body |

Status 204 and an empty body return `data: undefined` without running the decoder. An integer HTTP status from 100 to 599 is required, including for custom transports and middleware responses. Invalid statuses produce `SDK_RESPONSE_INVALID`; valid non-2xx statuses produce `SDK_HTTP_FAILURE` before successful-body decoding.

A generic type is an assertion, not runtime validation. A decoder receives `unknown` and returns `T` or `Promise<T>`; a throw or rejection becomes `SDK_RESPONSE_INVALID`. An unreadable successful JSON body produces `SDK_RESPONSE_PARSE_FAILED`. See the [model decoder example](integration-guide.md#validate-your-api-model).

The client captures `responseType` and the decoder function when starting a request, so replacing them later does not change a pending response. Starting with **0.1.1**, captured decoder methods preserve their original object as `this`, including inherited and asynchronous methods. The RxJS adapter reads options for each subscription and preserves that receiver as well. Cancellation is checked before and after decoding; a late result is not returned after the operation has expired.

## Errors

Operations reject with `HttpError`; use `isHttpError` because TypeScript does not type Promise rejections. Static client configuration can throw synchronously. Error fields have distinct roles:

- `sdkCode`: the SDK's specific error code.
- `kind`: a category for broader handling.
- `details.code`: an optional backend code, separate from `sdkCode`.
- `message`: the default technical diagnostic, not a stable translation key.

| Code                         | Meaning                                              |
| ---------------------------- | ---------------------------------------------------- |
| `SDK_INVALID_BASE_URL`       | Invalid client base URL                              |
| `SDK_INVALID_ENDPOINT`       | Invalid endpoint or destination outside the boundary |
| `SDK_INVALID_TIMEOUT`        | Invalid timeout                                      |
| `SDK_INVALID_HEADERS`        | Invalid header name or value                         |
| `SDK_BODY_NOT_SERIALIZABLE`  | Body cannot be serialized as JSON                    |
| `SDK_RESPONSE_INVALID`       | Invalid HTTP status or decoder failure               |
| `SDK_RESPONSE_PARSE_FAILED`  | Unreadable successful JSON response                  |
| `SDK_HTTP_FAILURE`           | Non-2xx HTTP status                                  |
| `SDK_REQUEST_TIMEOUT`        | Time limit reached                                   |
| `SDK_REQUEST_CANCELLED`      | Consumer cancellation                                |
| `SDK_NETWORK_FAILURE`        | Fetch communication, body-read or redirect failure   |
| `SDK_MIDDLEWARE_NEXT_REUSED` | Middleware forwards more than once                   |
| `SDK_MIDDLEWARE_CLOSED`      | Middleware continuation after closure                |
| `SDK_MIDDLEWARE_INCOMPLETE`  | Pipeline returns with transport still pending        |
| `SDK_UNKNOWN_FAILURE`        | Unclassified middleware or custom-transport failure  |
| `SDK_CLIENT_DISPOSED`        | A new request uses a disposed client                 |
| `SDK_CUSTOM_ERROR`           | Error constructed with the deprecated signature      |

Categories are `http`, `network`, `timeout`, `cancelled`, `parse`, `validation` and `unknown`. `SDK_ERROR_CATALOG` is the frozen source of codes, categories and default messages; `SdkErrorCode` is derived from its keys.

`new HttpError(sdkCode, details?)` derives category and message from the catalog. The deprecated `new HttpError(kind, message, details?)` signature remains available and uses `SDK_CUSTOM_ERROR`. Error details are copied and frozen.

Errors preserve only permitted HTTP metadata: status, backend code and correlation ID. They do not carry request headers, response payloads, arbitrary backend messages, stack or original causes across the serialized error boundary. Backend codes have 1–64 characters and correlation IDs 1–128, using ASCII letters, digits and `._:-`. Invalid metadata is discarded during construction/decoding; malformed envelopes are rejected. This identifier policy is an SDK choice, not an HTTP or banking standard.

## Concurrent loading

```ts
const unsubscribe = client.loading.subscribe(({ activeCount, isLoading }) => {
  console.log(activeCount, isLoading);
});

const current = client.loading.getSnapshot();
unsubscribe();
```

Loading counts full operations, including middleware and asynchronous decoding. Each client has its own tracker. All completion paths release their operation count. Snapshots are immutable and retain their reference until state changes.

Subscription delivers the current snapshot immediately. Each call creates an independent registration, even with the same callback; unsubscribe is idempotent. Observer exceptions are isolated from requests and other observers. Applications remain responsible for diagnosing their own callbacks.

Reentrant transitions are queued locally and delivered in order without timers. An observer that starts a second request allows other observers to see `0 → 1 → 2 → 1 → 0`. During notification, `getSnapshot()` may already reflect a newer state than that callback's queued transition. New observers receive current state rather than earlier transitions; unsubscribed registrations stop receiving queued deliveries.

Disposal discards pending transitions, delivers the final empty snapshot to active observers that have not received it and removes registrations. Disposing an already idle tracker preserves its empty snapshot reference.

## Middleware and transport

Middleware uses SDK-owned HTTP contracts, not framework interceptors. Request order follows the array; response order is reversed. Return or await `next(request)` to preserve completion and failure. A middleware may instead return its own response without forwarding.

Each operation closes its own continuation scope. Calling `next` twice while active produces `SDK_MIDDLEWARE_NEXT_REUSED`; using a continuation after closure produces `SDK_MIDDLEWARE_CLOSED`. A returned response with a forwarded transport still pending produces `SDK_MIDDLEWARE_INCOMPLETE` and aborts that transport. An upstream catch cannot hide pending HTTP work.

If middleware starts transport and fails before awaiting it, the SDK aborts pending work and preserves the original normalized error. It also observes abandoned forwarded rejections to prevent unhandled Promise rejections. Aborting does not reverse server effects or stop a custom transport that ignores cancellation.

The request signal belongs to the SDK. Replacing `signal` in a forwarded object does not replace the operation's cancellation scope or abort the replacement controller. Supply external cancellation through `RequestOptions.signal` before entering middleware.

`HttpTransport` receives the resolved URL, method, normalized headers, optional serialized body and signal. It returns status, headers and a consumed text body. It does not decode application models. A custom transport should honor the signal; the client Promise still settles on cancellation even if that transport does not cooperate, but its external effects cannot be forcibly stopped.

Fetch is the default adapter. It uses `credentials: 'omit'` and `redirect: 'error'`; cookie-based policies need an explicitly configured transport. Reading the response body inside this adapter lets the operation timeout cover the body download. No automatic retry, cache or shared response replay is added.

## Lifecycle and microfrontends

The scope that creates a client owns its disposal. Create a client per independently mounted scope and reuse it for that scope's requests. Angular and React providers manage their own clients. A component using an ancestor's client cancels its own operation rather than disposing that shared client.

`dispose()` is terminal and idempotent: it cancels pending requests with `SDK_REQUEST_CANCELLED`, releases observers and leaves loading at zero. New requests fail with `SDK_CLIENT_DISPOSED`; remounting creates a new client. Subscribers to a disposed client receive its empty snapshot immediately and are not retained.

Preparation can run consumer code such as body `toJSON` or option/header getters. Disposal during preparation cancels a request that started before closure and prevents it from entering transport. Calls started after disposal retain `SDK_CLIENT_DISPOSED`. The client checks cancellation again before transport and before/after decoding.

Timeout covers the pipeline, communication, body read and asynchronous decoding. It cannot interrupt synchronous JavaScript. Cancellation or timeout does not undo a server-side write: do not retry POST/PUT automatically without an application/backend idempotency strategy.

Clients and loading stores are instance-local. Independent applications may install different approved versions without requiring a shared constructor or singleton client. If a host chooses Federation shared-singleton settings, it owns the version constraints and host/remote integration tests. [Verified independent-copy scenarios](testing-strategy.md#what-the-tests-establish).

## Errors between package copies

`isHttpError` recognizes compatible SDK Error instances from independent copies; it does not rely only on `instanceof`. A JSON object is not an Error instance. Use an explicit envelope at a JSON boundary:

```ts
import { HttpError, parseHttpError } from '@neslijhan/http-sdk';

const source = new HttpError('SDK_HTTP_FAILURE', { status: 503, code: 'SERVICE_UNAVAILABLE' });
const wire: unknown = JSON.parse(JSON.stringify(source));
const received = parseHttpError(wire) ?? new HttpError('SDK_UNKNOWN_FAILURE');
```

`HttpErrorData` carries `type`, `version`, `sdkCode`, `kind` and permitted `details`. Its protocol version is separate from the npm package version. Parsing checks the known code/category/status combination and allowed fields, reconstructing the local catalog message. The deprecated constructor's arbitrary message does not cross the envelope boundary.

`parseHttpError` returns undefined for unknown versions/codes or invalid contracts; callers provide a fallback. `isHttpErrorData` validates structure rather than sender identity. Applications validate the origin/channel separately.

## Optional integration ownership

RxJS wraps an existing promise client and delegates loading and disposal. Each subscription creates a request-local AbortController; teardown removes external listeners and cancels only that operation. Two subscriptions create two requests unless the application deliberately adds a sharing policy.

Angular registers named clients lazily within an EnvironmentInjector and releases them through DestroyRef. Children inherit the registration unless they provide a complete override. Wrappers may differ while sharing the same underlying client/loading for a registered name.

React creates clients in an effect and renders `fallback` until its scope is ready. Cleanup releases that scope; a new setup, including StrictMode replay, creates new clients. Changing the `apis` object reference replaces the scope and remounts its children. Keep configuration stable and treat it as immutable. Server rendering presents the fallback; the Provider does not prefetch data.

Names are validated at runtime; an unknown API fails explicitly. There is no inferred union of names between a Provider and its consumers. Partially constructed registries are disposed if another client configuration fails. [Framework examples](integration-guide.md).
