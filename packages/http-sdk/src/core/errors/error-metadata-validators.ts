// Política compartida por decodificación, serialización y recepción de errores.
// El alfabeto es una decisión de la propuesta, no un requisito de HTTP ni un contrato del banco.
const INVALID_IDENTIFIER_CHARACTERS = /[^a-zA-Z0-9._:-]/;

/** Exige texto no vacío y acotado; el patrón detecta caracteres inválidos en cualquier posición. */
function isMetadataIdentifier(value: unknown, maxLength: number): value is string {
  return (
    typeof value === 'string' &&
    value.length > 0 &&
    value.length <= maxLength &&
    !INVALID_IDENTIFIER_CHARACTERS.test(value)
  );
}

/** El código externo es metadata limitada a 64 caracteres, independiente de los códigos SDK_*. */
export function isValidBackendCode(value: unknown): value is string {
  return isMetadataIdentifier(value, 64);
}

/** Acota a 128 caracteres el identificador que permite correlacionar una solicitud. */
export function isValidCorrelationId(value: unknown): value is string {
  return isMetadataIdentifier(value, 128);
}

/** Solo admite números enteros del rango HTTP; no convierte strings ni acepta NaN o Infinity. */
export function isValidHttpStatus(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 100 && value <= 599;
}
