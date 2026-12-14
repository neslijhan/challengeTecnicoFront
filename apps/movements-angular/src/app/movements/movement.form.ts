import { FormControl, FormGroup, Validators, type ValidatorFn } from '@angular/forms';
import { toCents, type Movement, type MovementAccount } from './movement.model';

/** Reutiliza la conversión monetaria del dominio, incluidos precisión y límite. */
const validAmount: ValidatorFn = (control) =>
  typeof control.value === 'string' && toCents(control.value) !== undefined
    ? null
    : { amount: true };

const nonBlank: ValidatorFn = (control) =>
  typeof control.value === 'string' && control.value.trim() ? null : { required: true };

/** Formulario local tipado; las cuentas se consultan al validar, sin duplicar su estado. */
export function createMovementForm(accounts: () => readonly MovementAccount[]) {
  const knownAccount: ValidatorFn = (control) =>
    accounts().some((account) => account.id === control.value) ? null : { account: true };
  const validType: ValidatorFn = (control) =>
    control.value === 'DEPOSIT' || control.value === 'WITHDRAWAL' ? null : { type: true };
  return new FormGroup({
    accountId: new FormControl('', { nonNullable: true, validators: [knownAccount] }),
    type: new FormControl<Movement['type']>('DEPOSIT', {
      nonNullable: true,
      validators: [validType],
    }),
    amount: new FormControl('', { nonNullable: true, validators: [validAmount] }),
    description: new FormControl('', {
      nonNullable: true,
      validators: [nonBlank, Validators.maxLength(100)],
    }),
  });
}
