import assert from 'node:assert/strict';
import * as a from '@frontend-platform/http-sdk';
import * as b from './remote-b/consumer.mjs';
assert.notEqual(a.HttpError, b.HttpError);
const foreign = new a.HttpError('SDK_HTTP_FAILURE', { status: 503, code: 'DEMO_FAILURE' });
assert.equal(foreign instanceof b.HttpError, false);
assert.equal(b.isHttpError(foreign), true);
const reconstructed = b.parseHttpError(JSON.parse(JSON.stringify(foreign)));
assert.ok(reconstructed instanceof b.HttpError);
assert.equal(reconstructed.details.code, 'DEMO_FAILURE');
const clientA = a.createHttpClient({
  baseURL: 'https://a.test',
  transport: async () => new Promise(() => {}),
});
const clientB = b.createHttpClient({
  baseURL: 'https://b.test',
  transport: async () => ({ status: 200, headers: {}, body: '{}' }),
});
const pending = clientA.get('/').catch((error) => error);
clientA.dispose();
assert.equal((await pending).sdkCode, 'SDK_REQUEST_CANCELLED');
assert.equal((await clientB.get('/')).status, 200);
await assert.rejects(clientA.get('/'), { sdkCode: 'SDK_CLIENT_DISPOSED' });
clientB.dispose();
console.log('Two independent installed SDK copies: error boundary and client isolation OK.');
