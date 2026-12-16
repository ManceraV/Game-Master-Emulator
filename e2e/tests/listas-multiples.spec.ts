/**
 * Listas múltiples (docs/02 §2.6): la jugadora separa la mazmorra en listas propias, pasa a ellas
 * lo que les toca y juega la escena siguiente con esas listas.
 */
import { expect, type Page, test } from '@playwright/test';
import { devLogin, dismissPlayGuide, expectFitsScreen, openLists, watchErrors } from './helpers.ts';

/** Cierra el diálogo de arriba y, en el móvil, la hoja de listas que queda debajo. */
async function closeDialogs(page: Page): Promise<void> {
  const dialogs = page.getByRole('dialog');
  while ((await dialogs.count()) > 0) {
    const before = await dialogs.count();
    await dialogs.last().getByRole('button', { name: 'Cerrar', exact: true }).click();
    await expect(dialogs).toHaveCount(before - 1);
  }
}

test('separa la mazmorra en sus propias listas y juega una escena con ellas', async ({ page }) => {
  const errors = watchErrors(page);
  await devLogin(page, 'Nerea');
  await page.getByRole('link', { name: 'Nueva campaña' }).first().click();
  await page.getByRole('button', { name: 'Siguiente' }).click();
  await page.getByRole('button', { name: 'Empezar ya con valores por defecto' }).click();
  await dismissPlayGuide(page);
  const log = page.getByRole('log', { name: 'Registro de la escena' });

  await test.step('anota un personaje de la ciudad y otro de la mazmorra', async () => {
    for (const name of ['La posadera', 'El carcelero']) {
      await openLists(page);
      await page.getByRole('button', { name: '+ Añadir a Personajes' }).last().click();
      const dialog = page.getByRole('dialog', { name: 'Nuevo elemento' });
      await dialog.getByLabel('Nombre').fill(name);
      await dialog.getByRole('button', { name: 'Añadir' }).click();
      await expect(dialog).toBeHidden();
      await closeDialogs(page);
    }
  });

  await test.step('crea las listas «Mazmorra» y pasa al carcelero', async () => {
    await openLists(page);
    await page.getByRole('button', { name: 'Separar en varias listas…' }).last().click();
    const dialog = page.getByRole('dialog', { name: 'Varias listas' });
    await dialog.getByLabel('Nombre de la lista nueva').fill('Mazmorra');
    await dialog.getByRole('button', { name: 'Crear lista' }).click();
    const characters = dialog.getByRole('region', { name: 'Personajes' });
    await characters.getByRole('button', { name: 'Pasar a otra lista: El carcelero' }).click();
    await expectFitsScreen(page, 'varias listas');
    await characters.getByRole('button', { name: 'Mover a «Mazmorra»' }).click();
    await expect(characters.getByRole('listitem', { name: 'Mazmorra' })).toContainText(
      'El carcelero',
    );
    await expect(characters.getByRole('listitem', { name: 'Principal' })).not.toContainText(
      'El carcelero',
    );
    await closeDialogs(page);
    await expect(log.getByText('El carcelero pasa a «Mazmorra»')).toBeVisible();
  });

  await test.step('el cierre dice qué listas se editan', async () => {
    await page.getByRole('button', { name: 'Cerrar escena' }).click();
    const close = page.getByRole('dialog', { name: /^Cerrar la escena/ });
    await expect(close.getByText(/Editas las listas en uso: Hilos «Principal»/)).toBeVisible();
    await close.getByRole('radio', { name: /^Sí, tuvo/ }).check();
    await close.getByRole('button', { name: 'Cerrar escena' }).click();
    await expect(close).toBeHidden();
  });

  await test.step('la escena siguiente usa las listas de la mazmorra', async () => {
    const lists = page.getByRole('group', { name: 'Listas de esta escena' });
    await lists.getByLabel('Hilos').selectOption('Mazmorra');
    await expect(lists.getByLabel('Personajes')).toHaveValue(/.+/);
    await expectFitsScreen(page, 'listas de la escena');
    await page.getByLabel('¿Cómo crees que empieza la siguiente escena?').fill('Bajo a las celdas');
    await page.getByRole('button', { name: 'Probar la escena' }).click();
    await expect(log.getByRole('article', { name: 'Varias listas' }).last()).toContainText(
      'Ahora usas la lista «Mazmorra»',
    );
    await expect(page.getByText(/^Escena 2 · /).first()).toBeVisible();
    await openLists(page);
    await expect(
      page
        .getByRole('group', { name: 'Lista en uso: Personajes' })
        .last()
        .getByRole('button', { name: 'Mazmorra' }),
    ).toHaveAttribute('aria-pressed', 'true');
    await expectFitsScreen(page, 'panel con varias listas');
  });

  expect(errors).toEqual([]);
});
