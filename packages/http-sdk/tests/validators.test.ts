import { describe, expect, it, vi } from 'vitest';
import { createHttpClient, HttpError, isHttpErrorData, type HttpTransport } from '../src/index.js';
import { isValidHeaderName, isValidHeaderValue } from '../src/core/config/header-validators.js';
import {
  isValidBackendCode,
  isValidCorrelationId,
  isValidHttpStatus,
} from '../src/core/errors/error-metadata-validators.js';

describe('HTTP header validators', () => {
  it('accepts token characters and rejects spaces, delimiters and trailing line breaks', () => {
    for (const value of [
      'accept',
      'Content-Type',
      'device-id',
      'X-Correlation-ID',
      "!#$%&'*+-.^_`|~0123456789AZaz",
    ])
      expect(isValidHeaderName(value)).toBe(true);
    for (const value of [
      '',
      'Content Type',
      ':authority',
      'x-demo\n',
      'x-demo\r',
      'x-demo\r\n',
      'x-demo\u2028',
      null,
      undefined,
      42,
    ])
      expect(isValidHeaderName(value)).toBe(false);
  });
  it('accepts supported field values while rejecting control and non-byte characters', () => {
    for (const value of [
      '',
      'application/json, text/plain, */*',
      'Bearer demo.token.signature',
      'https://example.test/path?type=A,B',
      '\tvalue\t',
      'caf\u00e9',
    ])
      expect(isValidHeaderValue(value)).toBe(true);
    for (const value of [
      'value\n',
      'value\r\nInjected: header',
      '\0',
      '\u007f',
      '\u{1f512}',
      null,
      undefined,
      42,
    ])
      expect(isValidHeaderValue(value)).toBe(false);
  });
});

describe('shared error metadata policy', () => {
  it('enforces the backend code alphabet and exact length boundaries', () => {
    for (const value of ['A', 'DEMO_FAILURE-1', 'service.error:01', 'lowercase', 'A'.repeat(64)])
      expect(isValidBackendCode(value)).toBe(true);
    for (const value of [
      '',
      'A'.repeat(65),
      'HAS SPACE',
      'code/value',
      'code\u007f',
      'VALID\n',
      'VALID\r\n',
      'VALID\u2028',
      null,
      42,
    ])
      expect(isValidBackendCode(value)).toBe(false);
  });
  it('enforces the correlation identifier alphabet and exact length boundaries', () => {
    for (const value of ['a', 'request-ID_123', 'trace.span:01', 'a'.repeat(128)])
      expect(isValidCorrelationId(value)).toBe(true);
    for (const value of [
      '',
      'a'.repeat(129),
      'HAS SPACE',
      'request/value',
      'request\0',
      'request\n',
      'request\r\n',
      'request\u2028',
      null,
      42,
    ])
      expect(isValidCorrelationId(value)).toBe(false);
  });
  it('accepts only integer HTTP status numbers in the supported range', () => {
    for (const value of [100, 200, 503, 599]) expect(isValidHttpStatus(value)).toBe(true);
    for (const value of [99, 600, 200.5, NaN, Infinity, '200', null, undefined])
      expect(isValidHttpStatus(value)).toBe(false);
  });
});

describe('validators used by the HTTP and error boundaries', () => {
  it('preserves supported identifier formats across decoding, serialization and envelope validation', async () => {
    const details = { status: 503, code: 'service.unavailable:01', correlationId: 'trace.span:01' };
    const client = createHttpClient({
      baseURL: 'https://example.test',
      transport: async () => ({
        status: details.status,
        headers: { 'x-correlation-id': details.correlationId },
        body: JSON.stringify({ code: details.code }),
      }),
    });
    const failure: unknown = await client.get('/').catch((error) => error);
    expect(failure).toBeInstanceOf(HttpError);
    if (!(failure instanceof HttpError)) throw new Error('Expected an SDK error');
    expect(failure.details).toEqual(details);
    expect(failure.toJSON().details).toEqual(details);
    expect(isHttpErrorData(failure.toJSON())).toBe(true);
    client.dispose();
  });

  it('validates every optional metadata field and rejects unknown keys including prototype names', () => {
    const envelope = new HttpError('SDK_HTTP_FAILURE').toJSON();
    for (const details of [
      {},
      { status: 503 },
      { code: 'service.error' },
      { correlationId: 'trace:01' },
    ])
      expect(isHttpErrorData({ ...envelope, details })).toBe(true);
    for (const details of [
      { status: '503' },
      { code: 42 },
      { correlationId: null },
      { status: 503, token: 'private' },
      { constructor: 'unexpected' },
      { toString: 'unexpected' },
      JSON.parse('{"__proto__":"unexpected"}'),
    ])
      expect(isHttpErrorData({ ...envelope, details })).toBe(false);
  });

  it('rejects a trailing newline in a header name before invoking transport', async () => {
    const transport = vi.fn<HttpTransport>();
    const client = createHttpClient({ baseURL: 'https://example.test', transport });
    await expect(client.get('/', { headers: { 'x-demo\n': 'value' } })).rejects.toMatchObject({
      sdkCode: 'SDK_INVALID_HEADERS',
    });
    expect(transport).not.toHaveBeenCalled();
    expect(client.loading.getSnapshot().activeCount).toBe(0);
    client.dispose();
  });
  it('applies the same metadata rules to response decoding, serialization and received envelopes', async () => {
    const client = createHttpClient({
      baseURL: 'https://example.test',
      transport: async () => ({
        status: 503,
        headers: {},
        body: JSON.stringify({ code: 'DEMO_FAILURE\n' }),
      }),
    });
    const failure: unknown = await client.get('/').catch((error) => error);
    expect(failure).toMatchObject({ sdkCode: 'SDK_HTTP_FAILURE', details: { status: 503 } });
    if (!(failure instanceof HttpError)) throw new Error('Expected an SDK error');
    expect(failure.details.code).toBeUndefined();
    const source = new HttpError('SDK_HTTP_FAILURE', {
      status: 503,
      code: 'DEMO_FAILURE\n',
      correlationId: 'request\n',
    });
    expect(source.toJSON().details).toEqual({ status: 503 });
    expect(isHttpErrorData({ ...source.toJSON(), details: { code: 'DEMO_FAILURE\n' } })).toBe(
      false,
    );
    expect(isHttpErrorData({ ...source.toJSON(), details: { correlationId: 'request\n' } })).toBe(
      false,
    );
    expect(isHttpErrorData({ ...source.toJSON(), details: { status: '503' } })).toBe(false);
    client.dispose();
  });
});
