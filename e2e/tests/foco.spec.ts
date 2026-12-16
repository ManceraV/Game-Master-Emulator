/**
 * Foco de Comunidad y papeles de viaje (docs/07 §14): una Compañía de tres. Bain elige a Lindir
 * como Foco en su hoja, le apoya en una tirada (2 dados por 1 de Esperanza), gana Sombra cuando a
 * Lindir le pasa algo serio, y la Compañía reparte los papeles de viaje al prepararlo.
 */
import { expect, test } from '@playwright/test';
import { devLogin, dismissPlayGuide, expectFitsScreen, watchErrors } from './helpers.ts';
import { createHero, next, openTorTool } from './tor-helpers.ts';

test('Foco: elegirlo, apoyarle, la Sombra por su daño y los papeles de viaje', async ({ page }) => {
  test.slow();
  const errors = watchErrors(page);
  await devLogin(page, 'Aragorn');
  const log = page.getByRole('log', { name: 'Registro de la escena' });

  await test.step('una Compañía de tres', async () => {
    await page.getByRole('link', { name: 'Nueva campaña' }).first().click();
    await next(page);
    await page.getByRole('textbox', { name: /Sistema de rol/ }).fill('anillo');
    await page.getByRole('button', { name: 'The One Ring — modo Strider (sin GM)' }).click();
    await page.getByRole('textbox', { name: 'Título' }).fill('Los tres del vado');
    await page.getByRole('button', { name: 'Empezar ya con valores por defecto' }).click();
    await createHero(page, { culture: /^Bardianos/, row: 2, name: 'Bain', player: 'Ana' });
    await page.getByRole('link', { name: 'Crear héroe' }).click();
    await createHero(page, { culture: /^Elfos de Lindon/, row: 4, name: 'Lindir', player: 'Leo' });
    await page.getByRole('link', { name: 'Crear héroe' }).click();
    await createHero(page, { culture: /^Bardianos/, row: 3, name: 'Brand', player: 'Eva' });
  });

  await test.step('Bain elige a Lindir como Foco en su hoja', async () => {
    const company = page.url();
    await page.getByRole('link', { name: 'Ver hoja: Bain' }).click();
    await page
      .getByRole('combobox', { name: 'Foco de Comunidad' })
      .selectOption({ label: 'Lindir' });
    await page.getByRole('button', { name: 'Guardar estado' }).click();
    await expect(page.getByText('Estado guardado')).toBeVisible();
    await page.goto(company);
    await page.getByRole('link', { name: 'Ver hoja: Lindir' }).click();
    await expect(page.getByText('Tienen a Lindir como Foco: Bain.')).toBeVisible();
    await page.goto(company);
    await page.getByRole('link', { name: 'Ir a la Mesa' }).click();
    await expect(page).toHaveURL(/\/adventures\/[0-9a-f-]+$/);
    await dismissPlayGuide(page);
  });

  await test.step('Bain apoya a Lindir en una tirada: dos dados', async () => {
    await openTorTool(page, 'Tirada');
    const dialog = page.getByRole('dialog', { name: 'Tirada' });
    await dialog.getByRole('radio', { name: /^Lindir/ }).click();
    const support = dialog.getByRole('combobox', { name: 'Apoyo de otro héroe' });
    const bain = await support.getByRole('option', { name: /^Bain/ }).getAttribute('value');
    await support.selectOption(bain ?? '');
    await expect(
      dialog.getByText('Lindir es el Foco de Bain: por 1 de Esperanza, dos dados más.'),
    ).toBeVisible();
    await dialog.getByRole('textbox', { name: 'Qué intenta (opcional)' }).fill('Cruzar el vado');
    await expectFitsScreen(page, 'tirada con apoyo');
    await dialog.getByRole('button', { name: 'Tirar', exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(log.getByRole('article').filter({ hasText: 'Cruzar el vado' })).toContainText(
      'Apoyo de Bain a su Foco: +2d.',
    );
  });

  await test.step('a Lindir le pasa algo serio: Bain gana 1 de Sombra', async () => {
    await openTorTool(page, 'Sombra');
    const dialog = page.getByRole('dialog', { name: 'Sombra' });
    await dialog.getByRole('radio', { name: /^Lindir/ }).click();
    await expect(dialog.getByText(/Tienen a Lindir como Foco: Bain\./)).toBeVisible();
    await dialog.getByRole('button', { name: 'Lindir sufrió un daño serio' }).click();
    await expect(log.getByRole('article').filter({ hasText: 'Sombra por el Foco' })).toContainText(
      'Bain: Sombra 0 → 1',
    );
    await dialog.getByRole('button', { name: 'Cerrar' }).click();
    await expect(dialog).toBeHidden();
  });

  await test.step('al preparar el viaje, la Compañía reparte los papeles', async () => {
    await openTorTool(page, 'Viaje');
    const dialog = page.getByRole('dialog', { name: 'Viaje' });
    const roles = dialog.getByRole('region', { name: 'Papeles de viaje' });
    await expect(roles.getByRole('radiogroup', { name: 'Guía' })).toBeVisible();
    await roles.getByRole('button', { name: 'Proponer según sus habilidades' }).click();
    await expectFitsScreen(page, 'papeles de viaje');
    await roles.getByRole('button', { name: 'Guardar los papeles' }).click();
    await expect(page.getByText('Papeles de viaje guardados')).toBeVisible();
    await expect(roles.getByRole('button', { name: 'Cambiar los papeles' })).toBeVisible();
    await expect(roles.getByRole('listitem').filter({ hasText: /^Guía: / })).toBeVisible();
  });

  expect(errors).toEqual([]);
});
