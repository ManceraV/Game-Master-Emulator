/**
 * Consejos de The One Ring: la mesa empieza un consejo (Resistencia elegida, actitud a la Tabla
 * de Respuestas), hace la Presentación y una tirada de Interacción, cierra el panel y vuelve desde
 * el aviso de la Mesa, se retira y da el hito que sugiere la tarjeta del final.
 */
import { expect, test } from '@playwright/test';
import { devLogin, dismissPlayGuide, expectFitsScreen, watchErrors } from './helpers.ts';
import { createHero, next, openTorTool } from './tor-helpers.ts';

test('Consejo: Resistencia, Presentación, Interacción, retirada y hito', async ({ page }) => {
  const errors = watchErrors(page);
  await devLogin(page, 'Bard');
  const log = page.getByRole('log', { name: 'Registro de la escena' });

  await test.step('crear la campaña y un héroe', async () => {
    await page.getByRole('link', { name: 'Nueva campaña' }).first().click();
    await next(page);
    await page.getByRole('textbox', { name: /Sistema de rol/ }).fill('anillo');
    await page.getByRole('button', { name: 'The One Ring — modo Strider (sin GM)' }).click();
    await page.getByRole('textbox', { name: 'Título' }).fill('El puente de Fornost');
    await page.getByRole('button', { name: 'Empezar ya con valores por defecto' }).click();
    await createHero(page, { culture: /^Bardianos/, row: 2, name: 'Bain', player: 'Ana' });
    await page.getByRole('link', { name: 'Ir a la Mesa' }).click();
    await expect(page).toHaveURL(/\/adventures\/[0-9a-f-]+$/);
    await dismissPlayGuide(page);
  });

  const dialog = page.getByRole('dialog', { name: /consejo/i });

  await test.step('empezar el consejo: la Tabla decide la actitud', async () => {
    await openTorTool(page, 'Consejo');
    await expect(dialog).toHaveAccessibleName('Empezar un consejo');
    await dialog.getByRole('textbox', { name: 'Qué piden' }).fill('Que el alcalde abra el puente');
    await dialog.getByRole('textbox', { name: 'A quién (opcional)' }).fill('El alcalde');
    await dialog.getByRole('radio', { name: /^Petición descabellada/ }).click();
    await dialog.getByRole('radio', { name: /^Abierta/ }).click();
    await dialog
      .getByRole('checkbox', { name: /No estamos seguros/ })
      .nth(1)
      .click();
    await dialog
      .getByRole('radiogroup', { name: /Actitud de la audiencia · Si no/ })
      .getByRole('radio', { name: 'Reacia' })
      .click();
    await expectFitsScreen(page, 'empezar un consejo');
    await dialog.getByRole('button', { name: 'Empezar el consejo' }).click();
    await expect(dialog).toHaveAccessibleName('Consejo');
    await expect(dialog.getByText('0 de 9 éxitos', { exact: true })).toBeVisible();
    await expect(dialog.getByText('El tiempo se fija con la Presentación')).toBeVisible();
    const start = log.getByRole('article').filter({ hasText: 'Consejo · El alcalde' });
    await expect(start).toContainText('Consejo: Que el alcalde abra el puente');
  });

  await test.step('Presentación e Interacción', async () => {
    await dialog.getByRole('button', { name: 'Hacer la Presentación' }).click();
    await expect(dialog.getByText(/^0 de \d+ tiradas$/)).toBeVisible();
    await expect(dialog.getByRole('heading', { name: 'Interacción' })).toBeVisible();
    await dialog.getByRole('textbox', { name: 'Qué dice (opcional)' }).fill('La deuda del puente');
    await dialog.getByRole('radio', { name: '+1 dado' }).click();
    await expectFitsScreen(page, 'panel del consejo');
    await dialog.getByRole('button', { name: 'Tirar', exact: true }).click();
    await expect(dialog.getByText(/^1 de \d+ tiradas$/)).toBeVisible();
    const roll = log.getByRole('article').filter({ hasText: 'La deuda del puente' });
    await expect(roll).toContainText(/\d+ de 9 éxitos · 1 de \d+ tiradas/);
  });

  await test.step('el aviso de la Mesa vuelve al consejo', async () => {
    await dialog.getByRole('button', { name: 'Cerrar' }).click();
    await expect(dialog).toBeHidden();
    await expect(
      page.getByText(/Consejo: Que el alcalde abra el puente \(\d+ de 9 éxitos\)$/),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Seguir el consejo' }).click();
    await expect(dialog).toHaveAccessibleName('Consejo');
  });

  await test.step('retirarse y dar el hito', async () => {
    await dialog.getByRole('button', { name: 'Retirarse' }).click();
    await dialog.getByRole('button', { name: 'Retirarse' }).click();
    await expect(dialog).toBeHidden();
    const end = log.getByRole('article').filter({ hasText: 'Fin del consejo' });
    await expect(end).toContainText('Fin del consejo');
    await expect(end).toContainText('La Compañía se retira');
    await end.getByRole('button', { name: 'Dar el hito' }).click();
    await expect(end.getByText('Hito concedido.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Seguir el consejo' })).toBeHidden();
  });

  expect(errors).toEqual([]);
});
