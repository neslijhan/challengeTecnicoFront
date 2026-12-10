import { describe, expect, it, vi } from 'vitest';
import { createLoadingTracker, type LoadingSnapshot } from '../src/core/loading/loading-store.js';

describe('loading subscriptions and snapshots', () => {
  it('keeps subscriptions independent even when they share the same callback', () => {
    const tracker = createLoadingTracker();
    const callback = vi.fn();
    const offA = tracker.store.subscribe(callback);
    const offB = tracker.store.subscribe(callback);
    offA();
    offA();
    const finish = tracker.begin();
    finish();
    finish();
    expect(callback.mock.calls.map(([snapshot]) => snapshot.activeCount)).toEqual([0, 0, 1, 0]);
    offB();
    tracker.begin()();
    expect(callback).toHaveBeenCalledTimes(4);
    tracker.dispose();
  });

  it('preserves the idle snapshot reference when disposing without another public state change', () => {
    const tracker = createLoadingTracker();
    const callback = vi.fn();
    tracker.store.subscribe(callback);
    const before = tracker.store.getSnapshot();
    tracker.dispose();
    tracker.dispose();
    expect(tracker.store.getSnapshot()).toBe(before);
    expect(callback).toHaveBeenCalledTimes(1);
    const late = vi.fn();
    tracker.store.subscribe(late);
    tracker.begin()();
    expect(late).toHaveBeenCalledExactlyOnceWith(before);
  });

  it('delivers reentrant operation transitions in order with immutable snapshots', () => {
    const tracker = createLoadingTracker();
    let started = false;
    let finishNested: (() => void) | undefined;
    tracker.store.subscribe((snapshot) => {
      if (snapshot.activeCount === 1 && !started) {
        started = true;
        finishNested = tracker.begin();
      }
    });
    const snapshots: LoadingSnapshot[] = [];
    tracker.store.subscribe((snapshot) => snapshots.push(snapshot));
    const finishOuter = tracker.begin();
    finishOuter();
    finishNested?.();
    expect(snapshots.map((snapshot) => snapshot.activeCount)).toEqual([0, 1, 2, 1, 0]);
    expect(snapshots.map((snapshot) => snapshot.isLoading)).toEqual([
      false,
      true,
      true,
      true,
      false,
    ]);
    expect(snapshots.every(Object.isFrozen)).toBe(true);
    tracker.dispose();
  });

  it('immediately gives a new subscriber the latest state without replaying earlier queued events', () => {
    const tracker = createLoadingTracker();
    let started = false;
    let finishNested: (() => void) | undefined;
    const late = vi.fn();
    let immediateCalls = 0;
    let stateAtSubscription: LoadingSnapshot | undefined;
    tracker.store.subscribe((snapshot) => {
      if (snapshot.activeCount === 1 && !started) {
        started = true;
        finishNested = tracker.begin();
        tracker.store.subscribe(late);
        immediateCalls = late.mock.calls.length;
        stateAtSubscription = tracker.store.getSnapshot();
      }
    });
    const finishOuter = tracker.begin();
    finishOuter();
    finishNested?.();
    expect(immediateCalls).toBe(1);
    expect(late.mock.calls[0]?.[0]).toBe(stateAtSubscription);
    expect(late.mock.calls.map(([snapshot]) => snapshot.activeCount)).toEqual([2, 1, 0]);
    tracker.dispose();
  });

  it('does not notify a subscription removed during another observer callback', () => {
    const tracker = createLoadingTracker();
    tracker.store.subscribe((snapshot) => {
      if (snapshot.isLoading) unsubscribe();
    });
    const callback = vi.fn();
    const unsubscribe = tracker.store.subscribe(callback);
    tracker.begin()();
    expect(callback).toHaveBeenCalledTimes(1);
    tracker.dispose();
  });

  it('drops queued activity on disposal and emits the terminal empty state once per subscriber', () => {
    const tracker = createLoadingTracker();
    const first: number[] = [];
    const second: number[] = [];
    let finishNested: (() => void) | undefined;
    tracker.store.subscribe((snapshot) => {
      first.push(snapshot.activeCount);
      if (snapshot.activeCount === 1) {
        finishNested = tracker.begin();
        tracker.dispose();
      }
    });
    tracker.store.subscribe((snapshot) => second.push(snapshot.activeCount));
    const finishOuter = tracker.begin();
    finishOuter();
    finishNested?.();
    expect(first).toEqual([0, 1, 0]);
    expect(second).toEqual([0, 0]);
    expect(tracker.store.getSnapshot()).toEqual({ activeCount: 0, isLoading: false });
  });

  it('finishes notifying zero when disposed during the final operation notification', () => {
    const tracker = createLoadingTracker();
    const first: number[] = [];
    const second: number[] = [];
    let active = false;
    tracker.store.subscribe((snapshot) => {
      first.push(snapshot.activeCount);
      if (active && snapshot.activeCount === 0) tracker.dispose();
    });
    tracker.store.subscribe((snapshot) => second.push(snapshot.activeCount));
    const finish = tracker.begin();
    active = true;
    finish();
    expect(first).toEqual([0, 1, 0]);
    expect(second).toEqual([0, 1, 0]);
  });
});
