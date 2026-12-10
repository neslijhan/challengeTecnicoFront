import '@angular/compiler';
import { describe, expect, it, vi } from 'vitest';
import { createHttpClient, isHttpError, type HttpTransport } from '@frontend-platform/http-sdk';
import { createDemoSession } from '../src/demo-session';
import { sessionMiddleware } from '../src/session.middleware';

describe('middleware de sesión y correlación de la app', () => {
  it('lee la sesión por solicitud, conserva headers y genera correlaciones independientes', async () => {
    const session = createDemoSession();
    const transport = vi
      .fn<HttpTransport>()
      .mockResolvedValue({ status: 200, headers: {}, body: '[]' });
    const headers = { 'x-channel': 'demo' };
    const client = createHttpClient({
      baseURL: 'https://localhost:3443',
      headers,
      transport,
      middleware: [sessionMiddleware(session.token, session.unauthorized)],
    });
    try {
      await client.get('/first');
      session.select('expired');
      await client.get('/second');
      session.select('anonymous');
      await client.get('/third');
      const sent = transport.mock.calls.map(([request]) => request.headers);
      expect(sent.map((value) => value['authorization'])).toEqual([
        'Bearer demo-valid-token',
        'Bearer demo-expired-token',
        undefined,
      ]);
      expect(sent.every((value) => value['x-channel'] === 'demo')).toBe(true);
      const ids = sent.map((value) => value['x-correlation-id']);
      expect(ids.every((id) => typeof id === 'string' && id.length === 36)).toBe(true);
      expect(new Set(ids).size).toBe(3);
      expect(headers).toEqual({ 'x-channel': 'demo' });
      expect(transport).toHaveBeenCalledTimes(3);
    } finally {
      client.dispose();
    }
  });

  it('observa 401 antes de la clasificación SDK y no reintenta POST ni refresca sesión', async () => {
    const session = createDemoSession();
    session.select('expired');
    const transport = vi.fn<HttpTransport>().mockResolvedValue({
      status: 401,
      headers: {},
      body: JSON.stringify({ code: 'SESSION_EXPIRED' }),
    });
    const client = createHttpClient({
      baseURL: 'https://localhost:3443',
      transport,
      middleware: [sessionMiddleware(session.token, session.unauthorized)],
    });
    try {
      const error: unknown = await client.post('/movements', {}).catch((value: unknown) => value);
      expect(isHttpError(error) && error.details.status).toBe(401);
      expect(transport).toHaveBeenCalledOnce();
      expect(session.mode()).toBe('expired');
      expect(session.notice()?.message).toContain('Restaura');
      expect(session.notice()?.title).toBe('Tu sesión expiró');
      session.select('valid');
      expect(session.notice()).toBeUndefined();
    } finally {
      client.dispose();
    }
  });

  it('conserva 403 como error SDK sin marcar la sesión como expirada', async () => {
    const session = createDemoSession();
    session.select('readonly');
    const transport = vi.fn<HttpTransport>().mockResolvedValue({
      status: 403,
      headers: {},
      body: JSON.stringify({ code: 'OPERATION_FORBIDDEN' }),
    });
    const client = createHttpClient({
      baseURL: 'https://localhost:3443',
      transport,
      middleware: [sessionMiddleware(session.token, session.unauthorized)],
    });
    try {
      const error: unknown = await client.post('/movements', {}).catch((value: unknown) => value);
      expect(isHttpError(error) && error.details.status).toBe(403);
      expect(transport).toHaveBeenCalledOnce();
      expect(session.notice()).toBeUndefined();
    } finally {
      client.dispose();
    }
  });
});
