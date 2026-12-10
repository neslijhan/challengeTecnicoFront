// RFC 9110, sección 5.6.2: un nombre HTTP usa caracteres de token, sin espacios ni dos puntos.
const INVALID_HEADER_NAME_CHARACTERS = /[^!#$%&'*+\-.^_`|~0-9A-Za-z]/;
// Los valores admiten tabulación, ASCII visible y bytes Latin-1; excluyen los demás controles.
const INVALID_HEADER_VALUE_CHARACTERS = /[^\t\x20-\x7e\x80-\xff]/;

/** Rechaza nombres vacíos y cualquier carácter inválido, incluso al final de la cadena. */
export function isValidHeaderName(value: unknown): value is string {
  return (
    typeof value === 'string' && value.length > 0 && !INVALID_HEADER_NAME_CHARACTERS.test(value)
  );
}

/** Permite un valor vacío, pero impide controles como CR/LF que podrían inyectar otro header. */
export function isValidHeaderValue(value: unknown): value is string {
  return typeof value === 'string' && !INVALID_HEADER_VALUE_CHARACTERS.test(value);
}
