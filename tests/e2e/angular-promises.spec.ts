import { expect, test } from '@playwright/test';
import { promiseURL } from './demo-urls';

// Únicamente esta demo usa un certificado autofirmado local. Fetch sigue validando TLS en uso real.
test.use({ ignoreHTTPSErrors: true });

test('Angular promises: HTTPS middleware, detail, registration and pagination without duplicate POST', async ({
  page,
}, testInfo) => {
  const response = page.waitForResponse(
    (item) =>
      new URL(item.url()).pathname === '/api/movements/v1/movements' &&
      item.request().method() === 'GET',
  );
  await page.goto(promiseURL);
  await expect(page.getByRole('link', { name: /Cuentas · Angular/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /React/ })).toHaveCount(0);
  const received = await response;
  expect(new URL(received.url()).protocol).toBe('https:');
  const requestId = await received.request().headerValue('x-correlation-id');
  expect(requestId).toHaveLength(36);
  expect(await received.headerValue('x-correlation-id')).toBe(requestId);
  await expect(page.getByRole('heading', { name: 'Abono de demostración' })).toBeVisible();
  await expect(
    page.getByRole('combobox', { name: 'Cuenta', exact: true }).locator('option'),
  ).toHaveCount(2);
  await expect(page.getByRole('heading', { name: 'Retiro de demostración' })).toBeVisible();
  await expect(page.getByLabel('Filtros del historial')).toHaveCount(0);
  const detail = page.getByRole('region', { name: 'Detalle del movimiento', exact: true });
  await expect(detail).toHaveCount(0);
  await page.getByRole('button', { name: 'Ver detalle de m1', exact: true }).click();
  await expect(detail).toContainText('Cuenta de ahorros');
  await expect(detail).toContainText('•••• 1042');
  await expect(detail.locator('dl')).toContainText('m1');
  await page.getByRole('button', { name: 'Cerrar detalle', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(detail).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Ver detalle de m1', exact: true })).toBeFocused();
  let posts = 0;
  page.on('request', (request) => {
    if (request.method() === 'POST') posts++;
  });
  await page.getByLabel('Importe en soles').fill('12.34');
  await page.getByLabel('Descripción', { exact: true }).fill('Registro Angular HTTPS');
  // Dos envíos inmediatos verifican la guarda síncrona además del botón deshabilitado.
  await page.locator('form').evaluate((form: HTMLFormElement) => {
    form.requestSubmit();
    form.requestSubmit();
  });
  await expect(page.getByText(/Movimiento m\d+ registrado\./)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Registro Angular HTTPS' })).toBeVisible();
  expect(posts).toBe(1);
  await page.getByRole('button', { name: 'Siguiente', exact: true }).click();
  await expect(page.getByText('No hay movimientos disponibles.', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Anterior', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Registro Angular HTTPS' })).toBeVisible();
  await expect(page.getByText('Solicitudes activas: 0')).toBeVisible();
  await page.getByRole('button', { name: 'Ver detalle de m2', exact: true }).click();
  await expect(detail).toContainText('Cuenta de gastos');
  await expect(detail).toContainText('•••• 2086');
  await expect(detail.locator('.detail-amount')).toContainText('−');
  const styles = await page
    .locator('.card')
    .first()
    .evaluate((element) => {
      const style = getComputedStyle(element);
      return { display: style.display, visibility: style.visibility, fontSize: style.fontSize };
    });
  expect(styles.display).not.toBe('none');
  expect(styles.visibility).toBe('visible');
  expect(Number.parseFloat(styles.fontSize)).toBeGreaterThanOrEqual(14);
  await page.screenshot({
    path: testInfo.outputPath('angular-promises-https.png'),
    fullPage: true,
  });
});

test('Angular promises: expired or missing session and dynamic restoration through middleware', async ({
  page,
}) => {
  await page.goto(promiseURL);
  await expect(page.getByRole('heading', { name: 'Abono de demostración' })).toBeVisible();
  await page.getByLabel('Sesión simulada').selectOption('expired');
  await expect(page.getByRole('heading', { name: 'Tu sesión expiró', exact: true })).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(1);
  await expect(page.getByRole('alert')).toContainText('Restaura la sesión');
  await page.getByText('Información técnica', { exact: true }).click();
  await expect(page.getByText(/SESSION_EXPIRED/)).toBeVisible();
  await page.getByRole('button', { name: 'Restaurar sesión', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Abono de demostración' })).toBeVisible();
  await page.getByLabel('Sesión simulada').selectOption('anonymous');
  await expect(
    page.getByRole('heading', { name: 'Necesitas una sesión válida', exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(1);
  await page.getByText('Información técnica', { exact: true }).click();
  await expect(page.getByText(/AUTH_REQUIRED/)).toBeVisible();
  await page.getByRole('button', { name: 'Restaurar sesión', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Abono de demostración' })).toBeVisible();
});

test('Angular promises: read-only session allows GET and rejects POST with 403', async ({
  page,
}) => {
  await page.goto(promiseURL);
  await page.getByLabel('Sesión simulada').selectOption('readonly');
  await expect(page.getByRole('heading', { name: 'Abono de demostración' })).toBeVisible();
  await page.getByLabel('Importe en soles').fill('5.00');
  await page.getByLabel('Descripción', { exact: true }).fill('Registro prohibido Angular');
  const response = page.waitForResponse((item) => item.request().method() === 'POST');
  await page.getByRole('button', { name: 'Registrar movimiento', exact: true }).click();
  expect((await response).status()).toBe(403);
  await expect(
    page.getByRole('heading', { name: 'Tu sesión es de solo lectura', exact: true }),
  ).toBeVisible();
  await expect(page.getByText(/OPERATION_FORBIDDEN/)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Registro prohibido Angular' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Restaurar sesión', exact: true }).click();
  await expect(page.getByLabel('Sesión simulada')).toHaveValue('valid');
  await expect(
    page.getByRole('heading', { name: 'Tu sesión es de solo lectura', exact: true }),
  ).toHaveCount(0);
});

test('Angular promises: cancellation, timeout and invalid data release loading and allow recovery', async ({
  page,
}) => {
  await page.goto(promiseURL);
  await expect(page.getByRole('heading', { name: 'Abono de demostración' })).toBeVisible();
  const started = page.waitForRequest((item) => item.url().includes('scenario=slow'));
  await page.getByRole('combobox', { name: 'Escenario', exact: true }).selectOption('slow');
  await started;
  const aborted = page.waitForEvent('requestfailed', {
    predicate: (item) => item.url().includes('scenario=slow'),
  });
  await page.getByRole('button', { name: 'Cancelar consulta', exact: true }).click();
  await aborted;
  await expect(page.getByText('Consulta cancelada.', { exact: true })).toBeVisible();
  await expect(page.getByText('Solicitudes activas: 0')).toBeVisible();
  await page.getByLabel('Tiempo máximo').selectOption('50');
  await expect(page.getByText(/SDK_REQUEST_TIMEOUT/)).toBeVisible();
  await page.getByLabel('Tiempo máximo').selectOption('5000');
  await page.getByRole('combobox', { name: 'Escenario', exact: true }).selectOption('normal');
  await page.getByRole('button', { name: 'Ver detalle de m1', exact: true }).click();
  const detail = page.getByRole('region', { name: 'Detalle del movimiento', exact: true });
  await expect(detail).toContainText('Abono de demostración');
  await page.getByRole('combobox', { name: 'Escenario', exact: true }).selectOption('malformed');
  await expect(page.getByText(/SDK_RESPONSE_INVALID/)).toBeVisible();
  await expect(detail).toHaveCount(0);
  await expect(page.getByRole('note')).toContainText('probar la validación');
  await page.getByRole('combobox', { name: 'Escenario', exact: true }).selectOption('error');
  await expect(page.getByText(/DEMO_UNAVAILABLE/)).toBeVisible();
  await page.getByRole('combobox', { name: 'Escenario', exact: true }).selectOption('normal');
  await expect(page.getByRole('heading', { name: 'Abono de demostración' })).toBeVisible();
  await expect(page.getByText('Solicitudes activas: 0')).toBeVisible();
});

test('Angular promises: retries a failed network request explicitly', async ({ page }) => {
  await page.route('**/api/movements/v1/movements?**', (route) => route.abort());
  await page.goto(promiseURL);
  await expect(page.getByText(/SDK_NETWORK_FAILURE/)).toBeVisible();
  await page.unroute('**/api/movements/v1/movements?**');
  await page.getByRole('button', { name: 'Reintentar consulta', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Abono de demostración' })).toBeVisible();
});

test('Angular reactive form: field errors block POST and clear when corrected', async ({
  page,
}) => {
  await page.goto(promiseURL);
  const submit = page.getByRole('button', { name: 'Registrar movimiento', exact: true });
  await expect(submit).toBeEnabled();
  let posts = 0;
  page.on('request', (request) => {
    if (request.method() === 'POST') posts++;
  });
  await submit.click();
  await expect(page.locator('#amount-error')).toBeVisible();
  await expect(page.locator('#description-error')).toBeVisible();
  await expect(page.getByLabel('Importe en soles')).toHaveAttribute('aria-invalid', 'true');
  expect(posts).toBe(0);
  await page.getByLabel('Importe en soles').fill('0');
  await page.getByLabel('Descripción', { exact: true }).fill('   ');
  await submit.click();
  expect(posts).toBe(0);
  await page.getByLabel('Importe en soles').fill('12.34');
  await page.getByLabel('Descripción', { exact: true }).fill('Registro reactivo');
  await expect(page.locator('#amount-error')).toHaveCount(0);
  await expect(page.locator('#description-error')).toHaveCount(0);
  await submit.click();
  await expect(page.getByText(/Movimiento m\d+ registrado\./)).toBeVisible();
  expect(posts).toBe(1);
  await expect(page.getByLabel('Importe en soles')).toHaveValue('');
  await expect(page.getByLabel('Descripción', { exact: true })).toHaveValue('');
  await expect(page.locator('#amount-error')).toHaveCount(0);
  await expect(page.locator('#description-error')).toHaveCount(0);
});
