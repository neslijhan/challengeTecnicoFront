/** Vista inmutable de la actividad HTTP de una instancia, independiente del estado de las pantallas. */
export interface LoadingSnapshot {
  readonly activeCount: number;
  readonly isLoading: boolean;
}
/** Contrato mínimo observable, integrable con Signals, hooks u otros mecanismos de UI. */
export interface LoadingStore {
  /** Conserva la misma referencia mientras no cambie la actividad. */
  getSnapshot(): LoadingSnapshot;
  /** Emite el estado actual; cada suscripción y su desuscripción son independientes. */
  subscribe(listener: (snapshot: LoadingSnapshot) => void): () => void;
}
/** Cada registro tiene identidad propia y recuerda qué snapshot ya recibió. */
interface LoadingSubscription {
  readonly listener: (snapshot: LoadingSnapshot) => void;
  lastSnapshot: LoadingSnapshot | undefined;
}
/** Una transición conserva su valor y los destinatarios que existían cuando se produjo. */
interface LoadingNotification {
  readonly value: LoadingSnapshot;
  readonly recipients: readonly LoadingSubscription[];
}
/** Mantiene el contador y sus observadores sin estado global compartido entre clientes. */
export function createLoadingTracker() {
  let closed = false;
  const subscriptions = new Set<LoadingSubscription>();
  const pending: LoadingNotification[] = [];
  let delivering = false;
  let snapshot: LoadingSnapshot = Object.freeze({ activeCount: 0, isLoading: false });
  function notify(subscription: LoadingSubscription, value: LoadingSnapshot) {
    // Un cierre durante una notificación no debe repetir el mismo snapshot a ese observador.
    if (subscription.lastSnapshot === value) return;
    subscription.lastSnapshot = value;
    // Un observador de UI no debe romper HTTP ni impedir que otros observadores reciban el estado.
    try {
      subscription.listener(value);
    } catch {
      /* El consumidor es responsable de diagnosticar los fallos de su callback. */
    }
  }

  function flush() {
    if (delivering) return;
    delivering = true;
    try {
      // Los cambios iniciados desde callbacks se agregan al final, sin intercalar las transiciones.
      for (const notification of pending) {
        for (const subscription of notification.recipients) {
          if (closed) return;
          if (subscriptions.has(subscription)) notify(subscription, notification.value);
        }
      }
    } finally {
      pending.length = 0;
      delivering = false;
    }
  }

  function update(delta: 1 | -1) {
    if (closed) return;
    const activeCount = snapshot.activeCount + delta;
    snapshot = Object.freeze({
      activeCount,
      isLoading: activeCount > 0,
    });
    // Se capturan los destinatarios para que las nuevas suscripciones no reciban eventos anteriores.
    pending.push({ value: snapshot, recipients: [...subscriptions] });
    flush();
  }
  const store: LoadingStore = Object.freeze({
    getSnapshot: () => snapshot,
    subscribe(listener: (value: LoadingSnapshot) => void) {
      // La identidad pertenece a la suscripción, aunque varias utilicen la misma función listener.
      const subscription: LoadingSubscription = { listener, lastSnapshot: undefined };
      // Un cliente cerrado entrega el estado final sin retener nuevas suscripciones.
      if (!closed) subscriptions.add(subscription);
      notify(subscription, snapshot);
      return () => {
        subscriptions.delete(subscription);
      };
    },
  });
  return {
    store,
    dispose() {
      // Se descartan eventos pendientes y se entrega el estado terminal a quienes aún no lo recibieron.
      if (closed) return;
      closed = true;
      pending.length = 0;
      if (snapshot.activeCount > 0) snapshot = Object.freeze({ activeCount: 0, isLoading: false });
      for (const subscription of [...subscriptions]) {
        if (subscriptions.has(subscription)) notify(subscription, snapshot);
      }
      subscriptions.clear();
    },
    begin() {
      // Cada inicio entrega su propia función de fin para descontar la operación como máximo una vez.
      update(1);
      let finished = false;
      return () => {
        if (!finished) {
          finished = true;
          update(-1);
        }
      };
    },
  };
}
