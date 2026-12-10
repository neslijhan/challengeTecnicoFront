// El CI usa los puertos estándar; la ejecución aislada proporciona otros orígenes locales.
export const angularURL = process.env['E2E_ANGULAR_URL'] ?? 'http://127.0.0.1:4200';
export const promiseURL = process.env['E2E_PROMISE_URL'] ?? 'http://127.0.0.1:4201';
