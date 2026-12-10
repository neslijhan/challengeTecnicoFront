import { DestroyRef, computed, signal } from '@angular/core';
import { HttpError, isHttpError } from '@frontend-platform/http-sdk';
import { presentHttpError } from '../../http-error.presentation';

/** Estado local de una promesa: reemplazar/cancelar invalida también las respuestas tardías. */
export function promiseOperation<T>(owner: DestroyRef) {
  const data = signal<T | undefined>(undefined);
  const status = signal<'idle' | 'loading' | 'success' | 'error' | 'cancelled'>('idle');
  const failure = signal<HttpError | undefined>(undefined);
  // La presentación se deriva del error técnico y conserva una sola fuente de estado.
  const error = computed(() => {
    const cause = failure();
    return status() === 'error' && cause ? presentHttpError(cause) : undefined;
  });
  let controller: AbortController | undefined;
  let generation = 0;
  let abandoned = owner.destroyed;
  if (!abandoned)
    owner.onDestroy(() => {
      abandoned = true;
      generation++;
      controller?.abort();
    });

  return {
    data: data.asReadonly(),
    status: status.asReadonly(),
    error,
    failure: failure.asReadonly(),
    /** Descarta la selección y evita que una respuesta pendiente vuelva a publicarla. */
    reset() {
      if (abandoned) return;
      const pending = controller;
      controller = undefined;
      generation++;
      data.set(undefined);
      failure.set(undefined);
      status.set('idle');
      pending?.abort();
    },
    cancel() {
      if (abandoned || status() !== 'loading') return;
      generation++;
      controller?.abort();
      controller = undefined;
      status.set('cancelled');
    },
    async run(operation: (signal: AbortSignal) => Promise<T>): Promise<T | undefined> {
      if (abandoned) return undefined;
      const current = ++generation;
      controller?.abort();
      const pending = new AbortController();
      controller = pending;
      data.set(undefined);
      failure.set(undefined);
      status.set('loading');
      try {
        const result = await operation(pending.signal);
        if (abandoned || current !== generation) return undefined;
        data.set(result);
        status.set('success');
        return result;
      } catch (cause) {
        if (abandoned || current !== generation) return undefined;
        const normalized = isHttpError(cause) ? cause : new HttpError('SDK_UNKNOWN_FAILURE');
        failure.set(normalized);
        status.set(normalized.kind === 'cancelled' ? 'cancelled' : 'error');
        return undefined;
      } finally {
        if (!abandoned && current === generation) controller = undefined;
      }
    },
  };
}
