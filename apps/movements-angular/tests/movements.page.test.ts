// @vitest-environment jsdom
import '@angular/compiler';
import {
  EnvironmentInjector,
  Injector,
  createEnvironmentInjector,
  runInInjectionContext,
} from '@angular/core';
import { describe, expect, it, vi } from 'vitest';
import {
  createHttpClient,
  HttpError,
  type HttpTransport,
  type TransportResponse,
} from '@neslijhan/http-sdk';
import {
  DEMO_SESSION,
  MOVEMENTS_HTTP,
  PRODUCTS_HTTP,
  providePromiseApis,
} from '../src/promise-http.providers';
import { createDemoSession } from '../src/demo-session';
import { sessionMiddleware } from '../src/session.middleware';
import { MovementsPage } from '../src/app/movements/movements.page';

describe('página Angular de movimientos con promesas', () => {
  it('descarta el rechazo de solo lectura al restaurar sesión y permite registrar después', async () => {
    const account = { id: 'a1', name: 'Cuenta ficticia', number: '•••• 1042' };
    const movement = {
      id: 'm-new',
      accountId: 'a1',
      amount: 100,
      type: 'DEPOSIT',
      description: 'Registro ficticio',
      createdAt: '2026-01-01T00:00:00Z',
    };
    const transport = vi.fn<HttpTransport>(async (request) => {
      if (request.method === 'POST') {
        const denied = request.headers['authorization'] === 'Bearer demo-readonly-token';
        return {
          status: denied ? 403 : 201,
          headers: {},
          body: JSON.stringify(denied ? { code: 'OPERATION_FORBIDDEN' } : movement),
        };
      }
      return {
        status: 200,
        headers: {},
        body: JSON.stringify(request.url.includes('/accounts') ? [account] : []),
      };
    });
    const configuration = { baseURL: 'https://example.test', transport };
    const scope = createEnvironmentInjector(
      [providePromiseApis({ products: configuration, movements: configuration })],
      Injector.NULL as EnvironmentInjector,
    );
    try {
      const page = runInInjectionContext(scope, () => new MovementsPage());
      page.selectSession('readonly');
      await vi.waitFor(() => expect(page.canRegister()).toBe(true));
      page.form.setValue({
        accountId: 'a1',
        amount: '1.00',
        type: 'DEPOSIT',
        description: 'Registro ficticio',
      });
      await page.submit();
      expect(page.create.error()?.title).toBe('Tu sesión es de solo lectura');
      expect(page.form.controls.amount.value).toBe('1.00');
      page.selectSession('valid');
      expect(page.session.mode()).toBe('valid');
      expect(page.create.status()).toBe('idle');
      expect(page.create.failure()).toBeUndefined();
      expect(page.create.error()).toBeUndefined();
      await vi.waitFor(() => expect(page.canRegister()).toBe(true));
      await page.submit();
      expect(page.create.status()).toBe('success');
      expect(transport.mock.calls.filter(([request]) => request.method === 'POST')).toHaveLength(2);
    } finally {
      scope.destroy();
    }
  });

  it('restaura el foco al cerrar explícitamente y no lo mueve durante una recarga del historial', () => {
    const transport: HttpTransport = async (request) => ({
      status: 200,
      headers: {},
      body: request.url.includes('/accounts')
        ? '[{"id":"a1","name":"Demo","number":"1042"}]'
        : '[]',
    });
    const configuration = { baseURL: 'https://example.test', transport };
    const scope = createEnvironmentInjector(
      [providePromiseApis({ products: configuration, movements: configuration })],
      Injector.NULL as EnvironmentInjector,
    );
    const opener = document.createElement('button');
    const close = document.createElement('button');
    const toolbar = document.createElement('button');
    document.body.append(opener, close, toolbar);
    try {
      const page = runInInjectionContext(scope, () => new MovementsPage());
      page.showDetail('m1', opener);
      page.showDetail('m1');
      close.focus();
      page.closeDetail();
      expect(document.activeElement).toBe(opener);
      expect(page.selectedMovementId()).toBeUndefined();
      page.showDetail('m1', opener);
      toolbar.focus();
      page.loadList();
      expect(document.activeElement).toBe(toolbar);
      page.closeDetail();
      expect(document.activeElement).toBe(toolbar);
    } finally {
      scope.destroy();
      opener.remove();
      close.remove();
      toolbar.remove();
    }
  });

  it('bloquea doble envío síncrono, conserva céntimos exactos y refresca después de éxito', async () => {
    let completePost: ((value: TransportResponse) => void) | undefined;
    const account = { id: 'a1', name: 'Cuenta ficticia', number: '0001' };
    const movement = {
      id: 'm-new',
      accountId: 'a1',
      amount: 1029,
      type: 'DEPOSIT',
      description: 'Registro ficticio',
      createdAt: '2026-01-01T00:00:00Z',
    };
    const transport = vi.fn<HttpTransport>().mockImplementation(async (request) => {
      if (request.method === 'POST')
        return new Promise((resolve) => {
          completePost = resolve;
        });
      return {
        status: 200,
        headers: {},
        body: JSON.stringify(request.url.includes('/accounts') ? [account] : []),
      };
    });
    const products = createHttpClient({
      baseURL: 'https://localhost:3443/api/products/v1',
      transport,
    });
    const movements = createHttpClient({
      baseURL: 'https://localhost:3443/api/movements/v1',
      transport,
    });
    const scope = createEnvironmentInjector(
      [
        { provide: PRODUCTS_HTTP, useValue: products },
        { provide: MOVEMENTS_HTTP, useValue: movements },
        { provide: DEMO_SESSION, useFactory: createDemoSession },
      ],
      Injector.NULL as EnvironmentInjector,
    );
    try {
      const page = runInInjectionContext(scope, () => new MovementsPage());
      await vi.waitFor(() => expect(page.canRegister()).toBe(true));
      page.form.setValue({ accountId: 'a1', amount: '0', type: 'DEPOSIT', description: '   ' });
      await page.submit();
      expect(page.form.controls.amount.touched).toBe(true);
      expect(page.form.controls.description.touched).toBe(true);
      expect(transport.mock.calls.filter(([request]) => request.method === 'POST')).toHaveLength(0);
      page.form.setValue({
        accountId: 'a1',
        amount: '10.29',
        type: 'DEPOSIT',
        description: 'Registro ficticio',
      });
      const pending = page.submit();
      const duplicate = page.submit();
      expect(page.submitting()).toBe(true);
      await vi.waitFor(() => expect(completePost).toBeDefined());
      expect(transport.mock.calls.filter(([request]) => request.method === 'POST')).toHaveLength(1);
      const post = transport.mock.calls.find(([request]) => request.method === 'POST')![0];
      expect(JSON.parse(post.body ?? '{}')).toEqual({
        accountId: 'a1',
        amount: 1029,
        type: 'DEPOSIT',
        description: 'Registro ficticio',
      });
      completePost!({ status: 201, headers: {}, body: JSON.stringify(movement) });
      await Promise.all([pending, duplicate]);
      expect(page.submitting()).toBe(false);
      expect(page.create.data()?.id).toBe('m-new');
      expect(page.form.getRawValue()).toEqual({
        accountId: 'a1',
        amount: '',
        type: 'DEPOSIT',
        description: '',
      });
      expect(page.form.touched).toBe(false);
      await vi.waitFor(() =>
        expect(
          transport.mock.calls.filter(
            ([request]) => request.method === 'GET' && request.url.includes('/movements'),
          ),
        ).toHaveLength(2),
      );
    } finally {
      scope.destroy();
      products.dispose();
      movements.dispose();
    }
  });

  it.each(['scenario', 'session', 'pagination'] as const)(
    'descarta el detalle anterior al cambiar %s',
    async (change) => {
      const account = { id: 'a1', name: 'Cuenta ficticia', number: '•••• 0001' };
      const movement = {
        id: 'm1',
        accountId: 'a1',
        amount: 100,
        type: 'DEPOSIT',
        description: 'Detalle ficticio',
        createdAt: '2026-01-01T00:00:00Z',
      };
      const transport: HttpTransport = async (request) => {
        const path = new URL(request.url).pathname;
        return {
          status: 200,
          headers: {},
          body: JSON.stringify(
            path.endsWith('/accounts')
              ? [account]
              : path.endsWith('/movements')
                ? [movement]
                : movement,
          ),
        };
      };
      const client = createHttpClient({ baseURL: 'https://localhost:3443', transport });
      const scope = createEnvironmentInjector(
        [
          { provide: PRODUCTS_HTTP, useValue: client },
          { provide: MOVEMENTS_HTTP, useValue: client },
          { provide: DEMO_SESSION, useFactory: createDemoSession },
        ],
        Injector.NULL as EnvironmentInjector,
      );
      try {
        const page = runInInjectionContext(scope, () => new MovementsPage());
        await vi.waitFor(() => expect(page.accounts.status()).toBe('success'));
        page.showDetail('m1');
        await vi.waitFor(() => expect(page.detail.status()).toBe('success'));
        expect(page.detailAccount()).toEqual(account);
        if (change === 'scenario') page.updateQuery({ scenario: 'malformed' });
        if (change === 'session') page.selectSession('expired');
        if (change === 'pagination') page.changePage(1);
        expect(page.detail.data()).toBeUndefined();
        expect(page.detail.status()).toBe('idle');
        expect(page.selectedMovementId()).toBeUndefined();
        expect(page.detailAccount()).toBeUndefined();
      } finally {
        scope.destroy();
        client.dispose();
      }
    },
  );

  it('agrupa dos respuestas 401 en el aviso funcional sin ocultar errores diferentes', async () => {
    const session = createDemoSession();
    const client = createHttpClient({
      baseURL: 'https://localhost:3443',
      middleware: [sessionMiddleware(session.token, session.unauthorized)],
      transport: async () => ({
        status: 401,
        headers: {},
        body: JSON.stringify({ code: 'SESSION_EXPIRED' }),
      }),
    });
    const scope = createEnvironmentInjector(
      [
        { provide: PRODUCTS_HTTP, useValue: client },
        { provide: MOVEMENTS_HTTP, useValue: client },
        { provide: DEMO_SESSION, useValue: session },
      ],
      Injector.NULL as EnvironmentInjector,
    );
    try {
      const page = runInInjectionContext(scope, () => new MovementsPage());
      await vi.waitFor(() => expect(page.list.status()).toBe('error'));
      await vi.waitFor(() => expect(page.accounts.status()).toBe('error'));
      // La respuesta del backend decide el título incluso si el selector todavía indica válida.
      expect(session.mode()).toBe('valid');
      expect(page.sessionError()?.title).toBe('Tu sesión expiró');
      expect(page.showOperationError(page.list.failure())).toBe(false);
      expect(page.showOperationError(page.accounts.failure())).toBe(false);
      expect(page.showOperationError(new HttpError('SDK_HTTP_FAILURE', { status: 503 }))).toBe(
        true,
      );
    } finally {
      scope.destroy();
      client.dispose();
    }
  });
});
