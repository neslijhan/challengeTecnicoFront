import '@angular/compiler';
import { DestroyRef } from '@angular/core';
import { describe, expect, it, vi } from 'vitest';
import { HttpError } from '@frontend-platform/http-sdk';
import { promiseOperation } from '../src/app/movements/promise-operation';

class Owner extends DestroyRef {
  override destroyed = false;
  private readonly callbacks = new Set<() => void>();
  override onDestroy(callback: () => void) {
    this.callbacks.add(callback);
    return () => {
      this.callbacks.delete(callback);
    };
  }
  destroy() {
    this.destroyed = true;
    for (const callback of this.callbacks) callback();
    this.callbacks.clear();
  }
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

describe('operación Promise local de Angular', () => {
  it('publica resultado, limpia datos ante errores y permite reintento', async () => {
    const owner = new Owner();
    const state = promiseOperation<string>(owner);
    await state.run(async () => 'first');
    expect(state.status()).toBe('success');
    expect(state.data()).toBe('first');
    await state.run(async () => {
      throw new HttpError('SDK_REQUEST_TIMEOUT');
    });
    expect(state.data()).toBeUndefined();
    expect(state.status()).toBe('error');
    expect(state.failure()?.sdkCode).toBe('SDK_REQUEST_TIMEOUT');
    await state.run(async () => 'retry');
    expect(state.error()).toBeUndefined();
    expect(state.data()).toBe('retry');
    owner.destroy();
  });

  it('aborta trabajo anterior e ignora resultados obsoletos sin depender del transporte', async () => {
    const owner = new Owner();
    const state = promiseOperation<string>(owner);
    const first = deferred<string>();
    let previousSignal: AbortSignal | undefined;
    const old = state.run((signal) => {
      previousSignal = signal;
      return first.promise;
    });
    await state.run(async () => 'current');
    expect(previousSignal?.aborted).toBe(true);
    first.resolve('stale');
    expect(await old).toBeUndefined();
    expect(state.data()).toBe('current');
    owner.destroy();
  });

  it('permite cancelar inmediatamente y no publica un éxito tardío', async () => {
    const owner = new Owner();
    const state = promiseOperation<string>(owner);
    const pending = deferred<string>();
    let requestSignal: AbortSignal | undefined;
    const running = state.run((signal) => {
      requestSignal = signal;
      return pending.promise;
    });
    state.cancel();
    expect(requestSignal?.aborted).toBe(true);
    expect(state.status()).toBe('cancelled');
    pending.resolve('late');
    expect(await running).toBeUndefined();
    expect(state.data()).toBeUndefined();
    await state.run(async () => 'recovered');
    expect(state.data()).toBe('recovered');
    owner.destroy();
  });

  it('abandona pendientes al destruir y no admite nuevas operaciones', async () => {
    const owner = new Owner();
    const state = promiseOperation<string>(owner);
    const pending = deferred<string>();
    let requestSignal: AbortSignal | undefined;
    const running = state.run((signal) => {
      requestSignal = signal;
      return pending.promise;
    });
    owner.destroy();
    expect(requestSignal?.aborted).toBe(true);
    pending.resolve('after destroy');
    expect(await running).toBeUndefined();
    expect(state.data()).toBeUndefined();
    const factory = vi.fn(async () => 'new');
    await state.run(factory);
    expect(factory).not.toHaveBeenCalled();
    const dead = promiseOperation<string>(owner);
    await dead.run(factory);
    expect(dead.status()).toBe('idle');
    expect(factory).not.toHaveBeenCalled();
  });

  it('descarta datos y errores, y no restaura una selección cerrada al finalizar tarde', async () => {
    const owner = new Owner();
    const state = promiseOperation<string>(owner);
    await state.run(async () => 'selected');
    state.reset();
    expect(state.status()).toBe('idle');
    expect(state.data()).toBeUndefined();
    await state.run(async () => {
      throw new HttpError('SDK_RESPONSE_INVALID');
    });
    state.reset();
    expect(state.error()).toBeUndefined();
    expect(state.failure()).toBeUndefined();
    const pending = deferred<string>();
    let requestSignal: AbortSignal | undefined;
    const running = state.run((signal) => {
      requestSignal = signal;
      return pending.promise;
    });
    state.reset();
    expect(requestSignal?.aborted).toBe(true);
    pending.resolve('late selection');
    await running;
    expect(state.status()).toBe('idle');
    expect(state.data()).toBeUndefined();
    owner.destroy();
    state.reset();
    expect(state.status()).toBe('idle');
  });

  it('maneja excepciones síncronas sin exponer sus mensajes', async () => {
    const owner = new Owner();
    const state = promiseOperation<string>(owner);
    await state.run(() => {
      throw new Error('private detail');
    });
    expect(state.status()).toBe('error');
    expect(state.error()?.message).not.toContain('private detail');
    owner.destroy();
  });
});
