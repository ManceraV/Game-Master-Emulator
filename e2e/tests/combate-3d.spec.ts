/**
 * Combate en 3D (docs/09 §5): con los efectos 3D encendidos, el campo de batalla es un tablero con
 * miniaturas y etiquetas. El escenario 2D sigue en la página para los lectores de pantalla. Al
 * atacar, el tablero espera a que paren los dados y después anima el gesto.
 */
import { expect, test } from '@playwright/test';
import { devLogin, dismissPlayGuide, expectFitsScreen, watchErrors } from './helpers.ts';
import { createHero, next } from './tor-helpers.ts';

test.use({ reducedMotion: 'no-preference' });

test('el combate se juega con miniaturas sobre un tablero', async ({ page }) => {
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
  await page.getByRole('textbox', { name: 'Título' }).fill('Miniaturas en el vado');
  await page.getByRole('button', { name: 'Empezar ya con valores por defecto' }).click();
  await createHero(page, { culture: /^Bardianos/, row: 2, name: 'Bain', player: 'Ana' });
  await page.getByRole('link', { name: 'Ir a la Mesa' }).click();
  await dismissPlayGuide(page);

  const dialog = page.getByRole('dialog', { name: /^Combate/ });
  const board = dialog.getByTestId('combat-board');
  const overlay = page.getByTestId('dice-overlay');

  await test.step('el tablero sustituye al escenario 2D', async () => {
    await page
      .getByRole('button', { name: 'Combate', exact: true })
      .filter({ visible: true })
      .click();
    await dialog.getByRole('button', { name: 'Agregar: Soldado orco' }).click();
    await dialog.getByRole('button', { name: 'Agregar: Lobo salvaje' }).click();
    await dialog.getByRole('button', { name: 'Empezar el combate' }).click();
    await expect(dialog).toHaveAccessibleName('Combate · ronda 1');

    await expect(board).toHaveAttribute('data-state', 'idle', { timeout: 20_000 });
    await expect(board.locator('canvas')).toBeVisible();
    // Etiquetas encima de las miniaturas: nombre y Aguante.
    const labels = board.getByTestId('combat-labels');
    await expect(labels.getByText('Bain', { exact: true })).toBeVisible();
    await expect(labels.getByText('Soldado orco', { exact: true })).toBeVisible();
    await expect(labels.getByText('Lobo salvaje', { exact: true })).toBeVisible();
    await expect(labels.getByText('Abierta', { exact: true })).toBeVisible();
    // El escenario 2D sigue ahí para los lectores de pantalla.
    const field = dialog.getByRole('figure', { name: 'Campo de batalla' });
    await expect(field.getByRole('group', { name: 'Abierta' })).toContainText('Bain');
    await expectFitsScreen(page, 'tablero de combate');
  });

  await test.step('al atacar, el tablero espera a los dados y después se mueve', async () => {
    const card = dialog.getByRole('region', { name: 'Bain' });
    await card.getByRole('button', { name: 'Atacar' }).click();
    await card.getByRole('button', { name: 'Tirar el ataque' }).click();

    await expect(overlay).toHaveAttribute('data-state', 'rolling');
    // Mientras ruedan, las miniaturas no se mueven (no adelantan si el golpe entra).
    await expect(board).toHaveAttribute('data-state', 'idle');
    await expect(overlay).toHaveAttribute('data-state', 'settled', { timeout: 20_000 });
    await expect(board).toHaveAttribute('data-state', 'animating');
    await expect(board).toHaveAttribute('data-state', 'idle', { timeout: 15_000 });
    const last = dialog.getByRole('region', { name: 'Lo último que pasó' });
    await expect(last.getByText(/Bain ataca a/)).toBeVisible();
  });

  expect(errors).toEqual([]);
});
