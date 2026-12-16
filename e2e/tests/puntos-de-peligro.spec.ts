/**
 * Puntos de Peligro y sesiones (docs/02 §2.11): con los puntos activados en los ajustes, la
 * jugadora empieza una sesión, gasta un punto para salvar a su personaje y, en la sesión
 * siguiente, los recupera.
 */
import { expect, type Page, test } from '@playwright/test';
import { devLogin, dismissPlayGuide, expectFitsScreen, openLists, watchErrors } from './helpers.ts';

async function perilPanel(page: Page) {
  await openLists(page);
  return page.getByRole('region', { name: 'Puntos de Peligro' }).last();
}

async function closeSheet(page: Page): Promise<void> {
  const sheet = page.getByRole('dialog');
  if (await sheet.isVisible()) await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
}

test('un Punto de Peligro salva al personaje y vuelve con la sesión siguiente', async ({
  page,
}) => {
  const errors = watchErrors(page);
  await devLogin(page, 'Ilse');
  await page.getByRole('link', { name: 'Nueva campaña' }).first().click();
  await page.getByRole('button', { name: 'Siguiente' }).click();
  await page.getByRole('button', { name: 'Empezar ya con valores por defecto' }).click();
  await dismissPlayGuide(page);
  const adventureId = /\/adventures\/([0-9a-f-]+)/.exec(page.url())?.[1] ?? '';
  const log = page.getByRole('log', { name: 'Registro de la escena' });

  await test.step('los ajustes activan 2 puntos que se reponen cada sesión', async () => {
    const status = await page.evaluate(async (id) => {
      const state = (await (await fetch(`/api/v1/adventures/${id}`)).json()) as {
        campaign: { id: string };
        ruleSettings: Record<string, unknown>;
      };
      const response = await fetch(`/api/v1/campaigns/${state.campaign.id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          ruleSettings: {
            ...state.ruleSettings,
            perilPoints: { enabled: true, quantity: 2, replenishEachSession: true },
          },
        }),
      });
      return response.status;
    }, adventureId);
    expect(status).toBe(200);
    await page.reload();
    await expect(log.getByRole('article', { name: 'Primera escena' })).toBeVisible();
  });

  await test.step('empieza la sesión y gasta un punto', async () => {
    const panel = await perilPanel(page);
    await expect(
      panel.getByRole('meter', { name: 'Te quedan 2 de 2 Puntos de Peligro' }),
    ).toBeVisible();
    await panel.getByRole('button', { name: 'Empezar sesión' }).click();
    await expect(panel.getByText('Sesión 1 en curso')).toBeVisible();

    await panel.getByRole('button', { name: 'Gastar uno' }).click();
    const dialog = page.getByRole('dialog', { name: 'Gastar un Punto de Peligro' });
    await dialog.getByLabel('Qué cambia').fill('El puente cede y caigo al río');
    await expectFitsScreen(page, 'gastar Punto de Peligro');
    await dialog.getByRole('button', { name: 'Gastar (quedará 1)' }).click();
    await expect(dialog).toBeHidden();
    await expect(
      panel.getByRole('meter', { name: 'Te quedan 1 de 2 Puntos de Peligro' }),
    ).toBeVisible();
    await closeSheet(page);
    await expect(log.getByRole('article', { name: 'Punto de Peligro', exact: true })).toContainText(
      'Lo que cambia: El puente cede y caigo al río.',
    );
  });

  await test.step('la sesión siguiente los repone', async () => {
    const panel = await perilPanel(page);
    await panel.getByRole('button', { name: 'Terminar sesión' }).click();
    await expect(panel.getByText('Sin sesión abierta')).toBeVisible();
    await panel.getByRole('button', { name: 'Empezar sesión' }).click();
    await expect(panel.getByText('Sesión 2 en curso')).toBeVisible();
    await expect(
      panel.getByRole('meter', { name: 'Te quedan 2 de 2 Puntos de Peligro' }),
    ).toBeVisible();
    await closeSheet(page);
    await expect(
      log
        .getByRole('article', { name: 'Sesión de juego' })
        .filter({ hasText: 'Empieza la sesión 2' }),
    ).toContainText('Recuperas tus Puntos de Peligro: 1 → 2.');
    await expectFitsScreen(page, 'sesión con Puntos de Peligro');
  });

  expect(errors).toEqual([]);
});
