import type { HttpMiddleware } from '@frontend-platform/http-sdk';

/** La sesión se consulta al enviar cada solicitud; nunca se capturan tokens al crear el cliente. */
export function sessionMiddleware(
  getToken: () => string | undefined,
  onUnauthorized: () => void,
): HttpMiddleware {
  return async (request, next) => {
    const token = getToken();
    const headers = { ...request.headers, 'x-correlation-id': crypto.randomUUID() };
    const response = await next({
      ...request,
      headers: token ? { ...headers, authorization: `Bearer ${token}` } : headers,
    });
    // El SDK clasificará la respuesta; esta política de sesión pertenece a la aplicación.
    if (response.status === 401) onUnauthorized();
    return response;
  };
}
