/**
 * Viaje de The One Ring (docs/09 §6): el panel «Viaje» traza la ruta entre dos lugares de Eriador,
 * la Tirada de Marcha hace avanzar a la Compañía y cada suceso queda marcado donde ocurre. Con los
 * efectos 3D, arriba hay una maqueta de Eriador; sin ellos, la tira de la ruta dice lo mismo.
 */
import { expect, type Page, test } from '@playwright/test';
import { devLogin, dismissPlayGuide, expectFitsScreen, watchErrors } from './helpers.ts';
import { createHero, next } from './tor-helpers.ts';

/** «Viaje»: en el ordenador, en la barra; en el móvil, dentro de la hoja de herramientas. */
async function openJourney(page: Page): Promise<void> {
  const group = page.getByRole('group', { name: 'Herramientas de The One Ring' });
  const button = group.getByRole('button', { name: 'Viaje', exact: true });
  if (await button.isVisible()) {
    await button.click();
    return;
  }
  await group.getByRole('button', { name: 'The One Ring' }).click();
  await page
    .getByRole('dialog', { name: 'Herramientas de The One Ring' })
    .getByRole('button', { name: /^Viaje/ })
    .click();
}

async function companyAtTheTable(page: Page, title: string): Promise<void> {
  await page.getByRole('link', { name: 'Nueva campaña' }).first().click();
  await next(page);
  await page.getByRole('textbox', { name: /Sistema de rol/ }).fill('anillo');
  await page.getByRole('button', { name: 'The One Ring — modo Strider (sin GM)' }).click();
  await page.getByRole('textbox', { name: 'Título' }).fill(title);
  await page.getByRole('button', { name: 'Empezar ya con valores por defecto' }).click();
  await createHero(page, { culture: /^Bardianos/, row: 2, name: 'Bain', player: 'Ana' });
  await page.getByRole('link', { name: 'Ir a la Mesa' }).click();
  await dismissPlayGuide(page);
}

/** Prepara el viaje de Bree a Rivendel en otoño. */
async function setOut(page: Page): Promise<void> {
  const dialog = page.getByRole('dialog', { name: 'Viaje' });
  await dialog.getByRole('combobox', { name: 'Desde' }).fill('Bree');
  await dialog.getByRole('combobox', { name: 'Hasta' }).fill('Rivendel');
  await expect(dialog.getByText('En el mapa: Rivendel')).toBeVisible();
  await expect(dialog.getByText(/^29 hexágonos · unos 29 días$/)).toBeVisible();
  await expect(dialog.getByText(/^2 etapas/)).toBeVisible();
  await dialog.getByRole('radio', { name: 'Otoño o invierno' }).click();
  await dialog.getByRole('button', { name: 'Emprender el viaje' }).click();
}

test.describe('con los efectos 3D', () => {
  test.use({ reducedMotion: 'no-preference' });

  test('la Compañía recorre la maqueta de Eriador', async ({ page }) => {
    const errors = watchErrors(page);
    await devLogin(page, 'Gilraen');
    const webgl2 = await page.evaluate(
      () => document.createElement('canvas').getContext('webgl2') !== null,
    );
    test.skip(!webgl2, 'Este navegador no tiene WebGL 2');
    await companyAtTheTable(page, 'Camino de Rivendel');

    await openJourney(page);
    const setup = page.getByRole('dialog', { name: 'Viaje' });
    const map = page.getByTestId('journey-map');

    await test.step('la maqueta enseña Eriador y la ruta que se elige', async () => {
      await expect(map).toHaveAttribute('data-state', 'idle', { timeout: 30_000 });
      await expect(map.locator('canvas')).toBeVisible();
      await setOut(page);
    });

    const dialog = page.getByRole('dialog', { name: 'Bree → Rivendel' });
    const overlay = page.getByTestId('dice-overlay');

    await test.step('el viaje empieza en Bree, con la ruta en el mapa y en la tira', async () => {
      await expect(setup).toBeHidden();
      await expect(dialog.getByText('Hexágono 0 de 29')).toBeVisible();
      const route = dialog.getByRole('list', { name: 'Ruta del viaje' });
      await expect(route).toContainText('Bree');
      await expect(route).toContainText('Rivendel');
      const labels = map.getByTestId('map-labels');
      await expect(labels.getByText('Rivendel', { exact: true })).toBeVisible();
      await expect(labels.getByText('Bree', { exact: true })).toBeVisible();
      await expectFitsScreen(page, 'panel de viaje');
    });

    await test.step('la Marcha espera a los dados y después mueve a la Compañía', async () => {
      await dialog.getByRole('button', { name: 'Tirar VIAJAR' }).click();
      await expect(overlay).toHaveAttribute('data-state', 'rolling');
      // Mientras ruedan, la Compañía no se mueve: no se adelanta cuánto avanza.
      await expect(dialog.getByText('Hexágono 0 de 29')).toBeVisible();
      await expect(map).toHaveAttribute('data-state', 'idle');
      await expect(overlay).toHaveAttribute('data-state', 'settled', { timeout: 20_000 });
      await expect(map).toHaveAttribute('data-state', 'animating');
      await expect(map).toHaveAttribute('data-state', 'idle', { timeout: 15_000 });
      await expect(dialog.getByText(/^Hexágono ([1-9]|1\d) de 29$/)).toBeVisible();
      await expect(dialog.getByText(/Toca el suceso de viaje aquí/)).toBeVisible();
    });

    await test.step('el suceso queda marcado donde ocurre', async () => {
      await dialog.getByRole('button', { name: 'Tirar el suceso aquí' }).click();
      await expect(overlay).toHaveAttribute('data-state', 'settled', { timeout: 20_000 });
      await expect(dialog.getByRole('status')).toContainText(/\(hexágono \d+\)/);
      await expect(dialog.getByText('Sigan con la Tirada de Marcha.')).toBeVisible();
    });

    await test.step('en la Mesa, un aviso recuerda el viaje', async () => {
      // El primer Escape quita los dados; el segundo cierra el panel.
      await page.keyboard.press('Escape');
      await expect(overlay).toHaveAttribute('data-state', 'idle');
      await expect(dialog).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
      await expect(page.getByText(/De viaje: Bree → Rivendel · hexágono \d+ de 29$/)).toBeVisible();
      await page.getByRole('button', { name: 'Abrir el viaje' }).click();
      await expect(dialog).toBeVisible();
    });

    expect(errors).toEqual([]);
  });
});

test('sin 3D, la tira de la ruta lleva el viaje', async ({ page }) => {
  const errors = watchErrors(page);
  await devLogin(page, 'Halbarad');
  await companyAtTheTable(page, 'Camino sin maqueta');
  await openJourney(page);
  await setOut(page);

  const dialog = page.getByRole('dialog', { name: 'Bree → Rivendel' });
  await expect(dialog.getByText('Hexágono 0 de 29')).toBeVisible();
  // Con menos movimiento no hay maqueta: la tira y el estado lo dicen todo.
  await expect(page.getByTestId('journey-map')).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Tirar VIAJAR' }).click();
  await expect(dialog.getByText(/^Hexágono ([1-9]|1\d) de 29$/)).toBeVisible();
  await expect(dialog.getByRole('status')).toContainText('Tirada de Marcha');

  await test.step('corregir y terminar el viaje', async () => {
    await dialog.getByText('Corregir el viaje').click();
    await dialog.getByRole('spinbutton', { name: 'Hexágono al que llegaron' }).fill('29');
    await dialog.getByRole('button', { name: 'Guardar' }).click();
    await expect(dialog.getByText(/¡Llegaron a Rivendel!/)).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Bain tira VIAJAR' })).toBeVisible();
    await dialog.getByRole('button', { name: 'Terminar el viaje' }).click();
    await dialog.getByRole('button', { name: 'Sí, terminar' }).click();
    await expect(page.getByRole('dialog', { name: 'Viaje' })).toBeVisible();
  });

  expect(errors).toEqual([]);
});
