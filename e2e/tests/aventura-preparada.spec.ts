/**
 * Aventura preparada (docs/02 §2.12): desde el asistente se elige jugar una aventura escrita, con
 * su Disminuidor y sus Rasgos; la Mesa los tiene a la vista y las escenas no se alteran.
 */
import { expect, test } from '@playwright/test';
import { devLogin, dismissPlayGuide, expectFitsScreen, openLists, watchErrors } from './helpers.ts';

test('jugar una aventura escrita con Disminuidor y Rasgos', async ({ page }) => {
  const errors = watchErrors(page);
  await devLogin(page, 'Ilse');

  await test.step('el asistente pregunta de dónde sale la historia', async () => {
    await page.getByRole('link', { name: 'Nueva campaña' }).first().click();
    await page.getByRole('radio', { name: /^De una aventura ya escrita/ }).click();
    await page.getByLabel('Disminuidor').selectOption('1/3');
    await expectFitsScreen(page, 'asistente: aventura escrita');
    await page.getByRole('button', { name: 'Siguiente' }).click();
    await page.getByRole('textbox', { name: 'Título' }).fill('El Castillo del Valle');
    for (let step = 3; step <= 5; step++) {
      await page.getByRole('button', { name: 'Siguiente' }).click();
    }
    await expect(page.getByRole('radio', { name: /^Tengo una idea/ })).toBeChecked();
    await page.getByRole('textbox', { name: 'Tu idea' }).fill('Llego a la aldea del valle');
    await page
      .getByRole('textbox', { name: 'Rasgos de la aventura' })
      .fill('Monstruo errante\nEl señor del castillo ataca');
    await expectFitsScreen(page, 'asistente: primera escena preparada');
    await page.getByRole('button', { name: 'Empezar a jugar' }).click();
    await dismissPlayGuide(page);
    await expect(page.getByRole('article', { name: 'Primera escena' })).toBeVisible();
  });

  await test.step('la Mesa enseña el Disminuidor, lo calcula y lista los Rasgos', async () => {
    await openLists(page);
    const panel = page.getByRole('region', { name: 'Aventura preparada' }).last();
    await panel.getByLabel('En el libro').fill('70');
    await expect(panel.getByRole('status')).toHaveText('23');
    await expect(
      page.getByRole('region', { name: 'Rasgos' }).last().getByText('El señor del castillo ataca'),
    ).toBeVisible();
    await expectFitsScreen(page, 'panel de aventura preparada');

    await panel.getByRole('button', { name: 'Cambiar' }).click();
    const dialog = page.getByRole('dialog', { name: 'Aventura preparada' });
    await dialog.getByLabel('Disminuidor').selectOption('1/2');
    await dialog.getByRole('button', { name: 'Guardar' }).click();
    await expect(dialog).toBeHidden();
    await panel.getByLabel('En el libro').fill('70');
    await expect(panel.getByRole('status')).toHaveText('35');
    const sheet = page.getByRole('dialog');
    if (await sheet.isVisible()) await page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();
  });

  await test.step('la escena siguiente ocurre como dice el libro', async () => {
    await page.getByRole('button', { name: 'Cerrar escena' }).click();
    const close = page.getByRole('dialog', { name: 'Cerrar la escena 1' });
    await close.getByLabel('Nuevo rasgo de la aventura').fill('Niebla en el paso');
    await close.getByRole('radio', { name: /^No, las cosas/ }).check();
    await close.getByRole('button', { name: 'Cerrar escena' }).click();
    await expect(page.getByText(/La escena pasará como esperas/)).toBeVisible();
    await page.getByLabel('¿Cómo crees que empieza la siguiente escena?').fill('Sigo adelante');
    await page.getByRole('button', { name: 'Probar la escena' }).click();
    await expect(
      page.getByText(/^Escena 2 · Esperada|^Escena 2 · .*esperada/i).first(),
    ).toBeVisible();
  });

  expect(errors).toEqual([]);
});
