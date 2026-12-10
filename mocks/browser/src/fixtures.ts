// Datos públicos de demostración; cada transporte recibe su propia copia mutable.
export const accounts = [
  { id: 'a1', name: 'Cuenta de ahorros', currency: 'PEN', balance: 125050, number: '•••• 1042' },
  { id: 'a2', name: 'Cuenta de gastos', currency: 'PEN', balance: 87000, number: '•••• 2086' },
];
export const initialMovements = [
  {
    id: 'm1',
    accountId: 'a1',
    amount: 15000,
    type: 'DEPOSIT',
    description: 'Abono de demostración',
    createdAt: '2026-12-01T14:00:00.000Z',
  },
  {
    id: 'm2',
    accountId: 'a2',
    amount: 4500,
    type: 'WITHDRAWAL',
    description: 'Retiro de demostración',
    createdAt: '2026-12-02T16:00:00.000Z',
  },
];
export type Movement = (typeof initialMovements)[number];
