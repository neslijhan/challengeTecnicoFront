export interface Account {
  readonly id: string;
  readonly name: string;
  readonly currency: 'PEN';
  readonly balance: number;
  readonly number: string;
}
export function decodeAccount(value: unknown): Account {
  if (
    typeof value !== 'object' ||
    value === null ||
    !('id' in value) ||
    typeof value.id !== 'string' ||
    !('name' in value) ||
    typeof value.name !== 'string' ||
    !('currency' in value) ||
    value.currency !== 'PEN' ||
    !('balance' in value) ||
    typeof value.balance !== 'number' ||
    !Number.isSafeInteger(value.balance) ||
    !('number' in value) ||
    typeof value.number !== 'string'
  )
    throw new Error('Invalid account');
  return {
    id: value.id,
    name: value.name,
    currency: value.currency,
    balance: value.balance,
    number: value.number,
  };
}
export function decodeAccounts(value: unknown): Account[] {
  if (!Array.isArray(value)) throw new Error('Invalid accounts');
  return value.map(decodeAccount);
}
