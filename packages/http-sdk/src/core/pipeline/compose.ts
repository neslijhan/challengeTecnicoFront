import { HttpError } from '../errors/http-error.js';
import type { HttpTransport, TransportRequest } from '../ports/http-transport.js';
/** Una extensión reenvía una vez o responde directamente; la señal pertenece al ámbito del SDK. */
export type HttpMiddleware = (
  request: TransportRequest,
  next: HttpTransport,
) => ReturnType<HttpTransport>;

/** Observa incluso rechazos que una extensión abandona; devolver la promesa conserva su fallo. */
function observe(pending: ReturnType<HttpTransport>): ReturnType<HttpTransport> {
  void pending.catch(() => {});
  return pending;
}

/** Encadena middleware sin trasladar sus políticas al adaptador de red. */
export function compose(
  middleware: readonly HttpMiddleware[],
  transport: HttpTransport,
): HttpTransport {
  return async (request) => {
    // Cada operación posee su cierre y transporte; las solicitudes concurrentes no comparten marcas.
    let closed = false;
    let transportPending = false;
    const signal = request.signal;
    const dispatch: HttpTransport = async (outgoing) => {
      transportPending = true;
      try {
        return await transport(outgoing);
      } finally {
        transportPending = false;
      }
    };
    // La ida sigue el orden declarado; la vuelta recorre la cadena en orden inverso.
    const execute = middleware.reduceRight<HttpTransport>(
      (next, handler) => async (incoming) => {
        let called = false;
        return handler(incoming, (forwarded) => {
          // Un timeout o dispose también cierra continuaciones aunque el middleware siga esperando.
          if (closed || signal.aborted)
            return observe(Promise.reject(new HttpError('SDK_MIDDLEWARE_CLOSED')));
          if (called) return observe(Promise.reject(new HttpError('SDK_MIDDLEWARE_NEXT_REUSED')));
          called = true;
          // Se conserva la señal del SDK aunque el middleware reemplace la solicitud.
          return observe(next({ ...forwarded, signal }));
        });
      },
      dispatch,
    );
    try {
      const response = await execute(request);
      // Fuera de la cadena: un catch upstream no puede ocultar un transporte abandonado.
      // El error activa el aborto y la limpieza de la operación en createCancellation.run.
      if (transportPending) throw new HttpError('SDK_MIDDLEWARE_INCOMPLETE');
      return response;
    } finally {
      closed = true;
    }
  };
}
