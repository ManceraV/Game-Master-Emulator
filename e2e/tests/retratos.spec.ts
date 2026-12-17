/**
 * Retratos (docs/04 D29, docs/10): se pinta el de un personaje jugador, se sube el de otro, y los dos
 * acompañan a la ilustración en la que se los nombra. Pinta un servicio de mentira
 * (fake-openai.ts), que pone una figura por cada retrato que le llega.
 */
import { expect, type Locator, type Page, test } from '@playwright/test';
import {
  devLogin,
  dismissPlayGuide,
  expectFitsScreen,
  openGmTool,
  openLists,
  watchErrors,
} from './helpers.ts';

/** Un dibujo de 2400 × 1600, hecho en la página: más grande de lo que se guarda. */
async function drawing(page: Page): Promise<Buffer> {
  const url = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 2400;
    canvas.height = 1600;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('sin lienzo');
    context.fillStyle = '#7a8f6a';
    context.fillRect(0, 0, 2400, 1600);
    context.fillStyle = '#e8d8b0';
    context.beginPath();
    context.arc(1200, 600, 380, 0, Math.PI * 2);
    context.fill();
    context.fillRect(750, 1000, 900, 600);
    return canvas.toDataURL('image/png');
  });
  return Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
}

/** Medidas reales de la imagen: no basta con que esté en la página, tiene que haberse descargado. */
const sizeOf = (image: Locator) =>
  image.evaluate((img) => {
    const { naturalWidth, naturalHeight } = img as HTMLImageElement;
    return [naturalWidth, naturalHeight];
  });

test('los personajes tienen retrato y salen parecidos en las ilustraciones', async ({
  page,
}, testInfo) => {
  const errors = watchErrors(page);
  await devLogin(page, 'Retratista');
  const response = await page.request.post('/api/v1/campaigns', {
    headers: { origin: testInfo.project.use.baseURL ?? '' },
    data: {
      kind: 'campaign',
      title: 'La cripta de los retratos',
      rpgSystem: 'D&D 5e',
      genres: ['fantasy'],
      characters: [{ name: 'Berit', concept: 'enana guerrera' }],
      firstAdventure: { characters: ['Osric el Gris', 'Los bandidos'], threads: ['La llave'] },
    },
  });
  const { adventureId, campaign } = (await response.json()) as {
    adventureId: string;
    campaign: { id: string };
  };

  await test.step('se pinta el de un personaje jugador', async () => {
    await page.goto(`/campaigns/${campaign.id}`);
    await page.getByRole('tab', { name: 'Personajes' }).click();
    await page.getByRole('button', { name: 'Ponerle retrato a Berit' }).click();
    const dialog = page.getByRole('dialog', { name: 'Retrato de Berit' });
    await expect(dialog.getByLabel('Cómo es')).toHaveValue('enana guerrera');
    await dialog
      .getByLabel('Cómo es')
      .fill('Enana robusta, barba roja en dos trenzas, capa verde.');
    await expect(dialog).toContainText('Cuenta como una ilustración');
    await expectFitsScreen(page, 'pedir un retrato');
    await dialog.getByRole('button', { name: 'Pintar retrato' }).click();
    await expect(dialog).toContainText('Pintando…');
    const image = dialog.getByRole('img', { name: 'Retrato de Berit' });
    await expect(image).toBeVisible({ timeout: 20_000 });
    await expect.poll(() => sizeOf(image)).toEqual([512, 512]);
    await expectFitsScreen(page, 'retrato pintado');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Retrato de Berit' })).toBeFocused();
    await expectFitsScreen(page, 'personaje con retrato');
  });

  await test.step('se sube el de un personaje de la lista, desde la Mesa', async () => {
    await page.goto(`/adventures/${adventureId}`);
    await dismissPlayGuide(page);
    await openLists(page);
    await page.getByRole('button', { name: 'Ponerle retrato a Osric el Gris' }).click();
    const dialog = page.getByRole('dialog', { name: 'Retrato de Osric el Gris' });
    await dialog.getByLabel('Cómo es').fill('Anciano alto, capa gris.');
    await dialog.locator('input[type=file]').setInputFiles({
      name: 'osric.png',
      mimeType: 'image/png',
      buffer: await drawing(page),
    });
    const image = dialog.getByRole('img', { name: 'Retrato de Osric el Gris' });
    // Se reduce antes de subirla, sin deformarla.
    await expect.poll(() => sizeOf(image)).toEqual([1024, 683]);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Retrato de Osric el Gris' })).toBeVisible();
    await expectFitsScreen(page, 'lista con retratos');
    if (await page.getByRole('dialog').isVisible()) await page.keyboard.press('Escape');
  });

  await test.step('al ilustrar, va el retrato de quien se nombra', async () => {
    await page.getByRole('radio', { name: /^Sorpréndeme/ }).check();
    await page.getByRole('button', { name: 'Empezar la escena 1' }).click();
    await expect(page.getByRole('article', { name: 'Primera escena' })).toBeVisible();
    await openGmTool(page, 'Ilustrar');
    const dialog = page.getByRole('dialog', { name: 'Ilustrar un momento' });
    const berit = dialog.getByRole('checkbox', { name: 'Berit' });
    const osric = dialog.getByRole('checkbox', { name: 'Osric el Gris' });
    await expect(berit).not.toBeChecked();
    await dialog.getByLabel(/¿Qué se ve\?/).fill('Berit y Osric llegan a la cripta al atardecer.');
    await expect(berit).toBeChecked();
    await expect(osric).toBeChecked();
    await expectFitsScreen(page, 'quién sale');
    await dialog.getByRole('button', { name: 'Pintar' }).click();
    const caption = 'Berit y Osric llegan a la cripta al atardecer.';
    const card = page.getByRole('figure', { name: `Ilustración: ${caption}` });
    await expect(card).toHaveAttribute('data-status', 'ready', { timeout: 20_000 });
    await expectFitsScreen(page, 'ilustración con retratos');
    await page.getByRole('button', { name: `Ver en grande: ${caption}` }).press('Enter');
    const view = page.getByRole('dialog', { name: 'Ilustración', exact: true });
    await view.getByText('Qué se pidió').click();
    await expect(view).toContainText('Con el retrato de Berit y Osric el Gris.');
    await page.keyboard.press('Escape');
  });

  await test.step('una imagen propia entra en el diario', async () => {
    await page.goto(`/adventures/${adventureId}/journal`);
    await page.getByRole('button', { name: 'Ilustrar un momento' }).click();
    const dialog = page.getByRole('dialog', { name: 'Ilustrar un momento' });
    await dialog.getByRole('tab', { name: 'Subir una imagen' }).click();
    await dialog.locator('input[type=file]').setInputFiles({
      name: 'mapa.png',
      mimeType: 'image/png',
      buffer: await drawing(page),
    });
    await dialog.getByLabel('Pie de la imagen').fill('El mapa de la mesa');
    await expect(dialog.getByRole('img', { name: 'La imagen elegida' })).toBeVisible();
    await expectFitsScreen(page, 'subir una imagen');
    await dialog.getByRole('button', { name: 'Añadir' }).click();
    const card = page.getByRole('figure', { name: 'Ilustración: El mapa de la mesa' });
    await expect(card).toHaveAttribute('data-status', 'ready');
  });

  await test.step('el álbum junta los retratos', async () => {
    await page.goto(`/campaigns/${campaign.id}`);
    await page.getByRole('tab', { name: 'Álbum' }).click();
    await expect(page.getByRole('heading', { name: 'Retratos', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Retrato de Berit' })).toBeVisible();
    await expectFitsScreen(page, 'álbum con retratos');
    await page.getByRole('button', { name: 'Retrato de Osric el Gris' }).click();
    page.once('dialog', (confirm) => void confirm.accept());
    const dialog = page.getByRole('dialog', { name: 'Retrato de Osric el Gris' });
    await dialog.getByRole('button', { name: 'Quitar' }).click();
    await expect(page.getByRole('button', { name: /Osric el Gris/ })).toHaveCount(0);
  });

  expect(errors).toEqual([]);
});
