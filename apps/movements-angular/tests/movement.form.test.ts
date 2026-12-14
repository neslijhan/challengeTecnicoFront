import '@angular/compiler';
import { describe, expect, it } from 'vitest';
import { createMovementForm } from '../src/app/movements/movement.form';

describe('formulario reactivo de movimientos', () => {
  const valid = {
    accountId: 'a1',
    type: 'DEPOSIT' as const,
    amount: '10.29',
    description: 'Abono',
  };
  const account = { id: 'a1', name: 'Demo', number: '0001' };

  it.each(['', '0', '-1', '1.001', '1,20', '1e3', '1000000.01', '12abc'])(
    'rechaza el importe %j antes de enviar',
    (amount) => {
      const form = createMovementForm(() => [account]);
      form.setValue({ ...valid, amount });
      expect(form.controls.amount.hasError('amount')).toBe(true);
      expect(form.invalid).toBe(true);
    },
  );

  it.each(['0.01', '10.29', '1000000.00'])('acepta el importe %s', (amount) => {
    const form = createMovementForm(() => [account]);
    form.setValue({ ...valid, amount });
    expect(form.valid).toBe(true);
  });

  it.each(['', '   ', 'x'.repeat(101)])('rechaza la descripción %j', (description) => {
    const form = createMovementForm(() => [account]);
    form.setValue({ ...valid, description });
    expect(form.controls.description.invalid).toBe(true);
  });

  it('revalida una cuenta retirada del catálogo y rechaza cuentas ajenas', () => {
    let accounts = [account];
    const form = createMovementForm(() => accounts);
    form.setValue(valid);
    expect(form.valid).toBe(true);
    accounts = [];
    form.controls.accountId.updateValueAndValidity();
    expect(form.controls.accountId.hasError('account')).toBe(true);
    form.controls.accountId.setValue('otra-cuenta');
    expect(form.invalid).toBe(true);
  });
});
