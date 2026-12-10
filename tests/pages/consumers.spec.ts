import { expect, test, type Page } from '@playwright/test';
const forbiddenRequests = new WeakMap<Page, string[]>();

// Ninguna consulta de negocio debe escapar de la simulación del build publicado.
test.beforeEach(async ({ page }) => {
  const forbidden: string[] = [];
  forbiddenRequests.set(page, forbidden);
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (
      url.hostname === 'localhost' ||
      ['3001', '3443'].includes(url.port) ||
      url.pathname.startsWith('/api/')
    )
      forbidden.push(request.url());
  });
});

test.afterEach(async ({ page }) => {
  expect(forbiddenRequests.get(page)).toEqual([]);
});

test('Pages: landing, both consumers, hash detail reload and relative cross-links', async ({
  page,
}, testInfo) => {
  await page.goto('./');
  await page.getByRole('link', { name: 'Cuentas · Angular con observables' }).click();
  await expect(page.getByRole('heading', { name: 'Cuenta de ahorros' })).toBeVisible();
  const notice = page.getByRole('note');
  await expect(notice).toContainText('se reinician al recargar');
  const style = await notice.evaluate((element) => {
    const computed = getComputedStyle(element);
    return {
      display: computed.display,
      visibility: computed.visibility,
      fontSize: computed.fontSize,
    };
  });
  expect(style.display).not.toBe('none');
  expect(style.visibility).toBe('visible');
  expect(Number.parseFloat(style.fontSize)).toBeGreaterThanOrEqual(14);
  await page.getByRole('link', { name: 'Ver detalle' }).first().click();
  await expect(page).toHaveURL(/\/cuentas\/#\/a1$/);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Detalle de cuenta' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Abono de demostración' })).toBeVisible();
  await page.getByRole('link', { name: 'Movimientos · Angular ↗', exact: true }).click();
  await expect(page).toHaveURL(/\/movimientos\/$/);
  await expect(page.getByRole('heading', { name: 'Abono de demostración' })).toBeVisible();
  await page.getByRole('button', { name: 'Ver detalle de m1', exact: true }).click();
  await expect(
    page.getByRole('region', { name: 'Detalle del movimiento', exact: true }),
  ).toContainText('Cuenta de ahorros');
  await page.getByRole('link', { name: 'Cuentas · Angular ↗', exact: true }).click();
  await expect(page).toHaveURL(/\/cuentas\/$/);
  await expect(page.getByRole('heading', { name: 'Cuenta de ahorros' })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('pages-cuentas.png'), fullPage: true });
});

test('Pages: register locally, reset on reload and keep the mobile notice readable', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('movimientos/');
  await expect(page.getByRole('heading', { name: 'Abono de demostración' })).toBeVisible();
  await page.getByLabel('Importe en soles').fill('12.34');
  await page.getByLabel('Descripción', { exact: true }).fill('Registro público de demostración');
  await page.getByRole('button', { name: 'Registrar movimiento', exact: true }).click();
  await expect(page.getByText(/Movimiento m\d+ registrado\./)).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Registro público de demostración' }),
  ).toBeVisible();
  const dimensions = await page.getByRole('note').evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      width: element.getBoundingClientRect().width,
      fontSize: Number.parseFloat(style.fontSize),
      overflowing: document.documentElement.scrollWidth > innerWidth,
    };
  });
  expect(dimensions.width).toBeGreaterThan(100);
  expect(dimensions.fontSize).toBeGreaterThanOrEqual(14);
  expect(dimensions.overflowing).toBe(false);
  await page.screenshot({
    path: testInfo.outputPath('pages-movimientos-mobile.png'),
    fullPage: true,
  });
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Abono de demostración' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Registro público de demostración' })).toHaveCount(
    0,
  );
});

test('Pages: middleware session, read-only POST, cancellation, timeout and invalid responses', async ({
  page,
}) => {
  await page.goto('movimientos/');
  await expect(page.getByRole('heading', { name: 'Abono de demostración' })).toBeVisible();
  await page.getByLabel('Sesión simulada').selectOption('expired');
  await expect(page.getByRole('heading', { name: 'Tu sesión expiró', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Restaurar sesión', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Abono de demostración' })).toBeVisible();
  await page.getByLabel('Sesión simulada').selectOption('readonly');
  await expect(page.getByRole('heading', { name: 'Abono de demostración' })).toBeVisible();
  await page.getByLabel('Importe en soles').fill('1.00');
  await page.getByLabel('Descripción', { exact: true }).fill('No debe registrarse');
  await page.getByRole('button', { name: 'Registrar movimiento', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Tu sesión es de solo lectura', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Restaurar sesión', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Abono de demostración' })).toBeVisible();
  await page.getByRole('combobox', { name: 'Escenario', exact: true }).selectOption('slow');
  await expect(page.getByText('Cargando movimientos…', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Cancelar consulta', exact: true }).click();
  await expect(page.getByText('Consulta cancelada.', { exact: true })).toBeVisible();
  await page.getByLabel('Tiempo máximo').selectOption('50');
  await expect(page.getByText(/SDK_REQUEST_TIMEOUT/)).toBeVisible();
  await page.getByLabel('Tiempo máximo').selectOption('5000');
  await page.getByRole('combobox', { name: 'Escenario', exact: true }).selectOption('malformed');
  await expect(page.getByText(/SDK_RESPONSE_INVALID/)).toBeVisible();
  await page.getByRole('combobox', { name: 'Escenario', exact: true }).selectOption('error');
  await expect(page.getByText(/DEMO_UNAVAILABLE/)).toBeVisible();
  await page.getByRole('combobox', { name: 'Escenario', exact: true }).selectOption('normal');
  await expect(page.getByRole('heading', { name: 'Abono de demostración' })).toBeVisible();
  await expect(page.getByText('Solicitudes activas: 0')).toBeVisible();
});
