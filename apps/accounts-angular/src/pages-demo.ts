import { apiConfig } from './api-config';

// Este flag se sustituye únicamente en el build destinado a GitHub Pages.
declare const DEMO_PAGES: boolean;
export const isPagesDemo = typeof DEMO_PAGES !== 'undefined' && DEMO_PAGES;
export const movementsUrl = isPagesDemo
  ? new URL('../movimientos/', document.baseURI).href
  : 'http://localhost:4201';

/** Prepara la simulación antes del bootstrap; el desarrollo habitual conserva Fetch. */
export async function resolveApiConfig() {
  if (!isPagesDemo) return apiConfig;
  const { createBrowserDemoTransport } = await import('@demo/browser-mock');
  const transport = createBrowserDemoTransport();
  return {
    products: { ...apiConfig.products, baseURL: location.origin + '/api/products/v1', transport },
    movements: {
      ...apiConfig.movements,
      baseURL: location.origin + '/api/movements/v1',
      transport,
    },
  };
}
