import { signal } from '@angular/core';
import { ERROR_MESSAGES, type ErrorPresentation } from './http-error.presentation';

export type SessionMode = 'valid' | 'expired' | 'readonly' | 'anonymous';
// Credenciales inventadas para el mock local; no representan sesiones bancarias.
const tokens: Record<SessionMode, string | undefined> = {
  valid: 'demo-valid-token',
  expired: 'demo-expired-token',
  readonly: 'demo-readonly-token',
  anonymous: undefined,
};

export function createDemoSession() {
  const mode = signal<SessionMode>('valid');
  const notice = signal<ErrorPresentation | undefined>(undefined);
  return {
    mode: mode.asReadonly(),
    notice: notice.asReadonly(),
    token: () => tokens[mode()],
    select(value: SessionMode) {
      mode.set(value);
      notice.set(undefined);
    },
    unauthorized() {
      notice.set(
        mode() === 'expired' ? ERROR_MESSAGES.SESSION_EXPIRED : ERROR_MESSAGES.SESSION_REQUIRED,
      );
    },
  };
}
