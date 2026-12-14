import { expect, type Page } from '@playwright/test';

/** Errores de la página: excepciones y `console.error`, salvo el 401 de "aún no hay sesión". */
export function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    if (message.text().includes('status of 401')) return;
    errors.push(`console: ${message.text()}`);
  });
  return errors;
}

/** Nada debe ser más ancho que la pantalla: en el móvil eso obliga a hacer zoom. */
export async function expectFitsScreen(page: Page, where: string): Promise<void> {
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(scrollWidth, `${where}: la página desborda en horizontal`).toBeLessThanOrEqual(
    clientWidth,
  );
}

/** Entra con el login de desarrollo y espera a la lista de campañas. */
export async function devLogin(page: Page, name: string): Promise<void> {
  await page.goto('/login');
  await page.getByRole('textbox', { name: 'Nombre' }).fill(name);
  await page.getByRole('button', { name: 'Entrar en modo desarrollo' }).click();
  await expect(page.getByRole('heading', { name: 'Tus campañas' })).toBeVisible();
}

/** Las listas y el Caos: panel lateral en el ordenador, hoja en el móvil. */
export async function openLists(page: Page): Promise<void> {
  const sheetButton = page.getByRole('button', { name: 'Caos y listas' });
  if (await sheetButton.isVisible()) await sheetButton.click();
}
