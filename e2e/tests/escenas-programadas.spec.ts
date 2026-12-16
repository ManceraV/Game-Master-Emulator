/**
 * Escenas programadas (docs/02 §2.10): la jugadora programa «un ataque de zombis» con contador,
 * lo sube al cerrar la escena y la escena siguiente empieza con el ataque y su evento sorpresa.
 */
import { expect, type Page, test } from '@playwright/test';
import { devLogin, dismissPlayGuide, expectFitsScreen, openLists, watchErrors } from './helpers.ts';

/** Panel de escenas programadas: en el ordenador, la columna izquierda; en el móvil, la hoja. */
async function keyedPanel(page: Page) {
  await openLists(page);
  return page.getByRole('region', { name: 'Escenas programadas' }).last();
}

async function closeSheet(page: Page): Promise<void> {
  const sheet = page.getByRole('dialog');
  if (await sheet.isVisible()) await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
}

test('una escena programada llega cuando su contador se cumple', async ({ page }) => {
  const errors = watchErrors(page);
  await devLogin(page, 'Rut');
  await page.getByRole('link', { name: 'Nueva campaña' }).first().click();
  await page.getByRole('button', { name: 'Siguiente' }).click();
  await page.getByRole('button', { name: 'Empezar ya con valores por defecto' }).click();
  await dismissPlayGuide(page);
  const log = page.getByRole('log', { name: 'Registro de la escena' });

  await test.step('se programa con un contador', async () => {
    const panel = await keyedPanel(page);
    await expect(panel).toContainText('Si quieres asegurarte de que algo pase');
    await panel.getByRole('button', { name: '+ Programar una escena' }).click();
    const dialog = page.getByRole('dialog', { name: 'Programar una escena' });
    await dialog.getByLabel('Qué ocurre').fill('Un ataque de zombis');
    await dialog.getByLabel('Cuándo ocurre').fill('Tras una escena sin pelea');
    await dialog.getByLabel('Con un contador').check();
    await dialog.getByLabel('Ocurre al llegar a').fill('1');
    await expectFitsScreen(page, 'programar escena');
    await dialog.getByRole('button', { name: 'Programar' }).click();
    await expect(dialog).toBeHidden();
    await expect(panel.getByTitle('Contador de «Un ataque de zombis»: 0 de 1')).toBeVisible();
    await closeSheet(page);
    await expect(log.getByRole('article', { name: 'Cambio de escena programada' })).toContainText(
      'Escena programada: Un ataque de zombis',
    );
  });

  await test.step('al cerrar la escena el contador llega', async () => {
    await page.getByRole('button', { name: 'Cerrar escena' }).click();
    const dialog = page.getByRole('dialog', { name: 'Cerrar la escena 1' });
    await dialog
      .getByRole('button', { name: 'Subir el contador de «Un ataque de zombis»' })
      .click();
    await expect(dialog).toContainText('Llega: ocurrirá al empezar la escena siguiente.');
    await dialog.getByRole('radio', { name: 'Sí, tuvo el control' }).click();
    await expectFitsScreen(page, 'cierre con escena programada');
    await dialog.getByRole('button', { name: 'Cerrar escena' }).click();
    await expect(dialog).toBeHidden();

    const panel = await keyedPanel(page);
    await expect(panel.getByText('Ocurre al empezar la escena siguiente')).toBeVisible();
    await closeSheet(page);
  });

  await test.step('la escena siguiente empieza con el ataque', async () => {
    await page
      .getByRole('textbox', { name: '¿Cómo crees que empieza la siguiente escena?' })
      .fill('Buscamos agua en el mercado');
    await page.getByRole('button', { name: 'Probar la escena' }).click();
    const keyed = log.getByRole('article', { name: 'Escena programada', exact: true });
    await expect(keyed.filter({ hasText: '¡ocurre!' })).toContainText('contador 0 → 1 de 1');
    await expect(keyed.filter({ hasText: 'Ocurre: Un ataque de zombis' })).toBeVisible();
    await expect(
      log
        .getByRole('article', { name: 'Evento Aleatorio' })
        .filter({ hasText: 'Por una escena programada' }),
    ).toContainText('Un ataque de zombis');
    await expectFitsScreen(page, 'escena programada ocurre');

    const panel = await keyedPanel(page);
    await expect(panel.getByText('Ya ocurrió')).toBeVisible();
    await expect(panel.getByRole('button', { name: /^Disparar/ })).toHaveCount(0);
    await closeSheet(page);
  });

  expect(errors).toEqual([]);
});
