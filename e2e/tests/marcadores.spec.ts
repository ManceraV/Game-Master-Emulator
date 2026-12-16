/**
 * Marcadores de progreso (docs/02 §2.9): la jugadora pone un marcador al hilo central, anota
 * avances hasta que el marcador provoca un Punto crítico, lo llena al cerrar la escena y la escena
 * siguiente abre con la Conclusión, sin probarla.
 */
import { expect, type Page, test } from '@playwright/test';
import { devLogin, dismissPlayGuide, expectFitsScreen, openLists, watchErrors } from './helpers.ts';

/** Panel de marcadores: en el ordenador, la columna izquierda; en el móvil, la hoja de listas. */
async function tracksPanel(page: Page) {
  await openLists(page);
  return page.getByRole('region', { name: 'Marcadores de progreso' }).last();
}

async function closeSheet(page: Page): Promise<void> {
  const sheet = page.getByRole('dialog');
  if (await sheet.isVisible()) await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
}

test('un marcador lleva el hilo hasta su Conclusión', async ({ page }) => {
  const errors = watchErrors(page);
  await devLogin(page, 'Ilse');
  await page.getByRole('link', { name: 'Nueva campaña' }).first().click();
  await page.getByRole('button', { name: 'Siguiente' }).click();
  await page.getByRole('button', { name: 'Empezar ya con valores por defecto' }).click();
  await dismissPlayGuide(page);
  const adventureId = /\/adventures\/([0-9a-f-]+)/.exec(page.url())?.[1] ?? '';
  const log = page.getByRole('log', { name: 'Registro de la escena' });

  await test.step('el hilo central recibe un marcador', async () => {
    const status = await page.evaluate(async (id) => {
      const response = await fetch(`/api/v1/adventures/${id}/lists`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ op: 'create', list: 'threads', name: 'Encontrar al traidor' }),
      });
      return response.status;
    }, adventureId);
    expect(status).toBe(200);
    await page.reload();
    await expect(log.getByRole('article', { name: 'Primera escena' })).toBeVisible();

    const panel = await tracksPanel(page);
    await expect(panel).toContainText('lleva un hilo importante hasta su desenlace');
    await panel.getByRole('button', { name: '+ Marcador' }).click();
    const dialog = page.getByRole('dialog', { name: 'Nuevo marcador de progreso' });
    await expect(dialog.getByLabel('Hilo')).toHaveValue(/.+/);
    await dialog.getByRole('radio', { name: /^10\/10/ }).click();
    await expectFitsScreen(page, 'nuevo marcador');
    await dialog.getByRole('button', { name: 'Crear marcador' }).click();
    await expect(dialog).toBeHidden();
    await expect(
      panel.getByRole('meter', { name: 'Encontrar al traidor: 0 de 10 puntos' }),
    ).toBeVisible();
    await closeSheet(page);
  });

  await test.step('los avances cruzan la fase y el marcador provoca un Punto crítico', async () => {
    const panel = await tracksPanel(page);
    const advance = panel.getByRole('button', { name: '+2 Avance: Encontrar al traidor' });
    for (const points of [2, 4]) {
      await advance.click();
      await expect(
        panel.getByRole('meter', { name: `Encontrar al traidor: ${String(points)} de 10 puntos` }),
      ).toBeVisible();
    }
    await advance.click();
    // 6 puntos cruzan la fase 1 sin Punto crítico: evento sorpresa y +2.
    await expect(
      panel.getByRole('meter', { name: 'Encontrar al traidor: 8 de 10 puntos' }),
    ).toBeVisible();
    await expect(panel.getByText('Fase 1: ya tuvo su Punto crítico')).toBeAttached();

    // La búsqueda de pistas nunca baja de 50/50.
    await panel.getByRole('button', { name: 'Descubrir: Encontrar al traidor' }).click();
    const discover = page.getByRole('dialog', { name: 'Descubrir: Encontrar al traidor' });
    await expect(discover.getByLabel('Probabilidad').getByRole('option')).toHaveCount(5);
    await page.keyboard.press('Escape');
    await expect(discover).toBeHidden();
    await closeSheet(page);

    const flashpoint = log
      .getByRole('article', { name: 'Evento Aleatorio' })
      .filter({ hasText: 'Por un Punto crítico del marcador' });
    await expect(flashpoint).toContainText('Encontrar al traidor');
    await expectFitsScreen(page, 'Punto crítico');
  });

  await test.step('al cerrar la escena se llena: la siguiente es la Conclusión', async () => {
    await page.getByRole('button', { name: 'Cerrar escena' }).click();
    const dialog = page.getByRole('dialog', { name: 'Cerrar la escena 1' });
    await dialog.getByRole('button', { name: 'Un avance más en Encontrar al traidor' }).click();
    await expect(dialog).toContainText('¡Se llena! La escena siguiente será su Conclusión.');
    const thread = dialog.getByRole('radiogroup', { name: 'Cambio para Encontrar al traidor' });
    await expect(thread.getByRole('radio', { name: 'Protegido por su marcador' })).toBeDisabled();
    await dialog.getByRole('radio', { name: 'Sí, tuvo el control' }).click();
    await expectFitsScreen(page, 'cierre con marcador');
    await dialog.getByRole('button', { name: 'Cerrar escena' }).click();
    await expect(dialog).toBeHidden();

    await page
      .getByRole('textbox', { name: '¿Cómo crees que empieza la siguiente escena?' })
      .fill('El traidor, al descubierto');
    await page.getByRole('button', { name: 'Probar la escena' }).click();
    await expect(log.getByRole('article', { name: 'Prueba de escena' })).toContainText(
      'La escena 2 es la Conclusión del marcador',
    );
    await expect(
      log
        .getByRole('article', { name: 'Evento Aleatorio' })
        .filter({ hasText: 'Por la Conclusión del marcador' }),
    ).toBeVisible();

    const panel = await tracksPanel(page);
    await expect(panel.getByText('Concluido')).toBeVisible();
    await expect(panel.getByRole('button', { name: /^Descubrir/ })).toHaveCount(0);
    await closeSheet(page);
  });

  expect(errors).toEqual([]);
});
