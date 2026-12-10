import { HttpError } from '../errors/http-error.js';
/** Crea un ámbito por operación para combinar cancelación externa, timeout y cierre del cliente. */
export function createCancellation(signal: AbortSignal | undefined, timeout: number) {
  const controller = new AbortController();
  // Esta promesa permite finalizar al cancelar aunque un transporte ignore AbortSignal.
  let rejectAbort: (reason: HttpError) => void = () => {};
  const aborted = new Promise<never>((_, reject) => {
    rejectAbort = reject;
  });
  const cancel = (kind: 'timeout' | 'cancelled') => {
    if (controller.signal.aborted) return;
    const error = new HttpError(
      kind === 'timeout' ? 'SDK_REQUEST_TIMEOUT' : 'SDK_REQUEST_CANCELLED',
    );
    // Se rechaza antes de avisar al transporte para que prevalezca la categoría de cancelación.
    rejectAbort(error);
    controller.abort(error);
  };
  const onAbort = () => cancel('cancelled');
  // Se escucha la señal externa sin abortarla; el controlador interno pertenece solo al SDK.
  signal?.addEventListener('abort', onAbort, { once: true });
  // Cero desactiva el límite; el temporizador se retira siempre al liberar la operación.
  const timer = timeout > 0 ? setTimeout(() => cancel('timeout'), timeout) : undefined;
  return {
    signal: controller.signal,
    cancel: () => cancel('cancelled'),
    run<T>(operation: () => Promise<T>): Promise<T> {
      // Un evento previo al registro del listener no se vuelve a emitir: se comprueba el estado.
      if (signal?.aborted) cancel('cancelled');
      // Gana el primer resultado: finalización de la operación o rechazo por cancelación.
      return Promise.race([
        aborted,
        Promise.resolve().then(() => {
          if (controller.signal.aborted) throw controller.signal.reason;
          return operation();
        }),
      ]).catch((error: unknown) => {
        // El pipeline puede fallar dejando un next pendiente: se aborta y se conserva el error.
        controller.abort(error);
        throw error;
      });
    },
    dispose() {
      // Libera recursos de escucha y tiempo; el aborto por fallo se resuelve dentro de run.
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
    },
  };
}
