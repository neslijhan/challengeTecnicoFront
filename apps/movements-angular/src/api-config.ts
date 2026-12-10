// Cada build puede apuntar a otro mock local mediante --define.
declare const DEMO_PROMISE_API_ORIGIN: string;
const origin =
  typeof DEMO_PROMISE_API_ORIGIN === 'undefined'
    ? 'https://localhost:3443'
    : DEMO_PROMISE_API_ORIGIN;

export const apiConfig = {
  products: { baseURL: origin + '/api/products/v1', timeout: 5000 },
  movements: { baseURL: origin + '/api/movements/v1', timeout: 5000 },
} as const;
