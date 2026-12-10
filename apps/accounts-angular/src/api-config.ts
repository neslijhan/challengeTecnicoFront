import { requestIdMiddleware } from './request-id.middleware';

// El build puede sustituir este valor mediante --define; por defecto se usa el mock de desarrollo.
declare const DEMO_API_ORIGIN: string;
const origin = typeof DEMO_API_ORIGIN === 'undefined' ? 'http://localhost:3001' : DEMO_API_ORIGIN;
// Las dos rutas representan APIs distintas del mock local; no se llama a servicios bancarios reales.
export const apiConfig = {
  products: {
    baseURL: origin + '/api/products/v1',
    timeout: 5000,
    // Se ejecuta en cada consulta de cuentas; la otra API conserva su configuración independiente.
    middleware: [requestIdMiddleware],
  },
  movements: { baseURL: origin + '/api/movements/v1', timeout: 5000 },
} as const;
