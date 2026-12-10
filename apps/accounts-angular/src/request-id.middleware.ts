import type { HttpMiddleware } from '@frontend-platform/http-sdk';

/** Agrega un identificador nuevo por solicitud de Cuentas, sin modificar el objeto recibido. */
export const requestIdMiddleware: HttpMiddleware = (request, next) => {
  return next({
    ...request,
    headers: {
      ...request.headers,
      'x-correlation-id': crypto.randomUUID(),
    },
  });
};
