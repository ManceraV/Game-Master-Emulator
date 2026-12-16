/**
 * Sombra y locura de The One Ring: la hoja apunta la Sombra; en la Mesa, el panel «Sombra» endurece
 * la voluntad; con la Sombra al límite, el aviso abre el ataque de locura, la mesa lo confirma y el
 * héroe gana el primer Defecto de su Sendero, que luego puede empeorar una tirada.
 */
import { expect, type Page, test } from '@playwright/test';
import { devLogin, dismissPlayGuide, expectFitsScreen, watchErrors } from './helpers.ts';
import { createHero, next, openTorTool } from './tor-helpers.ts';

async function raiseShadow(page: Page, sheetUrl: string, times: number | 'max') {
  await page.goto(sheetUrl);
  await expect(page.getByRole('heading', { name: 'Hoja de Bain' })).toBeVisible();
  const up = page.getByRole('button', { name: 'Subir Sombra' });
  if (times === 'max') {
    while (await up.isEnabled()) await up.click();
  } else {
    for (let i = 0; i < times; i++) await up.click();
  }
  await page.getByRole('button', { name: 'Guardar estado' }).click();
  await expect(page.getByText('Estado guardado')).toBeVisible();
}

test('Sombra: endurecer la voluntad, ataque de locura y un Defecto en la tirada', async ({
  page,
}) => {
  const errors = watchErrors(page);
  await devLogin(page, 'Bard');
  const log = page.getByRole('log', { name: 'Registro de la escena' });
  let sheetUrl = '';
  let tableUrl = '';

  await test.step('crear la campaña y un héroe con algo de Sombra', async () => {
    await page.getByRole('link', { name: 'Nueva campaña' }).first().click();
    await next(page);
    await page.getByRole('textbox', { name: /Sistema de rol/ }).fill('anillo');
    await page.getByRole('button', { name: 'The One Ring — modo Strider (sin GM)' }).click();
    await page.getByRole('textbox', { name: 'Título' }).fill('La sombra de Fornost');
    await page.getByRole('button', { name: 'Empezar ya con valores por defecto' }).click();
    await createHero(page, { culture: /^Bardianos/, row: 2, name: 'Bain', player: 'Ana' });
    const company = page.url();
    await page.getByRole('link', { name: 'Ver hoja: Bain' }).click();
    sheetUrl = page.url();
    await raiseShadow(page, sheetUrl, 2);
    await page.goto(company);
    await page.getByRole('link', { name: 'Ir a la Mesa' }).click();
    await expect(page).toHaveURL(/\/adventures\/[0-9a-f-]+$/);
    tableUrl = page.url();
    await dismissPlayGuide(page);
  });

  const dialog = page.getByRole('dialog', { name: 'Sombra' });

  await test.step('endurecer la voluntad: la Sombra se va por una cicatriz', async () => {
    await openTorTool(page, 'Sombra');
    await expect(dialog.getByRole('meter', { name: 'Sombra' })).toHaveAttribute(
      'aria-valuenow',
      '2',
    );
    await dialog.getByRole('button', { name: 'Endurecer la voluntad' }).click();
    await expectFitsScreen(page, 'panel de Sombra');
    await dialog.getByRole('button', { name: 'Quitar 2 de Sombra por 1 cicatriz' }).click();
    await expect(dialog.getByText('Sin Sombra por ahora.')).toBeVisible();
    await expect(
      log.getByRole('article').filter({ hasText: 'Bain endurece su voluntad' }),
    ).toBeVisible();
    await dialog.getByRole('button', { name: 'Cerrar' }).click();
  });

  await test.step('al límite: el aviso abre el ataque de locura y la mesa lo confirma', async () => {
    await raiseShadow(page, sheetUrl, 'max');
    await expect(page.getByText(/Al borde de la locura/)).toBeVisible();
    await page.goto(tableUrl);
    await expect(page.getByText('Bain está al borde de la locura', { exact: false })).toBeVisible();
    await page.getByRole('button', { name: 'Ataque de locura' }).click();
    await dialog.getByRole('radio', { name: 'Pavor' }).click();
    await expect(dialog.getByText('Idea: Miedo.')).toBeVisible();
    await expect(dialog.getByText(/^Defecto nuevo: .+ \(paso 1 de 4\)\.$/)).toBeVisible();
    await dialog.getByRole('textbox', { name: 'Qué hace (opcional)' }).fill('Huye del túmulo');
    await expectFitsScreen(page, 'ataque de locura');
    await dialog.getByRole('button', { name: 'Confirmar el ataque de locura' }).click();
    const card = log.getByRole('article').filter({ hasText: 'Ataque de locura' });
    await expect(card).toContainText('Bain se vuelve');
    await expect(card).toContainText('Qué hizo: Huye del túmulo');
    await dialog.getByRole('button', { name: 'Cerrar' }).click();
    await expect(page.getByText('Bain está al borde de la locura', { exact: false })).toBeHidden();
  });

  await test.step('su Defecto empeora una tirada: Desfavorecida', async () => {
    await openTorTool(page, 'Tirada');
    const roll = page.getByRole('dialog', { name: 'Tirada' });
    await roll.getByRole('combobox', { name: 'Le afecta un Defecto' }).selectOption({ index: 1 });
    await roll.getByRole('button', { name: 'Tirar', exact: true }).click();
    await expect(roll).toBeHidden();
    // Tras la tirada puede venir otra tarjeta (el Ojo trae Mala Fortuna): se busca por su texto.
    await expect(
      log.getByRole('article').filter({ hasText: /Le afectó su Defecto «.+»: Desfavorecida\./ }),
    ).toBeVisible();
  });

  expect(errors).toEqual([]);
});
