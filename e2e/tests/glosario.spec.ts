/**
 * Glosario de la Tierra Media (docs/07 §Glosario): en una campaña de The One Ring, el botón
 * "Glosario" abre un panel con buscador en español o en inglés, entradas desplegables y
 * relacionados navegables. Cabe en la pantalla del ordenador y del móvil.
 */
import { expect, test } from '@playwright/test';
import { devLogin, expectFitsScreen, watchErrors } from './helpers.ts';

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
    await page.getByRole('button', { name: 'Glosario' }).click();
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

  expect(errors).toEqual([]);
});
