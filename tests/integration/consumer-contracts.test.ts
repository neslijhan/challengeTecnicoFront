import { describe, expect, it } from 'vitest';
import {
  decodeAccount,
  decodeAccounts,
} from '../../apps/accounts-angular/src/app/accounts/account.model.js';
import {
  decodeMovement,
  decodeMovementAccounts,
  toCents,
} from '../../apps/movements-angular/src/app/movements/movement.model.js';
describe('consumer trust boundaries', () => {
  it('validates account payloads', () => {
    expect(
      decodeAccounts([
        { id: 'a1', name: 'Demo', balance: 1234, currency: 'PEN', number: '••••' },
      ])[0]?.balance,
    ).toBe(1234);
    expect(() => decodeAccount({ id: 'a1', balance: '1234' })).toThrow();
    expect(() => decodeAccounts({})).toThrow();
  });
  it('validates movement payloads and dates', () => {
    expect(() =>
      decodeMovement({
        id: 'm1',
        accountId: 'a1',
        amount: 12.5,
        type: 'DEPOSIT',
        description: 'Demo',
        createdAt: 'bad',
      }),
    ).toThrow();
  });
  it('projects account choices locally in Movements and rejects malformed products responses', () => {
    expect(
      decodeMovementAccounts([{ id: 'a1', name: 'Demo', number: '•••• 1042', extra: 'ignored' }]),
    ).toEqual([{ id: 'a1', name: 'Demo', number: '•••• 1042' }]);
    for (const value of [
      {},
      [null],
      [{ id: 1 }],
      [{ id: 'a1', name: 1 }],
      [{ id: 'a1', name: 'Demo', number: 42 }],
    ])
      expect(() => decodeMovementAccounts(value)).toThrow();
  });
  it.each([
    ['0.01', 1],
    ['12.34', 1234],
    ['9.9', 990],
    ['100', 10000],
    ['0', undefined],
    ['-1', undefined],
    ['1.001', undefined],
    ['1e5', undefined],
    ['', undefined],
    ['1000001', undefined],
  ])('converts %s into exact cents', (value, expected) => {
    expect(toCents(value)).toBe(expected);
  });
});
