import { expect, test } from '@playwright/test';
import { angularURL } from './demo-urls';
test('accounts: list, detail, slow, error recovery and empty', async ({ page }) => {
  const listRequest = page.waitForRequest(
    (request) =>
      new URL(request.url()).pathname === '/api/products/v1/accounts' && request.method() === 'GET',
  );
  await page.goto(angularURL);
  const listId = await (await listRequest).headerValue('x-correlation-id');
  expect(listId).toHaveLength(36);
  await expect(page.getByRole('heading', { name: 'Cuenta de ahorros' })).toBeVisible();
  const detailRequest = page.waitForRequest(
    (request) =>
      new URL(request.url()).pathname === '/api/products/v1/accounts/a1' &&
      request.method() === 'GET',
  );
  await page.getByRole('link', { name: 'Ver detalle' }).first().click();
  const detailId = await (await detailRequest).headerValue('x-correlation-id');
  expect(detailId).toHaveLength(36);
  expect(detailId).not.toBe(listId);
  await expect(page.getByRole('heading', { name: 'Detalle de cuenta' })).toBeVisible();
  await expect(page.getByText('•••• 1042')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Abono de demostración' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Retiro de demostración' })).toHaveCount(0);
  await page.getByRole('link', { name: 'Volver a cuentas' }).click();
  await page.getByRole('combobox', { name: /^Escenario/ }).selectOption('slow');
  await expect(page.getByRole('status')).toHaveText('Cargando cuentas…');
  await expect(page.getByRole('heading', { name: 'Cuenta de ahorros' })).toBeVisible();
  await page.getByRole('combobox', { name: /^Escenario/ }).selectOption('error');
  await expect(page.getByRole('alert')).toContainText('503');
  await page.getByRole('button', { name: 'Reintentar' }).click();
  await expect(page.getByRole('heading', { name: 'Cuenta de ahorros' })).toBeVisible();
  await page.getByRole('combobox', { name: /^Escenario/ }).selectOption('empty');
  await expect(page.getByText('No hay cuentas disponibles.')).toBeVisible();
});

test('accounts: selects both API bases and links only Angular consumers', async ({
  page,
}, testInfo) => {
  const paths: string[] = [];
  page.on('request', (request) => paths.push(new URL(request.url()).pathname));
  await page.goto(angularURL);
  await page.getByRole('link', { name: 'Ver detalle' }).first().click();
  await expect(page.getByRole('heading', { name: 'Abono de demostración' })).toBeVisible();
  expect(paths).toContain('/api/products/v1/accounts');
  expect(paths).toContain('/api/movements/v1/movements');
  const accountStyles = await page
    .locator('.card')
    .first()
    .evaluate((element) => {
      const computed = getComputedStyle(element);
      return {
        display: computed.display,
        visibility: computed.visibility,
        fontSize: computed.fontSize,
      };
    });
  expect(accountStyles.display).not.toBe('none');
  expect(accountStyles.visibility).toBe('visible');
  expect(Number.parseFloat(accountStyles.fontSize)).toBeGreaterThanOrEqual(14);
  await page.screenshot({ path: testInfo.outputPath('angular-two-apis.png'), fullPage: true });
  await expect(page.getByRole('link', { name: /Movimientos · Angular/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /React/ })).toHaveCount(0);
});

test('accounts: changing scenario cancels the previous request', async ({ page }) => {
  await page.goto(angularURL);
  await expect(page.getByRole('heading', { name: 'Cuenta de ahorros' })).toBeVisible();
  const started = page.waitForRequest((request) => request.url().includes('scenario=slow'));
  await page.getByRole('combobox', { name: /^Escenario/ }).selectOption('slow');
  await started;
  const cancelled = page.waitForEvent('requestfailed', {
    predicate: (request) => request.url().includes('scenario=slow'),
  });
  await page.getByRole('combobox', { name: /^Escenario/ }).selectOption('empty');
  await cancelled;
  await expect(page.getByText('No hay cuentas disponibles.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Cuenta de ahorros' })).toHaveCount(0);
});

test('accounts: leaving the route unsubscribes the Observable and returning starts fresh work', async ({
  page,
}) => {
  await page.goto(angularURL);
  await expect(page.getByRole('heading', { name: 'Cuenta de ahorros' })).toBeVisible();
  const started = page.waitForRequest((request) => request.url().includes('scenario=slow'));
  await page.getByRole('combobox', { name: /^Escenario/ }).selectOption('slow');
  await started;
  const cancelled = page.waitForEvent('requestfailed', {
    predicate: (request) => request.url().includes('scenario=slow'),
  });
  await page.evaluate(() => {
    history.pushState({}, '', '/a1');
    dispatchEvent(new PopStateEvent('popstate'));
  });
  await cancelled;
  await expect(page.getByRole('heading', { name: 'Detalle de cuenta' })).toBeVisible();
  await expect(page.getByText('•••• 1042')).toBeVisible();
  await page.getByRole('link', { name: 'Volver a cuentas' }).click();
  await expect(page.getByRole('heading', { name: 'Cuenta de ahorros' })).toBeVisible();
});
