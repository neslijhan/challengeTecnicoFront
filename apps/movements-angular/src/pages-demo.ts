import { apiConfig } from './api-config';

// El modo publicado es explícito; sin el flag continúa la demo HTTPS con Fetch.
declare const DEMO_PAGES: boolean;
export const isPagesDemo = typeof DEMO_PAGES !== 'undefined' && DEMO_PAGES;
export const accountsUrl = isPagesDemo
  ? new URL('../cuentas/', document.baseURI).href
  : 'http://localhost:4200';

/** Las dos APIs comparten solo el transporte ficticio perteneciente a esta aplicación. */
export async function resolveApiConfig() {
  if (!isPagesDemo) return apiConfig;
  const { createBrowserDemoTransport } = await import('@demo/browser-mock');
  const transport = createBrowserDemoTransport({ requireAuth: true });
  return {
    products: { ...apiConfig.products, baseURL: location.origin + '/api/products/v1', transport },
    movements: {
      ...apiConfig.movements,
      baseURL: location.origin + '/api/movements/v1',
      transport,
    },
  };
}
