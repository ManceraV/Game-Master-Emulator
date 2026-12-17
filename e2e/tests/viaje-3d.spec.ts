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

    await test.step('una Zona Peligrosa se pinta en el mapa, con su nombre', async () => {
      const zones = dialog.locator('summary', { hasText: 'Zonas Peligrosas' });
      await zones.click();
      await dialog.getByRole('textbox', { name: 'Nombre (opcional)' }).fill('Bosque de los Trolls');
      await dialog.getByRole('spinbutton', { name: 'Del hexágono' }).fill('21');
      await dialog.getByRole('spinbutton', { name: 'Al hexágono' }).fill('25');
      await dialog.getByRole('button', { name: 'Añadir zona' }).click();
      await expect(map.getByTestId('map-peril')).toHaveText('⚠ Bosque de los Trolls');
      await expect(map.getByTestId('map-peril')).toBeVisible();
      await zones.click();
      await map.scrollIntoViewIfNeeded();
      await expectFitsScreen(page, 'Zona Peligrosa en el mapa');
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
      // Casi todos los sucesos piden una tirada; un Encuentro Notable, no.
      await expect(
        dialog.getByText(/^(Hagan la tirada que pide el suceso|Sigan con la Tirada de Marcha)\.$/),
      ).toBeVisible();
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

test('a caballo, por una Zona Peligrosa, y la tirada que pide cada suceso', async ({ page }) => {
  const errors = watchErrors(page);
  await devLogin(page, 'Haleth');
  await companyAtTheTable(page, 'El Bosque Viejo');
  await openJourney(page);

  await test.step('un viaje contado a mano, a caballo', async () => {
    const setup = page.getByRole('dialog', { name: 'Viaje' });
    await setup.getByRole('combobox', { name: 'Desde' }).fill('La aldea');
    await setup.getByRole('combobox', { name: 'Hasta' }).fill('La cabaña');
    await setup.getByRole('spinbutton', { name: 'Hexágonos hasta el destino' }).fill('18');
    await setup.getByRole('radio', { name: 'A caballo' }).click();
    await setup.getByRole('button', { name: 'Emprender el viaje' }).click();
  });

  const dialog = page.getByRole('dialog', { name: 'La aldea → La cabaña' });
  await expect(dialog.getByText('A caballo', { exact: true }).first()).toBeVisible();

  await test.step('se marca una Zona Peligrosa', async () => {
    await dialog.locator('summary', { hasText: 'Zonas Peligrosas' }).click();
    await dialog.getByRole('textbox', { name: 'Nombre (opcional)' }).fill('El Bosque Viejo');
    await dialog.getByRole('spinbutton', { name: 'Del hexágono' }).fill('1');
    await dialog.getByRole('spinbutton', { name: 'Al hexágono' }).fill('3');
    await dialog.getByRole('button', { name: 'Añadir zona' }).click();
    await expect(dialog.getByRole('list', { name: 'Zonas Peligrosas' })).toContainText(
      'El Bosque Viejo (hexágonos 1-3, Peligro 1)',
    );
    await dialog.locator('summary', { hasText: 'Zonas Peligrosas' }).click();
  });

  await test.step('la Compañía se detiene al entrar', async () => {
    await dialog.getByRole('button', { name: 'Tirar VIAJAR' }).click();
    await expect(
      dialog.getByText('Están en El Bosque Viejo: falta 1 suceso para poder salir.'),
    ).toBeVisible();
    await expect(dialog.getByText('Hexágono 1 de 18')).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Tirar VIAJAR' })).toHaveCount(0);
    await expectFitsScreen(page, 'Zona Peligrosa');
  });

  await test.step('tras el suceso y su tirada, se puede salir', async () => {
    await dialog.getByRole('button', { name: 'Tirar el suceso aquí' }).click();
    await expect(dialog.getByRole('button', { name: 'Tirar VIAJAR' })).toBeVisible();
    const resolve = dialog.getByRole('button', { name: /^Tirar (CAZA|EXPLORAR|ALERTA)$/ });
    if (await resolve.isVisible()) {
      await expect(dialog.getByText('(1 menos por el terreno difícil)')).toBeVisible();
      await expectFitsScreen(page, 'resolver el suceso');
      await resolve.click();
      await expect(resolve).toHaveCount(0);
    }
    await expect(dialog.getByText('Sigan con la Tirada de Marcha.')).toBeVisible();
    await dialog.getByRole('button', { name: 'Tirar VIAJAR' }).click();
    // Se cuenta desde el hexágono 4, el primero de fuera.
    await expect(dialog.getByText(/^Hexágono ([6-9]|1\d) de 18$/)).toBeVisible();
  });

  expect(errors).toEqual([]);
});
