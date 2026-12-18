/**
 * GM de la app (D37, docs/16): el dueño lo enciende en la campaña y la mesa le escribe en el chat
 * de la Mesa; Claude abre la escena, narra y contesta. Claude es de mentira (fake-anthropic.ts):
 * no se gasta nada ni sale nada a internet.
 */
import { expect, type Page, test } from '@playwright/test';
import { devLogin, dismissPlayGuide, expectFitsScreen, watchErrors } from './helpers.ts';

/** Captura en claro y en oscuro, para revisarlas a mano. */
async function shots(page: Page, name: string): Promise<void> {
  for (const theme of ['dark', 'light'] as const) {
    await page.evaluate((value) => {
      document.documentElement.dataset['theme'] = value;
    }, theme);
    await page.screenshot({ path: test.info().outputPath(`${name}-${theme}.png`) });
  }
}

test('el GM de la app dirige desde el chat de la Mesa', async ({ page }) => {
  const errors = watchErrors(page);
  await devLogin(page, `Ana ${test.info().project.name}`);
  const created = await page.request.post('/api/v1/campaigns', {
    headers: { origin: test.info().project.use.baseURL ?? '' },
    data: {
      kind: 'oneShot',
      title: `GM de la app ${test.info().project.name}`,
      rpgSystem: 'Fate',
    },
  });
  expect(created.status()).toBe(201);
  const { campaign, adventureId } = (await created.json()) as {
    campaign: { id: string };
    adventureId: string;
  };

  await test.step('el dueño lo enciende en la campaña, con la regla del conector a la vista', async () => {
    await page.goto(`/campaigns/${campaign.id}`);
    const card = page.getByTestId('gm-web-card');
    await expect(card).toContainText('Apagado');
    await card.getByRole('checkbox', { name: 'Encender el GM de la app en esta campaña' }).check();
    await expect(card).toContainText('Encendido');
    await expect(card).toContainText('solo puede mirar');
    await expect(card).toContainText('Gastado este mes');
    await expectFitsScreen(page, 'campaña con el GM de la app');
    await shots(page, 'campana');
  });

  await test.step('en la Mesa se le escribe y dice qué está haciendo', async () => {
    await page.goto(`/adventures/${adventureId}`);
    await dismissPlayGuide(page);
    const chat = page.getByTestId('gm-web-chat');
    await expect(chat).toContainText('Escríbanle al GM para empezar');
    await chat.getByRole('textbox', { name: 'Mensaje para el GM' }).fill('Bajamos al sótano.');
    await chat.getByRole('button', { name: 'Enviar' }).click();
    await expect(chat.getByRole('textbox', { name: 'Mensaje para el GM' })).toHaveValue('');
    await expect(chat).toContainText('Bajamos al sótano.');
    await expect(chat.getByRole('status')).toContainText('El GM está');
    await shots(page, 'mesa-pensando');
  });

  await test.step('abre la escena, narra en la mesa y contesta en el chat', async () => {
    const chat = page.getByTestId('gm-web-chat');
    await expect(chat).toContainText('Bajan con cuidado. ¿Qué hacen ahora?', { timeout: 20_000 });
    await expect(chat.getByRole('status')).toBeHidden();
    await expect(page.getByRole('article', { name: 'Primera escena' })).toBeVisible();
    await expect(page.getByText('El GM narra: Bajamos al sótano.').first()).toBeVisible();
    await expectFitsScreen(page, 'Mesa con el chat del GM');
    await shots(page, 'mesa-chat');
  });

  expect(errors).toEqual([]);
});
