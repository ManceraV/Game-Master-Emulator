/**
 * Glosario de la Tierra Media (docs/07 §Glosario): en una campaña de The One Ring, el botón
 * "Glosario" abre un panel con buscador en español o en inglés, entradas desplegables y
 * relacionados navegables. Cabe en la pantalla del ordenador y del móvil.
 */
import { expect, test } from '@playwright/test';
import { devLogin, dismissPlayGuide, expectFitsScreen, watchErrors } from './helpers.ts';

test('el glosario explica la Tierra Media sin salir de la partida', async ({ page }) => {
  const errors = watchErrors(page);
  await devLogin(page, 'Sam');

  await test.step('crear una campaña de The One Ring', async () => {
    await page.getByRole('link', { name: 'Nueva campaña' }).first().click();
    await page.getByRole('button', { name: 'Siguiente' }).click();
    await page.getByRole('textbox', { name: /Sistema de rol/ }).fill('anillo');
    await page.getByRole('button', { name: 'The One Ring — modo Strider (sin GM)' }).click();
    await page.getByRole('textbox', { name: 'Título' }).fill('Camino a Bree');
    await page.getByRole('button', { name: 'Empezar ya con valores por defecto' }).click();
    await expect(page).toHaveURL(/\/campaigns\/[0-9a-f-]+\/heroes\/new$/);
  });

  const dialog = page.getByRole('dialog', { name: 'Glosario de la Tierra Media' });
  const search = dialog.getByRole('searchbox');

  await test.step('abrir el glosario y buscar en español', async () => {
    await page.getByRole('button', { name: 'Glosario', exact: true }).click();
    await expect(dialog).toBeVisible();
    await expect(search).toBeFocused();
    await search.fill('Comarca');
    const first = dialog.getByRole('listitem').first();
    await expect(first).toContainText('La Comarca');
    await expect(first).toContainText('en inglés: The Shire');
    await expectFitsScreen(page, 'glosario');
  });

  await test.step('buscar en inglés y por nombre que no cambia', async () => {
    await search.fill('shire');
    await expect(dialog.getByRole('listitem').first()).toContainText('La Comarca');
    await search.fill('Bree');
    const bree = dialog.getByRole('button', { name: /^Bree/ });
    await bree.click();
    await expect(bree).toHaveAttribute('aria-expanded', 'true');
    const more = dialog.getByRole('link', { name: /Tolkien Gateway/ });
    await expect(more).toHaveAttribute('href', /^https:\/\/tolkiengateway\.net\/wiki\//);
    await expect(more).toHaveAttribute('rel', 'noopener noreferrer');
  });

  await test.step('saltar a un relacionado', async () => {
    await dialog.getByRole('button', { name: 'El Poney Pisador', exact: true }).click();
    await expect(search).toHaveValue('El Poney Pisador');
    await expect(dialog.getByRole('button', { name: /^El Poney Pisador/ })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    await expect(dialog.getByText(/Mantecona/)).toBeVisible();
  });

  await test.step('cerrar y seguir en el creador', async () => {
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('heading', { name: 'Nuevo héroe' })).toBeVisible();
  });

  await test.step('el creador explica la cultura elegida', async () => {
    await page.getByRole('radio', { name: /^Hobbits de la Comarca/ }).click();
    await expect(page.getByText('¿Quiénes son los Hobbits de la Comarca?')).toBeVisible();
    await page.getByRole('button', { name: /Ver en el glosario/ }).click();
    await expect(dialog.getByRole('button', { name: /^Hobbits/ })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  });

  await test.step('en la Mesa, los nombres de una pregunta llevan a su ficha', async () => {
    const campaignId = /\/campaigns\/([0-9a-f-]+)\//.exec(page.url())?.[1] ?? '';
    await page.goto(`/campaigns/${campaignId}`);
    await page.getByRole('link', { name: 'Jugar' }).first().click();
    await expect(page).toHaveURL(/\/adventures\/[0-9a-f-]+$/);
    await dismissPlayGuide(page);
    await expect(page.getByRole('button', { name: 'Glosario', exact: true })).toBeVisible();
    await page
      .getByRole('textbox', { name: 'Pregunta al destino' })
      .fill('¿Hay Orcos cerca de Bree?');
    await page.getByRole('button', { name: 'Preguntar' }).click();
    const log = page.getByRole('log', { name: 'Registro de la escena' });
    const card = log.getByRole('article', { name: 'Tirada del sistema' }).last();
    await expect(card).toContainText('¿Hay Orcos cerca de Bree?');
    await card.getByRole('button', { name: 'Bree', exact: true }).click();
    const ficha = page.getByRole('dialog', { name: 'Bree' });
    await expect(ficha).toBeVisible();
    await expect(ficha).toContainText('posada');
    await expectFitsScreen(page, 'ficha de Bree');
    await ficha.getByRole('button', { name: 'Ver en el glosario' }).click();
    await expect(dialog).toBeVisible();
    await expect(search).toHaveValue('Bree');
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  });

  expect(errors).toEqual([]);
});
