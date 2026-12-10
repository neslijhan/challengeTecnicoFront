/** Proyección local para el detalle de Cuentas, independiente del modelo de la aplicación React. */
export interface AccountMovement {
  readonly id: string;
  readonly accountId: string;
  readonly description: string;
  readonly amount: number;
}

function decodeAccountMovement(value: unknown): AccountMovement {
  if (
    typeof value !== 'object' ||
    value === null ||
    !('id' in value) ||
    typeof value.id !== 'string' ||
    !('accountId' in value) ||
    typeof value.accountId !== 'string' ||
    !('description' in value) ||
    typeof value.description !== 'string' ||
    !('amount' in value) ||
    typeof value.amount !== 'number' ||
    !Number.isSafeInteger(value.amount) ||
    value.amount <= 0
  )
    throw new Error('Movimiento de cuenta inválido');
  return {
    id: value.id,
    accountId: value.accountId,
    description: value.description,
    amount: value.amount,
  };
}

/** Valida los campos que necesita esta pantalla antes de incorporarlos a su estado. */
export function decodeAccountMovements(value: unknown): AccountMovement[] {
  if (!Array.isArray(value)) throw new Error('Lista de movimientos inválida');
  return value.map(decodeAccountMovement);
}
