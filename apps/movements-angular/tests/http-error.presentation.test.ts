import { describe, expect, it } from 'vitest';
import { HttpError, type SdkErrorCode } from '@frontend-platform/http-sdk';
import { ERROR_MESSAGES, presentHttpError } from '../src/http-error.presentation';

describe('mensajes de error del consumidor', () => {
  it('traduce el código del backend sin cambiar el error técnico del SDK', () => {
    const error = new HttpError('SDK_HTTP_FAILURE', { status: 401, code: 'SESSION_EXPIRED' });
    expect(presentHttpError(error)).toEqual({
      title: 'Tu sesión expiró',
      message: 'Restaura la sesión para volver a consultar o registrar movimientos.',
    });
    expect(error.sdkCode).toBe('SDK_HTTP_FAILURE');
    expect(error.details.code).toBe('SESSION_EXPIRED');
  });

  it('exige que el código conocido corresponda al estado HTTP', () => {
    expect(
      presentHttpError(
        new HttpError('SDK_HTTP_FAILURE', {
          status: 503,
          code: 'SESSION_EXPIRED',
        }),
      ),
    ).toEqual(ERROR_MESSAGES.UNAVAILABLE);
    expect(
      presentHttpError(
        new HttpError('SDK_HTTP_FAILURE', {
          status: 403,
          code: 'OPERATION_FORBIDDEN',
        }),
      ),
    ).toEqual(ERROR_MESSAGES.READ_ONLY);
  });

  it.each(['UNKNOWN_CODE', '__proto__', 'constructor'])('usa un mensaje seguro para %s', (code) => {
    expect(presentHttpError(new HttpError('SDK_HTTP_FAILURE', { status: 401, code }))).toEqual(
      ERROR_MESSAGES.SESSION_REQUIRED,
    );
  });

  it.each([
    ['SDK_NETWORK_FAILURE', ERROR_MESSAGES.NETWORK],
    ['SDK_REQUEST_TIMEOUT', ERROR_MESSAGES.TIMEOUT],
    ['SDK_RESPONSE_INVALID', ERROR_MESSAGES.INVALID_RESPONSE],
    ['SDK_RESPONSE_PARSE_FAILED', ERROR_MESSAGES.INVALID_RESPONSE],
  ] satisfies [SdkErrorCode, (typeof ERROR_MESSAGES)[keyof typeof ERROR_MESSAGES]][])(
    'presenta título y mensaje para %s',
    (code, expected) => {
      expect(presentHttpError(new HttpError(code))).toEqual(expected);
    },
  );

  it('no muestra textos arbitrarios de extensiones o mensajes HTTP', () => {
    const custom = new HttpError('unknown', 'Detalle privado del transporte');
    const http = new HttpError('http', 'Payload privado del servicio', { status: 500 });
    expect(presentHttpError(custom)).toEqual(ERROR_MESSAGES.DEFAULT);
    expect(presentHttpError(http)).toEqual(ERROR_MESSAGES.UNAVAILABLE);
    expect(JSON.stringify([presentHttpError(custom), presentHttpError(http)])).not.toContain(
      'privado',
    );
  });
});
