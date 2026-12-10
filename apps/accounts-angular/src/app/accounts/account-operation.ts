import { DestroyRef, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpError, isHttpError } from '@frontend-platform/http-sdk';
import {
  catchError,
  defer,
  EMPTY,
  Subject,
  switchMap,
  tap,
  throwIfEmpty,
  type Observable,
} from 'rxjs';
/** Feature-local state. Replacement unsubscribes the previous HTTP operation. */
export function accountOperation<T>(owner: DestroyRef) {
  const data = signal<T | undefined>(undefined);
  const status = signal<'idle' | 'loading' | 'success' | 'error'>('idle');
  const error = signal('');
  const requests = new Subject<() => Observable<T>>();
  requests
    .pipe(
      switchMap((operation) => {
        data.set(undefined);
        error.set('');
        status.set('loading');
        return defer(operation).pipe(
          throwIfEmpty(() => new HttpError('SDK_RESPONSE_INVALID')),
          tap((result) => {
            data.set(result);
            status.set('success');
          }),
          catchError((failure) => {
            data.set(undefined);
            error.set(isHttpError(failure) ? failure.message : 'No se pudo cargar la información.');
            status.set('error');
            return EMPTY;
          }),
        );
      }),
      takeUntilDestroyed(owner),
    )
    .subscribe();
  if (owner.destroyed) requests.complete();
  else owner.onDestroy(() => requests.complete());
  return {
    data: data.asReadonly(),
    status: status.asReadonly(),
    error: error.asReadonly(),
    run(operation: () => Observable<T>) {
      requests.next(operation);
    },
  };
}
