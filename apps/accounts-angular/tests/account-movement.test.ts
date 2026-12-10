import { describe, expect, it } from 'vitest';
import { decodeAccountMovements } from '../src/app/accounts/account-movement.model';

describe('recent movements owned by Accounts', () => {
  const movement = { id: 'm1', accountId: 'a1', description: 'Abono', amount: 1250 };
  it('projects validated fields without sharing the React business model', () => {
    expect(decodeAccountMovements([{ ...movement, createdAt: 'unused', extra: true }])).toEqual([
      movement,
    ]);
    expect(decodeAccountMovements([])).toEqual([]);
  });
  it('rejects invalid collections and unsafe monetary values at the boundary', () => {
    for (const value of [
      null,
      {},
      [null],
      [{ ...movement, accountId: 42 }],
      [{ ...movement, amount: 0 }],
      [{ ...movement, amount: 1.5 }],
    ])
      expect(() => decodeAccountMovements(value)).toThrow();
  });
});
