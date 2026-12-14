/**
 * Una campaña de dos aventuras: la segunda arrastra las listas y el Factor de Caos de la primera
 * (Mythic 2e). De paso, las pantallas de campaña, ajustes y glosario caben en el móvil.
 */
import { expect, test } from '@playwright/test';
import { devLogin, dismissPlayGuide, expectFitsScreen, openLists, watchErrors } from './helpers.ts';

test('una campaña continúa en una segunda aventura', async ({ page }) => {
  const errors = watchErrors(page);
  await devLogin(page, 'Ina');
  let firstAdventureUrl = '';

  await test.step('crear la campaña con un hilo', async () => {
    await page.getByRole('link', { name: 'Nueva campaña' }).first().click();
    await page.getByRole('radio', { name: /^Campaña/ }).click();
    await page.getByRole('button', { name: 'Siguiente' }).click();
    await page.getByRole('textbox', { name: 'Título' }).fill('Las Tierras Rotas');
    await page.getByRole('button', { name: 'Ironsworn', exact: true }).click();
    for (let step = 3; step <= 5; step++) {
      await page.getByRole('button', { name: 'Siguiente' }).click();
    }
    await page.getByRole('textbox', { name: 'Hilos iniciales' }).fill('Cumplir el juramento');
    await page.getByRole('button', { name: 'Empezar a jugar' }).click();
    await dismissPlayGuide(page);
    await expect(page.getByRole('article', { name: 'Primera escena' })).toBeVisible();
    firstAdventureUrl = page.url();
  });

  await test.step('cerrar la escena perdiendo el control y terminar la aventura', async () => {
    await page.getByRole('button', { name: 'Cerrar escena' }).click();
    const dialog = page.getByRole('dialog', { name: 'Cerrar la escena 1' });
    await dialog.getByRole('radio', { name: /^No, las cosas/ }).check();
    await dialog.getByRole('button', { name: 'Cerrar escena' }).click();
    await expect(page.getByRole('article', { name: 'Cierre de escena' })).toContainText(
      'Caos 5 → 6',
    );
    page.once('dialog', (confirm) => void confirm.accept());
    await page.getByRole('button', { name: 'Terminar aventura' }).click();
    await expect(page.getByText('Esta aventura terminó.', { exact: false })).toBeVisible();
  });

  await test.step('la segunda aventura arrastra hilos y Caos', async () => {
    await page.getByRole('link', { name: 'Volver a la campaña' }).click();
    await expect(page.getByRole('heading', { name: 'Las Tierras Rotas' })).toBeVisible();
    await expectFitsScreen(page, 'campaña');
    await page.getByRole('button', { name: 'Nueva aventura' }).click();
    const dialog = page.getByRole('dialog', { name: 'Nueva aventura' });
    await dialog.getByRole('textbox', { name: 'Título de la aventura' }).fill('La Torre de Ceniza');
    await expect(
      dialog.getByRole('checkbox', { name: /Arrastrar listas y Factor de Caos/ }),
    ).toBeChecked();
    await dialog.getByRole('button', { name: 'Crear' }).click();
    await expect(dialog).toBeHidden();

    // Desde la campaña o directamente en la Mesa: en ambos casos se llega a jugar la aventura 2.
    const play = page.getByRole('link', { name: 'Jugar' }).first();
    if (await play.isVisible()) await play.click();
    await expect(page).toHaveURL(/\/adventures\/[0-9a-f-]+$/);
    expect(page.url()).not.toBe(firstAdventureUrl);
    await expect(page.getByRole('heading', { name: '¿Cómo empieza la aventura?' })).toBeVisible();
    await openLists(page);
    await expect(page.getByRole('meter', { name: 'Factor de Caos: 6 de 9' })).toBeVisible();
    await expect(page.getByText('Cumplir el juramento').filter({ visible: true })).toBeVisible();
    // En el móvil las listas son una hoja: se cierra para volver a la Mesa.
    if (await page.getByRole('dialog').isVisible()) await page.keyboard.press('Escape');

    await page.getByRole('radio', { name: /^Sorpréndeme/ }).check();
    await page.getByRole('button', { name: 'Empezar la escena 1' }).click();
    await expect(page.getByRole('article', { name: 'Primera escena' })).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Pregunta al GM' })).toBeVisible();
  });

  await test.step('ajustes y glosario', async () => {
    await page.goto('/settings');
    await expect(page.getByRole('heading', { name: 'Ajustes' })).toBeVisible();
    await expect(
      page.getByText(/^(Chrome|Edge) · (Windows|Android|Linux|macOS)$/).first(),
    ).toBeVisible();
    await expectFitsScreen(page, 'ajustes');

    await page.goto('/glossary');
    await page.getByRole('searchbox', { name: 'Buscar en el glosario' }).fill('caos');
    await expect(page.getByRole('term').filter({ hasText: /^Factor de Caos/ })).toBeVisible();
    await expect(page.getByRole('term').filter({ hasText: /^Pregunta de Destino/ })).toBeHidden();
    await expectFitsScreen(page, 'glosario');
  });

  expect(errors).toEqual([]);
});
