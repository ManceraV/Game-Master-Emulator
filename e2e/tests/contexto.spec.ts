/**
 * El GM no lee las notas: el contexto entra por las listas. Desde una nota se añade un personaje,
 * aparece en el recordatorio junto a la pregunta y una tirada en la lista lo cita en la tarjeta.
 */
import { expect, test } from '@playwright/test';
import {
  devLogin,
  dismissPlayGuide,
  expectFitsScreen,
  openGmTool,
  watchErrors,
} from './helpers.ts';

test('las notas alimentan las listas y las tarjetas citan la historia', async ({ page }) => {
  const errors = watchErrors(page);
  await devLogin(page, 'Éowyn');
  await page.getByRole('link', { name: 'Nueva campaña' }).first().click();
  await page.getByRole('button', { name: 'Siguiente' }).click();
  await page.getByRole('button', { name: 'Empezar ya con valores por defecto' }).click();
  await dismissPlayGuide(page);
  const question = page.locator('#question');
  const log = page.getByRole('log', { name: 'Registro de la escena' });

  await test.step('añadir un personaje desde una nota', async () => {
    const note = page.getByRole('textbox', { name: 'Nota para tu diario' });
    await note.fill('Grima nos vigila desde la torre');
    await note.press('Home');
    for (let i = 0; i < 'Grima'.length; i++) await note.press('Shift+ArrowRight');
    await question.getByRole('button', { name: '+ Personaje' }).click();
    const dialog = page.getByRole('dialog', { name: 'Nuevo elemento' });
    await expect(dialog.getByRole('textbox', { name: 'Nombre' })).toHaveValue('Grima');
    await expect(dialog.getByRole('combobox', { name: 'Lista' })).toHaveValue('characters');
    await dialog.getByRole('button', { name: 'Añadir', exact: true }).click();
    await expect(dialog).toBeHidden();
  });

  await test.step('el recordatorio junto a la pregunta lo muestra', async () => {
    const context = question.getByText(/Lo que el GM tiene en cuenta · Hilos: 0 · Personajes: 1/);
    await expect(context).toBeVisible();
    // En el móvil va plegado: se abre al tocarlo.
    const grima = question.getByText('Grima', { exact: true });
    if (!(await grima.isVisible())) await context.click();
    await expect(grima).toBeVisible();
    await expect(question.getByText(/Piensa en lo que ya sabes de la historia/)).toBeVisible();
    await expectFitsScreen(page, 'Mesa con contexto');
  });

  await test.step('una tirada en la lista cita al personaje', async () => {
    // Con un solo personaje, la tirada cae en él 1 de cada 5 veces; si no, toca elegir.
    const cited = log.getByText('El GM eligió a Grima de tu lista de Personajes.');
    for (let attempt = 0; attempt < 30 && (await cited.count()) === 0; attempt++) {
      await openGmTool(page, 'Elegir al azar');
      const dialog = page.getByRole('dialog', { name: 'Elegir al azar' });
      await dialog.getByRole('combobox', { name: 'Lista' }).selectOption('characters');
      await dialog.getByRole('button', { name: 'Elegir', exact: true }).click();
      await expect(dialog).toBeHidden();
      await expect(log.getByRole('article', { name: 'Tirada en una lista' })).toHaveCount(
        attempt + 1,
      );
    }
    await expect(cited.first()).toBeVisible();
  });

  expect(errors).toEqual([]);
});
