/**
 * Combate de The One Ring desde la Mesa: se crea la campaña y un héroe, se empieza un combate contra
 * un soldado orco, el héroe ataca y la mesa termina el combate. Cada acción deja su tarjeta en el
 * feed. Todo cabe en la pantalla del ordenador y del móvil.
 */
import { expect, test } from '@playwright/test';
import { devLogin, dismissPlayGuide, expectFitsScreen, watchErrors } from './helpers.ts';
import { createHero, next } from './tor-helpers.ts';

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
    // Con «menos movimiento», el campo de batalla es el 2D, sin tablero.
    await expect(dialog.getByTestId('combat-board')).toHaveCount(0);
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
    // Un Golpe Perforante con herida puede matar al orco de un golpe: entonces no hay turno enemigo.
    await expect(
      dialog.getByText(/ahora es el turno de los enemigos|No queda ningún enemigo en pie/),
    ).toBeVisible();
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

// Dados 3D (docs/09): el resto del archivo corre con «menos movimiento», sin dados.
test.describe('con dados 3D', () => {
  test.use({ reducedMotion: 'no-preference' });

  test('el ataque rueda sobre el panel y Escape solo quita los dados', async ({ page }) => {
    const errors = watchErrors(page);
    await devLogin(page, 'Bard');
    const webgl2 = await page.evaluate(
      () => document.createElement('canvas').getContext('webgl2') !== null,
    );
    test.skip(!webgl2, 'Este navegador no tiene WebGL 2');
    await page.getByRole('link', { name: 'Nueva campaña' }).first().click();
    await next(page);
    await page.getByRole('textbox', { name: /Sistema de rol/ }).fill('anillo');
    await page.getByRole('button', { name: 'The One Ring — modo Strider (sin GM)' }).click();
    await page.getByRole('textbox', { name: 'Título' }).fill('Dados en el vado');
    await page.getByRole('button', { name: 'Empezar ya con valores por defecto' }).click();
    await createHero(page, { culture: /^Bardianos/, row: 2, name: 'Bain', player: 'Ana' });
    await page.getByRole('link', { name: 'Ir a la Mesa' }).click();
    await dismissPlayGuide(page);

    const dialog = page.getByRole('dialog', { name: /^Combate/ });
    const overlay = page.getByTestId('dice-overlay');
    await page
      .getByRole('button', { name: 'Combate', exact: true })
      .filter({ visible: true })
      .click();
    await dialog.getByRole('button', { name: 'Agregar: Soldado orco' }).click();
    await dialog.getByRole('button', { name: 'Empezar el combate' }).click();
    await expect(dialog).toHaveAccessibleName('Combate · ronda 1');
    // Empezar no tira dados: no hay nada que ver rodar.
    await expect(overlay).toHaveCount(0);

    const card = dialog.getByRole('region', { name: 'Bain' });
    await card.getByRole('button', { name: 'Atacar' }).click();
    await card.getByRole('button', { name: 'Tirar el ataque' }).click();
    const last = dialog.getByRole('region', { name: 'Lo último que pasó' });

    // Los dados ruedan por encima del panel y el panel no adelanta el resultado.
    await expect(overlay).toHaveAttribute('data-state', 'rolling');
    await expect(overlay).toBeVisible();
    await expect(last.getByText('Los dados ruedan…')).toBeVisible();
    await expect(overlay).toHaveAttribute('data-state', 'settled', { timeout: 20_000 });
    const expected = (await overlay.getAttribute('data-expected')) ?? '';
    await expect(overlay).toHaveAttribute('data-faces', expected);
    await expect(last.getByText('Los dados ruedan…')).toBeHidden();
    await expect(last.getByText(/Bain ataca a Soldado orco/)).toBeVisible();

    // Escape quita los dados, pero el panel de combate sigue abierto.
    await page.keyboard.press('Escape');
    await expect(overlay).toHaveAttribute('data-state', 'idle');
    await expect(dialog).toBeVisible();

    expect(errors).toEqual([]);
  });
});

test('contra un adversario inventado y otro con nombre propio', async ({ page }) => {
  const errors = watchErrors(page);
  await devLogin(page, 'Bard');
  await page.getByRole('link', { name: 'Nueva campaña' }).first().click();
  await next(page);
  await page.getByRole('textbox', { name: /Sistema de rol/ }).fill('anillo');
  await page.getByRole('button', { name: 'The One Ring — modo Strider (sin GM)' }).click();
  await page.getByRole('textbox', { name: 'Título' }).fill('El nido de la ladera');
  await page.getByRole('button', { name: 'Empezar ya con valores por defecto' }).click();
  await createHero(page, { culture: /^Bardianos/, row: 2, name: 'Bain', player: 'Ana' });
  await page.getByRole('link', { name: 'Ir a la Mesa' }).click();
  await dismissPlayGuide(page);
  await page
    .getByRole('button', { name: 'Combate', exact: true })
    .filter({ visible: true })
    .click();
  const dialog = page.getByRole('dialog', { name: /^Combate/ });

  await test.step('el orco lleva nombre y odia a un pueblo', async () => {
    await dialog.getByRole('button', { name: 'Agregar: Soldado orco' }).click();
    await dialog.getByText('Nombre propio y odio').click();
    await dialog.getByRole('textbox', { name: 'Cómo se llama (opcional)' }).fill('Ghâsh');
    await dialog.getByRole('combobox', { name: 'Odia a' }).selectOption('Bardianos');
  });

  await test.step('la araña sale de copiar un lobo', async () => {
    await dialog.getByRole('button', { name: 'Inventar un adversario' }).click();
    const form = dialog.getByRole('group', { name: 'Adversario propio' });
    await form.getByRole('textbox', { name: 'Cómo se llama' }).fill('Araña de la ladera');
    await form
      .getByRole('combobox', { name: 'Copiar los números de' })
      .selectOption('Lobo salvaje');
    await expect(form.getByRole('textbox', { name: 'Con qué ataca' })).toHaveValue('Colmillos');
    await form.getByRole('spinbutton', { name: 'Aguante' }).fill('25');
    await expect(dialog.getByRole('button', { name: 'Empezar el combate' })).toBeDisabled();
    await expectFitsScreen(page, 'adversario propio');
    await form.getByRole('button', { name: 'Agregar al combate' }).click();
    await expect(dialog.getByText('2 enemigos: Ghâsh, Araña de la ladera')).toBeVisible();
  });

  await test.step('los dos están en el campo de batalla', async () => {
    await dialog.getByRole('button', { name: 'Empezar el combate' }).click();
    const field = dialog.getByRole('figure', { name: 'Campo de batalla' });
    await expect(field).toContainText('Ghâsh');
    await expect(field).toContainText('Araña de la ladera');
    const card = dialog.getByRole('region', { name: 'Bain' });
    await card.getByRole('button', { name: 'Atacar' }).click();
    await card.getByRole('combobox', { name: 'A quién ataca' }).selectOption({ index: 1 });
    await card.getByText('Si salen iconos').click();
    await card.getByRole('combobox', { name: 'Icono 1' }).selectOption('Golpe fuerte');
    await expectFitsScreen(page, 'elegir iconos');
    await card.getByRole('button', { name: 'Tirar el ataque' }).click();
    await expect(dialog.getByRole('region', { name: 'Lo último que pasó' })).toContainText(
      'Bain ataca a Araña de la ladera',
    );
  });

  expect(errors).toEqual([]);
});
