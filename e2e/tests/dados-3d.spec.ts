/**
 * Dados 3D (docs/09): con el ajuste Automático y sin «menos movimiento», cada tirada nueva rueda en
 * la bandeja y queda arriba la cara que decidió el servidor. La escena lee lo que de verdad se ve
 * (`data-faces`) y se compara con lo que dice el registro (`data-expected`).
 */
import { expect, test } from '@playwright/test';
import {
  devLogin,
  dismissPlayGuide,
  expectFitsScreen,
  openGmTool,
  watchErrors,
} from './helpers.ts';

// El resto de pruebas corre con «menos movimiento» (sin dados); esta no.
test.use({ reducedMotion: 'no-preference' });

test('cada tirada rueda en la bandeja y cae en el resultado del servidor', async ({ page }) => {
  const errors = watchErrors(page);
  await devLogin(page, 'Bardo');
  const webgl2 = await page.evaluate(
    () => document.createElement('canvas').getContext('webgl2') !== null,
  );
  test.skip(!webgl2, 'Este navegador no tiene WebGL 2');

  await page.getByRole('link', { name: 'Nueva campaña' }).first().click();
  await page.getByRole('button', { name: 'Siguiente' }).click();
  await page.getByRole('button', { name: 'Empezar ya con valores por defecto' }).click();
  await dismissPlayGuide(page);
  const overlay = page.getByTestId('dice-overlay');
  const log = page.getByRole('log', { name: 'Registro de la escena' });

  await test.step('lo que ya estaba al abrir la Mesa no rueda', async () => {
    await expect(log.getByRole('article').first()).toBeVisible();
    await expect(overlay).toHaveCount(0);
  });

  await test.step('pregunta de Destino: el d100 son dos d10', async () => {
    await page.getByRole('textbox', { name: 'Pregunta al GM' }).fill('¿Nos esperan en el puente?');
    await page.getByRole('button', { name: 'Tirar', exact: true }).click();
    await expect(overlay).toHaveAttribute('data-state', 'rolling');
    // Mientras ruedan, ni el pie ni la tarjeta adelantan el resultado.
    await expect(overlay.getByText(/La Tabla del Destino/)).toBeHidden();
    // Si la pregunta provoca además un evento sorpresa, hay dos tarjetas veladas: una por tirada.
    await expect(log.getByText('Los dados ruedan…').first()).toBeVisible();
    await expect(overlay).toHaveAttribute('data-state', 'settled', { timeout: 20_000 });
    await expect(log.getByRole('article', { name: 'Pregunta de Destino' }).last()).toContainText(
      '¿Nos esperan en el puente?',
    );
    const expected = (await overlay.getAttribute('data-expected')) ?? '';
    expect(expected).toMatch(/^\d0 \d( |$)/);
    await expect(overlay).toHaveAttribute('data-faces', expected);
    await expect(overlay.getByText(/La Tabla del Destino: \d+/)).toBeVisible();
    await expectFitsScreen(page, 'dados');
    // Se va sola tras unos segundos (tras el evento sorpresa, si lo hubo: también rueda).
    await expect(overlay).toHaveAttribute('data-state', 'idle', { timeout: 30_000 });
    await expect(log.getByText('Los dados ruedan…')).toHaveCount(0);
  });

  await test.step('dados del sistema: tres d6 con puntos', async () => {
    await openGmTool(page, 'Dados');
    const dialog = page.getByRole('dialog', { name: 'Tirar dados' });
    await dialog.getByRole('textbox', { name: 'Dados' }).fill('3d6+1');
    await dialog.getByRole('textbox', { name: 'Para qué' }).fill('Forzar la reja');
    await dialog.getByRole('button', { name: 'Tirar' }).click();
    await expect(overlay).toHaveAttribute('data-state', 'settled', { timeout: 20_000 });
    const expected = (await overlay.getAttribute('data-expected')) ?? '';
    expect(expected).toMatch(/^[1-6] [1-6] [1-6]$/);
    await expect(overlay).toHaveAttribute('data-faces', expected);
    await expect(overlay.getByText(/d6: [1-6], [1-6], [1-6]/)).toBeVisible();
  });

  await test.step('«Saltar» la quita al momento', async () => {
    await expect(overlay).toHaveAttribute('data-state', 'idle', { timeout: 10_000 });
    await openGmTool(page, 'Dados');
    const dialog = page.getByRole('dialog', { name: 'Tirar dados' });
    await dialog.getByRole('textbox', { name: 'Dados' }).fill('1d20');
    await dialog.getByRole('button', { name: 'Tirar' }).click();
    await expect(overlay).toHaveAttribute('data-state', 'rolling');
    await overlay.getByRole('button', { name: 'Saltar', includeHidden: true }).click();
    await expect(overlay).toHaveAttribute('data-state', 'idle');
  });

  await test.step('en Ajustes, «Nunca» los apaga', async () => {
    const table = page.url();
    await page.goto('/settings');
    const select = page.getByRole('combobox', { name: 'Dados, combate y viajes en 3D' });
    await expect(select).toHaveValue('auto');
    await select.selectOption('off');
    await page.goto(table);
    await page.getByRole('textbox', { name: 'Pregunta al GM' }).fill('¿Llueve?');
    await page.getByRole('button', { name: 'Tirar', exact: true }).click();
    await expect(log.getByRole('article', { name: 'Pregunta de Destino' }).last()).toContainText(
      '¿Llueve?',
    );
    await expect(overlay).toHaveCount(0);
  });

  expect(errors).toEqual([]);
});
