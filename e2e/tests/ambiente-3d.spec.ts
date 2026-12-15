/**
 * Ambiente de mesa (docs/09 §4): detrás de la Mesa, una vela y niebla que siguen al Caos. Se pinta
 * solo con la pestaña a la vista y se apaga desde Ajustes.
 *
 * En CI el WebGL es por software y, en Automático, el ambiente se queda apagado para no gastar:
 * esta prueba lo pone en «Siempre». Los dados se apagan para no cargar dos escenas a la vez.
 */
import { expect, type Page, test } from '@playwright/test';
import { devLogin, dismissPlayGuide, openLists, watchErrors } from './helpers.ts';

test.use({ reducedMotion: 'no-preference' });

/** Simula que la pestaña se oculta o vuelve a la vista. */
async function setTabHidden(page: Page, hidden: boolean): Promise<void> {
  await page.evaluate((value) => {
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => (value ? 'hidden' : 'visible'),
    });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);
}

test('el ambiente sigue al Caos, se para con la pestaña oculta y se puede apagar', async ({
  page,
}) => {
  const errors = watchErrors(page);
  await devLogin(page, 'Vela');
  const webgl2 = await page.evaluate(
    () => document.createElement('canvas').getContext('webgl2') !== null,
  );
  test.skip(!webgl2, 'Este navegador no tiene WebGL 2');

  await test.step('en Ajustes, «Ambiente 3D» va aparte de los dados', async () => {
    await page.goto('/settings');
    await page.getByRole('combobox', { name: 'Dados, combate y viajes en 3D' }).selectOption('off');
    const ambience = page.getByRole('combobox', { name: 'Ambiente 3D' });
    await expect(ambience).toHaveValue('auto');
    await ambience.selectOption('on');
    await expect(page.getByTestId('ambience-status')).toContainText('una vela alumbra la madera');
  });

  await page.goto('/');
  await page.getByRole('link', { name: 'Nueva campaña' }).first().click();
  await page.getByRole('button', { name: 'Siguiente' }).click();
  await page.getByRole('button', { name: 'Empezar ya con valores por defecto' }).click();
  await dismissPlayGuide(page);
  const layer = page.getByTestId('ambience');

  await test.step('detrás de la Mesa, con el Caos inicial (5 de 9)', async () => {
    await expect(layer).toHaveAttribute('data-state', 'running', { timeout: 20_000 });
    await expect(layer).toHaveAttribute('data-level', '0.50');
    await expect(layer).toHaveAttribute('aria-hidden', 'true');
    await expect(layer.locator('canvas')).toHaveCount(1);
    // No tapa nada: se sigue escribiendo y tirando.
    await page.getByRole('textbox', { name: 'Pregunta al GM' }).fill('¿Arde la vela?');
    await page.getByRole('button', { name: 'Tirar', exact: true }).click();
    await expect(
      page.getByRole('log', { name: 'Registro de la escena' }).getByRole('article', {
        name: 'Pregunta de Destino',
      }),
    ).toContainText('¿Arde la vela?');
  });

  await test.step('el Caos a 9 lo lleva al máximo', async () => {
    await openLists(page);
    await page.getByRole('button', { name: 'Cambiar el Caos a mano' }).click();
    const dialog = page.getByRole('dialog', { name: 'Ajustar el Factor de Caos a mano' });
    await dialog.getByRole('combobox', { name: 'Nuevo valor' }).selectOption('9');
    await dialog.getByRole('textbox', { name: 'Motivo' }).fill('La tormenta arrecia');
    await dialog.getByRole('button', { name: 'Ajustar' }).click();
    await expect(dialog).toBeHidden();
    await expect(layer).toHaveAttribute('data-level', '1.00');
  });

  await test.step('con la pestaña oculta no se pinta', async () => {
    await setTabHidden(page, true);
    await expect(layer).toHaveAttribute('data-state', 'paused');
    await setTabHidden(page, false);
    await expect(layer).toHaveAttribute('data-state', 'running');
  });

  await test.step('«Nunca» lo quita', async () => {
    const table = page.url();
    await page.goto('/settings');
    await page.getByRole('combobox', { name: 'Ambiente 3D' }).selectOption('off');
    await page.goto(table);
    await expect(page.getByRole('textbox', { name: 'Pregunta al GM' })).toBeVisible();
    await expect(layer).toHaveCount(0);
  });

  expect(errors).toEqual([]);
});
