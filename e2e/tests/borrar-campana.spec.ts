/**
 * Archivar y eliminar una campaña desde su tarjeta en el inicio, sin entrar en ella.
 */
import { expect, test } from '@playwright/test';
import { devLogin, dismissPlayGuide, watchErrors } from './helpers.ts';

test('archivar y eliminar una campaña desde el inicio', async ({ page }) => {
  const errors = watchErrors(page);
  await devLogin(page, 'Rosa');

  await test.step('crear una campaña de prueba', async () => {
    await page.getByRole('link', { name: 'Nueva campaña' }).first().click();
    await page.getByRole('button', { name: 'Siguiente' }).click();
    await page.getByRole('textbox', { name: 'Título' }).fill('Campaña de Prueba');
    await page.getByRole('button', { name: 'Empezar ya con valores por defecto' }).click();
    await dismissPlayGuide(page);
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Campaña de Prueba' })).toBeVisible();
  });

  const menu = () => page.getByRole('button', { name: 'Acciones de «Campaña de Prueba»' });

  await test.step('archivarla la oculta y se puede recuperar', async () => {
    await menu().click();
    await page.getByRole('button', { name: 'Archivar campaña' }).click();
    await expect(page.getByText('Campaña archivada')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Campaña de Prueba' })).toBeHidden();
    await page.getByRole('checkbox', { name: 'Mostrar archivadas' }).check();
    await menu().click();
    await page.getByRole('button', { name: 'Desarchivar campaña' }).click();
    await expect(page.getByText('Campaña recuperada')).toBeVisible();
  });

  await test.step('eliminarla escribiendo su título, sin importar las mayúsculas', async () => {
    await menu().click();
    await page.getByRole('button', { name: 'Eliminar campaña' }).click();
    const dialog = page.getByRole('dialog', { name: 'Eliminar campaña' });
    const confirm = dialog.getByRole('button', { name: 'Eliminar', exact: true });
    await expect(confirm).toBeDisabled();
    await dialog.getByRole('textbox').fill('campaña de prueba');
    await confirm.click();
    await expect(page.getByText('«Campaña de Prueba» eliminada')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Campaña de Prueba' })).toBeHidden();
  });

  expect(errors).toEqual([]);
});
