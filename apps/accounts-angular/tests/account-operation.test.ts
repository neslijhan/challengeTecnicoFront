import '@angular/compiler';
import { DestroyRef } from '@angular/core';
import { describe, expect, it, vi } from 'vitest';
import { EMPTY, Observable, of, Subject, throwError } from 'rxjs';
import { HttpError } from '@frontend-platform/http-sdk';
import { accountOperation } from '../src/app/accounts/account-operation';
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
    for (const callback of [...this.callbacks]) callback();
    this.callbacks.clear();
  }
}

describe('account operation Observable state', () => {
  it('sets success, clears stale data after failure and accepts a later retry', () => {
    const owner = new Owner();
    const operation = accountOperation<string>(owner);
    operation.run(() => of('first'));
    expect(operation.data()).toBe('first');
    expect(operation.status()).toBe('success');
    operation.run(() => throwError(() => new HttpError('SDK_NETWORK_FAILURE')));
    expect(operation.data()).toBeUndefined();
    expect(operation.status()).toBe('error');
    expect(operation.error()).toContain('conectar');
    operation.run(() => of('retry'));
    expect(operation.data()).toBe('retry');
    expect(operation.error()).toBe('');
    owner.destroy();
  });
  it('unsubscribes previous work, ignores stale emissions and stops on destroy', () => {
    const owner = new Owner();
    const operation = accountOperation<string>(owner);
    const previous = new Subject<string>();
    const next = new Subject<string>();
    const teardown = vi.fn();
    operation.run(
      () =>
        new Observable((subscriber) => {
          const subscription = previous.subscribe(subscriber);
          return () => {
            subscription.unsubscribe();
            teardown();
          };
        }),
    );
    operation.run(() => next);
    expect(teardown).toHaveBeenCalledOnce();
    previous.next('stale');
    expect(operation.data()).toBeUndefined();
    next.next('current');
    expect(operation.data()).toBe('current');
    owner.destroy();
    next.next('late');
    expect(operation.data()).toBe('current');
    const factory = vi.fn(() => of('after destroy'));
    operation.run(factory);
    expect(factory).not.toHaveBeenCalled();
  });
  it('handles synchronous factory exceptions and empty completion without sticking in loading', () => {
    const owner = new Owner();
    const operation = accountOperation<string>(owner);
    operation.run(() => {
      throw new Error('sync');
    });
    expect(operation.status()).toBe('error');
    operation.run(() => EMPTY);
    expect(operation.status()).toBe('error');
    expect(operation.data()).toBeUndefined();
    operation.run(() => of('recovered'));
    expect(operation.status()).toBe('success');
    owner.destroy();
  });
  it('does not register or start operations for an already destroyed owner', () => {
    const owner = new Owner();
    owner.destroy();
    const operation = accountOperation<string>(owner);
    const factory = vi.fn(() => of('late'));
    operation.run(factory);
    expect(factory).not.toHaveBeenCalled();
    expect(operation.status()).toBe('idle');
  });
});
