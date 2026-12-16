/**
 * Corregir al GM (docs/04 D24): la jugadora le deja una corrección, vuelve a un punto anterior de
 * la aventura, ve plegado lo que se deshizo y lo recupera.
 */
import { expect, test } from '@playwright/test';
import { devLogin, dismissPlayGuide, expectFitsScreen, watchErrors } from './helpers.ts';

test('corrige al GM, vuelve atrás y recupera lo deshecho', async ({ page }) => {
  const errors = watchErrors(page);
  await devLogin(page, 'Ilduara');
  await page.getByRole('link', { name: 'Nueva campaña' }).first().click();
  await page.getByRole('button', { name: 'Siguiente' }).click();
  await page.getByRole('button', { name: 'Empezar ya con valores por defecto' }).click();
  await dismissPlayGuide(page);
  const log = page.getByRole('log', { name: 'Registro de la escena' });
  const cardOf = (question: string) =>
    log.getByRole('article', { name: 'Pregunta de Destino' }).filter({ hasText: question });
  const correct = page.getByRole('button', { name: 'Corregir', exact: true });
  const dialog = page.getByRole('dialog', { name: 'Corregir la historia' });

  await test.step('pregunta dos cosas', async () => {
    for (const question of ['¿Hay guardias?', '¿Está abierta la reja?']) {
      await page.getByRole('textbox', { name: 'Pregunta al GM' }).fill(question);
      await page.keyboard.press('Enter');
      await expect(cardOf(question)).toBeVisible();
    }
  });

  await test.step('le deja una corrección al GM y la da por resuelta', async () => {
    await correct.click();
    await dialog.getByRole('radio', { name: /^Decírselo al GM/ }).check();
    await dialog.getByLabel(/¿Qué debe cambiar\?/).fill('Los guardias son dos, no tres');
    await expectFitsScreen(page, 'corregir al GM');
    await dialog.getByRole('button', { name: 'Enviar al GM' }).click();
    await expect(dialog).toBeHidden();
    const pending = page.getByRole('list', { name: 'Correcciones pendientes para el GM' });
    await expect(pending).toContainText('Los guardias son dos, no tres');
    await pending.getByRole('button', { name: 'Ya está' }).click();
    await expect(pending).toBeHidden();
  });

  await test.step('cierra la escena y se arrepiente', async () => {
    await page.getByRole('button', { name: 'Cerrar escena' }).click();
    const close = page.getByRole('dialog', { name: /^Cerrar la escena/ });
    await close.getByRole('radio', { name: /^Sí, tuvo/ }).check();
    await close.getByRole('button', { name: 'Cerrar escena' }).click();
    await expect(page.getByLabel('¿Cómo crees que empieza la siguiente escena?')).toBeVisible();

    const card = cardOf('¿Está abierta la reja?');
    await card.getByRole('button', { name: 'Acciones de la tarjeta' }).click();
    await log.getByRole('button', { name: 'Volver a antes de esto…' }).click();
    await expect(dialog.getByRole('status')).toContainText(/Se deshacen \d+ jugadas\./);
    await expect(dialog.getByRole('status')).toContainText('queda en la escena 1, abierta');
    await dialog.getByLabel(/¿Qué debería pasar en su lugar\?/).fill('Nadie tocó la reja');
    await expectFitsScreen(page, 'volver atrás');
    await dialog.getByRole('button', { name: 'Volver a este punto' }).click();
    await expect(dialog).toBeHidden();
  });

  await test.step('la escena 1 sigue abierta y lo deshecho queda plegado', async () => {
    await expect(page.getByText(/^Escena 1 · /).first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Cerrar escena' })).toBeVisible();
    await expect(log.getByText(/jugadas deshechas · Nadie tocó la reja/)).toBeVisible();
    await expect(cardOf('¿Está abierta la reja?')).toBeHidden();
    await expect(cardOf('¿Hay guardias?')).toBeVisible();
    await expectFitsScreen(page, 'lo deshecho');
  });

  await test.step('recupera lo deshecho', async () => {
    const back = log.getByRole('article', { name: 'Vuelta atrás' });
    await expect(back).toContainText('La historia vuelve a un punto anterior de la escena 1');
    await back.getByRole('button', { name: 'Acciones de la tarjeta' }).click();
    await log.getByRole('button', { name: 'Deshacer la vuelta atrás…' }).click();
    await dialog.getByRole('button', { name: 'Recuperarlo' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByLabel('¿Cómo crees que empieza la siguiente escena?')).toBeVisible();
    await expect(cardOf('¿Está abierta la reja?')).toBeVisible();
  });

  expect(errors).toEqual([]);
});
