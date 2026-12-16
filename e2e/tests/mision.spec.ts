/**
 * Misiones de Mecenas: la mesa elige a Gandalf (la Compañía no tenía Mecenas) y una de sus
 * misiones, inspira una pregunta con la Tabla del Saber, apunta notas, vuelve desde el aviso de la
 * Mesa, la cumple y da los hitos que sugieren las tarjetas.
 */
import { expect, test } from '@playwright/test';
import { devLogin, dismissPlayGuide, expectFitsScreen, watchErrors } from './helpers.ts';
import { createHero, next, openTorTool } from './tor-helpers.ts';

test('Misión: elegir Mecenas y misión, inspirar, notas, cumplirla y sus hitos', async ({
  page,
}) => {
  const errors = watchErrors(page);
  await devLogin(page, 'Bard');
  const log = page.getByRole('log', { name: 'Registro de la escena' });

  await test.step('crear la campaña y un héroe', async () => {
    await page.getByRole('link', { name: 'Nueva campaña' }).first().click();
    await next(page);
    await page.getByRole('textbox', { name: /Sistema de rol/ }).fill('anillo');
    await page.getByRole('button', { name: 'The One Ring — modo Strider (sin GM)' }).click();
    await page.getByRole('textbox', { name: 'Título' }).fill('Encargos del Gris');
    await page.getByRole('button', { name: 'Empezar ya con valores por defecto' }).click();
    await createHero(page, { culture: /^Bardianos/, row: 2, name: 'Bain', player: 'Ana' });
    await page.getByRole('link', { name: 'Ir a la Mesa' }).click();
    await expect(page).toHaveURL(/\/adventures\/[0-9a-f-]+$/);
    await dismissPlayGuide(page);
  });

  const dialog = page.getByRole('dialog', { name: /misión/i });

  await test.step('pedir una misión a Gandalf', async () => {
    await openTorTool(page, 'Misión');
    await expect(dialog).toHaveAccessibleName('Pedir una misión');
    await expect(dialog.getByText(/aún no tiene Mecenas/)).toBeVisible();
    await dialog.getByRole('radio', { name: /^Gandalf el Gris/ }).click();
    await dialog.getByRole('radio', { name: /^2\. Avisar a un aliado/ }).click();
    await expectFitsScreen(page, 'pedir una misión');
    await dialog.getByRole('button', { name: 'Aceptar la elegida' }).click();
    await expect(dialog).toHaveAccessibleName('Misión');
    await expect(dialog.getByText('Gandalf el Gris · misión 2 de 6')).toBeVisible();
    await expect(
      log.getByRole('article').filter({ hasText: 'Misión de Gandalf el Gris' }),
    ).toContainText('¿Quién es ese aliado?');
  });

  await test.step('inspirar una pregunta y apuntar notas', async () => {
    await dialog
      .getByRole('listitem')
      .filter({ hasText: '¿Quién es ese aliado?' })
      .getByRole('button', { name: 'Tabla del Saber' })
      .click();
    await expect(
      log.getByRole('article').filter({ hasText: '¿Quién es ese aliado?' }).last(),
    ).toBeVisible();
    await dialog
      .getByRole('textbox', { name: 'Notas de la misión' })
      .fill('El aliado es la guardiana del vado');
    await expectFitsScreen(page, 'misión en curso');
    await dialog.getByRole('button', { name: 'Guardar notas' }).click();
    await expect(page.getByText('Notas guardadas')).toBeVisible();
  });

  await test.step('el hito de aceptarla; el aviso de la Mesa vuelve a la misión; cumplirla', async () => {
    await dialog.getByRole('button', { name: 'Cerrar' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText('Misión de Gandalf el Gris:', { exact: true })).toBeVisible();
    const card = log.getByRole('article').filter({ hasText: 'Misión de Gandalf el Gris' });
    await card.getByRole('button', { name: 'Dar el hito' }).click();
    await expect(card.getByText('Hito concedido.')).toBeVisible();
    await page.getByRole('button', { name: 'Ver la misión' }).click();
    await expect(dialog.getByRole('textbox', { name: 'Notas de la misión' })).toHaveValue(
      'El aliado es la guardiana del vado',
    );
    await dialog.getByRole('button', { name: 'Misión cumplida' }).click();
    await expect(dialog).toBeHidden();
    const end = log.getByRole('article').filter({ hasText: 'Fin de la misión' });
    await expect(end).toContainText('Avisar a un aliado de confianza');
    await end.getByRole('button', { name: 'Dar el hito' }).click();
    await expect(end.getByText('Hito concedido.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Ver la misión' })).toBeHidden();
  });

  expect(errors).toEqual([]);
});
