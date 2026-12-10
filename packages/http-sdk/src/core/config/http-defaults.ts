/** Política interna: diez segundos por defecto, sin trasladar el timeout al transporte. */
export const DEFAULT_TIMEOUT_MS = 10_000;
/** Máximo de un temporizador de 32 bits; valores mayores pueden desbordarse en ejecución. */
export const MAX_TIMEOUT_MS = 2_147_483_647;
