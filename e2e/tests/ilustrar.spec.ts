/**
 * Ilustrar un momento (docs/04 D26, docs/10): desde una tarjeta o desde las herramientas, la imagen
 * aparece en la Mesa cuando está lista y se queda en el diario y en el álbum de la campaña. Pinta un
 * servicio de mentira (fake-openai.ts).
 */
import { expect, type Page, test } from '@playwright/test';
import {
  devLogin,
  dismissPlayGuide,
  expectFitsScreen,
  openGmTool,
  watchErrors,
} from './helpers.ts';

const figure = (page: Page, caption: string) =>
  page.getByRole('figure', { name: `Ilustración: ${caption}` });

/** La imagen no solo está en la página: se descargó y se ve. */
async function expectPainted(page: Page, caption: string): Promise<void> {
  await expect(figure(page, caption)).toHaveAttribute('data-status', 'ready', { timeout: 20_000 });
  const image = figure(page, caption).locator('img');
  await image.scrollIntoViewIfNeeded();
  await expect
    .poll(() => image.evaluate((img) => (img as HTMLImageElement).naturalWidth))
    .toBeGreaterThan(0);
}

test('ilustra un momento y lo guarda en el diario y en el álbum', async ({ page }) => {
  const errors = watchErrors(page);
  await devLogin(page, 'Iluminada');
  await page.getByRole('link', { name: 'Nueva campaña' }).first().click();
  await page.getByRole('button', { name: 'Siguiente' }).click();
  await page.getByRole('button', { name: 'Empezar ya con valores por defecto' }).click();
  await dismissPlayGuide(page);
  const log = page.getByRole('log', { name: 'Registro de la escena' });
  const dialog = page.getByRole('dialog', { name: 'Ilustrar un momento' });
  const description = dialog.getByLabel(/¿Qué se ve\?/);

  await test.step('desde la tarjeta de una pregunta', async () => {
    await page.getByRole('textbox', { name: 'Pregunta al GM' }).fill('¿Se ve el valle?');
    await page.keyboard.press('Enter');
    const card = log.getByRole('article', { name: 'Pregunta de Destino' });
    await card.getByRole('button', { name: 'Acciones de la tarjeta' }).click();
    await log.getByRole('button', { name: 'Ilustrar este momento…' }).click();
    await expect(description).toHaveValue('¿Se ve el valle?');
    await description.fill('Un valle al atardecer, visto desde una loma. Humo a lo lejos.');
    await dialog.getByLabel('Estilo').selectOption({ label: 'Tinta' });
    await expect(dialog).toContainText(/La pinta ChatGPT \(OpenAI\)\. Este mes: \d+ de 60/);
    await expectFitsScreen(page, 'pedir una ilustración');
    await dialog.getByRole('button', { name: 'Pintar' }).click();
    await expect(dialog).toBeHidden();
  });

  const caption = 'Un valle al atardecer, visto desde una loma.';
  await test.step('se pinta sin parar la partida y aparece sola', async () => {
    await expect(figure(page, caption)).toContainText('Pintando…');
    await expectPainted(page, caption);
    await expectFitsScreen(page, 'ilustración en la mesa');
  });

  await test.step('en grande se lee lo que se pidió y se corrige el pie', async () => {
    await page.getByRole('button', { name: `Ver en grande: ${caption}` }).press('Enter');
    const view = page.getByRole('dialog', { name: 'Ilustración', exact: true });
    await view.getByText('Qué se pidió').click();
    await expect(view).toContainText('Humo a lo lejos.');
    await expect(view).toContainText('gpt-image-2.6-flare');
    await expect(view.getByRole('link', { name: 'Descargar' })).toHaveAttribute(
      'href',
      /\/api\/v1\/illustrations\/.+\/image$/,
    );
    await view.getByLabel('Pie de la imagen').fill('El valle de Bree');
    await view.getByRole('button', { name: 'Guardar' }).click();
    await expectFitsScreen(page, 'ilustración en grande');
    await page.keyboard.press('Escape');
    await expectPainted(page, 'El valle de Bree');
  });

  await test.step('si el servicio no quiere, se describe de otra forma', async () => {
    await openGmTool(page, 'Ilustrar');
    await description.fill('Algo prohibido');
    await dialog.getByRole('button', { name: 'Pintar' }).click();
    const refused = figure(page, 'Algo prohibido');
    await expect(refused).toContainText('no quiso pintar esto por sus normas', { timeout: 20_000 });
    await expectFitsScreen(page, 'ilustración rechazada');
    await refused.getByRole('button', { name: 'Describirla de otra forma…' }).click();
    await expect(description).toHaveValue('Algo prohibido');
    await description.fill('Una hoguera en la loma');
    await dialog.getByRole('button', { name: 'Pintar' }).click();
    await expect(refused).toBeHidden();
    await expectPainted(page, 'Una hoguera en la loma');
  });

  const adventureId = new URL(page.url()).pathname.split('/')[2] ?? '';
  await test.step('está en el diario', async () => {
    await page.goto(`/adventures/${adventureId}/journal`);
    await expectPainted(page, 'El valle de Bree');
    await expectFitsScreen(page, 'ilustración en el diario');
  });

  await test.step('y en el álbum de la campaña', async () => {
    const response = await page.request.get(`/api/v1/adventures/${adventureId}`);
    const { campaign } = (await response.json()) as { campaign: { id: string } };
    await page.goto(`/campaigns/${campaign.id}`);
    await page.getByRole('tab', { name: 'Álbum' }).click();
    await expectPainted(page, 'El valle de Bree');
    await expectFitsScreen(page, 'álbum');
  });

  expect(errors).toEqual([]);
});
