/**
 * Combate de The One Ring desde la Mesa: se crea la campaña y un héroe, se empieza un combate contra
 * un soldado orco, el héroe ataca y la mesa termina el combate. Cada acción deja su tarjeta en el
 * feed. Todo cabe en la pantalla del ordenador y del móvil.
 */
import { expect, type Page, test } from '@playwright/test';
import { devLogin, dismissPlayGuide, expectFitsScreen, watchErrors } from './helpers.ts';

const next = (page: Page) => page.getByRole('button', { name: 'Siguiente' }).click();

/** El mismo recorrido del creador que en the-one-ring.spec.ts, con una daga. */
async function createHero(
  page: Page,
  hero: { culture: RegExp; row: number; name: string; player: string },
): Promise<void> {
  await expect(page.getByRole('heading', { name: 'Nuevo héroe' })).toBeVisible();
  await page.getByRole('radio', { name: hero.culture }).click();
  await next(page);
  await page.getByRole('radio', { name: new RegExp(`^Fila ${String(hero.row)}`) }).click();
  await next(page);
  await next(page);
  await next(page);
  const features = page.getByRole('checkbox');
  await features.nth(0).click();
  await features.nth(1).click();
  await next(page);
  const favoured = page.getByRole('group', { name: /Habilidades favorecidas/ });
  await favoured.getByRole('checkbox').nth(0).click();
  await favoured.getByRole('checkbox').nth(1).click();
  await next(page);
  await next(page);
  await page
    .getByRole('group', { name: 'Armas (una por competencia)' })
    .getByRole('checkbox')
    .first()
    .click();
  await next(page);
  await next(page);
  await page.getByRole('textbox', { name: 'Nombre del héroe' }).fill(hero.name);
  await page.getByRole('textbox', { name: 'Jugador' }).fill(hero.player);
  await next(page);
  await expect(page.getByText('Todo encaja con las reglas.')).toBeVisible();
  await page.getByRole('button', { name: 'Crear héroe' }).click();
  await expect(page.getByText(hero.name, { exact: true })).toBeVisible();
}

test('combate de The One Ring: empezar, atacar y terminar', async ({ page }) => {
  const errors = watchErrors(page);
  await devLogin(page, 'Bard');

  await test.step('crear la campaña y un héroe', async () => {
    await page.getByRole('link', { name: 'Nueva campaña' }).first().click();
    await next(page);
    await page.getByRole('textbox', { name: /Sistema de rol/ }).fill('anillo');
    await page.getByRole('button', { name: 'The One Ring — modo Strider (sin GM)' }).click();
    await page.getByRole('textbox', { name: 'Título' }).fill('Sombras en el vado');
    await page.getByRole('button', { name: 'Empezar ya con valores por defecto' }).click();
    await createHero(page, { culture: /^Bardianos/, row: 2, name: 'Bain', player: 'Ana' });
    await page.getByRole('link', { name: 'Ir a la Mesa' }).click();
    await expect(page).toHaveURL(/\/adventures\/[0-9a-f-]+$/);
    await dismissPlayGuide(page);
  });

  const dialog = page.getByRole('dialog', { name: /^Combate/ });

  await test.step('empezar un combate contra un soldado orco', async () => {
    await page
      .getByRole('button', { name: 'Combate', exact: true })
      .filter({ visible: true })
      .click();
    await expect(dialog.getByText(/Elijan contra quién luchan/)).toBeVisible();
    await dialog.getByRole('button', { name: 'Agregar: Soldado orco' }).click();
    await expect(dialog.getByText('1 enemigo: Soldado orco')).toBeVisible();
    await dialog.getByRole('checkbox', { name: 'Está oscuro' }).check();
    await expectFitsScreen(page, 'empezar combate');
    await dialog.getByRole('button', { name: 'Empezar el combate' }).click();

    await expect(dialog).toHaveAccessibleName('Combate · ronda 1');
    const field = dialog.getByRole('figure', { name: 'Campo de batalla' });
    await expect(field).toBeVisible();
    await expect(field).toContainText('Oscuridad');
    await expect(field.getByRole('group', { name: 'Abierta' })).toContainText('Bain');
    await expect(field.getByRole('group', { name: 'Abierta' })).toContainText('Soldado orco');
    await expect(dialog.getByText(/Ronda 1\. Primero elijan la postura/)).toBeVisible();
    await expectFitsScreen(page, 'panel de combate');
  });

  await test.step('Bain ataca al orco', async () => {
    const card = dialog.getByRole('region', { name: 'Bain' });
    await card.getByRole('button', { name: 'Atacar' }).click();
    await expect(card.getByText(/Necesita \d+ o más/)).toBeVisible();
    await card.getByRole('button', { name: 'Tirar el ataque' }).click();
    const last = dialog.getByRole('region', { name: 'Lo último que pasó' });
    await expect(last).toContainText('Bain ataca a Soldado orco');
    await expect(card).toContainText('Ya actuó');
    await expect(dialog.getByText(/ahora es el turno de los enemigos/)).toBeVisible();
  });

  await test.step('terminar el combate', async () => {
    const end = dialog.getByRole('region', { name: 'Ronda y final' });
    await end.getByRole('combobox', { name: 'Cómo termina' }).selectOption('parley');
    await end.getByRole('button', { name: 'Terminar el combate' }).click();
    await expect(dialog).toBeHidden();
    const log = page.getByRole('log', { name: 'Registro de la escena' });
    await expect(log).toContainText('Bain ataca a Soldado orco');
    await expect(log.getByRole('article').last()).toContainText('Parlamento');
    await expect(page.getByText(/Combate en curso/)).toBeHidden();
    await expectFitsScreen(page, 'Mesa tras el combate');
  });

  expect(errors).toEqual([]);
});
