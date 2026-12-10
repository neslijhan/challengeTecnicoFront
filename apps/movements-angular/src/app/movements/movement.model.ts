export interface Movement {
  readonly id: string;
  readonly accountId: string;
  readonly amount: number;
  readonly type: 'DEPOSIT' | 'WITHDRAWAL';
  readonly description: string;
  readonly createdAt: string;
}
export interface CreateMovement {
  readonly accountId: string;
  readonly amount: number;
  readonly type: 'DEPOSIT' | 'WITHDRAWAL';
  readonly description: string;
}
/** Proyección local de las cuentas que necesita el formulario, sin importar modelos de otra app. */
export interface MovementAccount {
  readonly id: string;
  readonly name: string;
  readonly number: string;
}

function record(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    throw new Error('Se esperaba un objeto.');
  return value as Record<string, unknown>;
}

function text(value: unknown): string {
  if (typeof value !== 'string') throw new Error('Se esperaba un texto.');
  return value;
}

function amount(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value <= 0)
    throw new Error('Se esperaba un importe positivo en céntimos.');
  return value;
}

function movementType(value: unknown): Movement['type'] {
  if (value !== 'DEPOSIT' && value !== 'WITHDRAWAL')
    throw new Error('El tipo de movimiento no es válido.');
  return value;
}

function movementDate(value: unknown): string {
  const date = text(value);
  if (!Number.isFinite(Date.parse(date))) throw new Error('La fecha del movimiento no es válida.');
  return date;
}

export function decodeMovementAccounts(value: unknown): MovementAccount[] {
  if (!Array.isArray(value)) throw new Error('Se esperaba una lista de cuentas.');
  return value.map((item: unknown) => {
    const account = record(item);
    return {
      id: text(account['id']),
      name: text(account['name']),
      number: text(account['number']),
    };
  });
}
export function decodeMovement(value: unknown): Movement {
  const movement = record(value);
  return {
    id: text(movement['id']),
    accountId: text(movement['accountId']),
    amount: amount(movement['amount']),
    type: movementType(movement['type']),
    description: text(movement['description']),
    createdAt: movementDate(movement['createdAt']),
  };
}
export function decodeMovements(value: unknown): Movement[] {
  if (!Array.isArray(value)) throw new Error('Se esperaba una lista de movimientos.');
  return value.map(decodeMovement);
}
/** Convierte el texto decimal a céntimos enteros, sin multiplicación decimal de punto flotante. */
export function toCents(input: string): number | undefined {
  const match = /^\d+(?:\.\d{1,2})?/.exec(input);
  if (match?.[0] !== input) return undefined;
  const [whole = '', fraction = ''] = input.split('.');
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  return Number.isSafeInteger(cents) && cents > 0 && cents <= 100000000 ? cents : undefined;
}
