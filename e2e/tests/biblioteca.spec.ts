/**
 * Aventuras de la biblioteca (D35, docs/13): se sube una aventura pre-hecha, se empieza con un héroe
 * del libro y se juega sin Claude: la escena, lo que se descubre, por dónde seguir, lo que sabe el
 * GM tras un toque y un combate ajustado a una mesa pequeña. Usa la aventura de ejemplo del
 * repositorio, escrita para la app: ningún libro real entra en las pruebas.
 */
import { fileURLToPath } from 'node:url';
import { expect, type Page, test } from '@playwright/test';
import { readAdventureFolder } from '../../tools/pack-adventure.ts';
import { devLogin, dismissPlayGuide, expectFitsScreen, watchErrors } from './helpers.ts';

const MOLINO = fileURLToPath(
  new URL('../../tools/adventures/el-molino-que-no-duerme', import.meta.url),
);

/** Captura en claro y en oscuro, para revisarlas a mano. */
async function shots(page: Page, name: string): Promise<void> {
  for (const theme of ['dark', 'light'] as const) {
    await page.evaluate((value) => {
      document.documentElement.dataset['theme'] = value;
    }, theme);
    await page.screenshot({ path: test.info().outputPath(`${name}-${theme}.png`) });
  }
}

test('jugar una aventura de la biblioteca sin Claude', async ({ page }) => {
  const errors = watchErrors(page);
  // Cada proyecto con su cuenta: la biblioteca es de cada persona y el servidor es el mismo.
  await devLogin(page, `Maite ${test.info().project.name}`);
  const file = readAdventureFolder(MOLINO);
  const upload = (name: string, content: unknown) =>
    page.locator('input[type=file]').setInputFiles({
      name,
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(content)),
    });

  await test.step('la biblioteca revisa el archivo y lo guarda', async () => {
    await page
      .getByRole('navigation', { name: 'Navegación principal' })
      .getByRole('link', { name: 'Biblioteca' })
      .click();
    await expect(page.getByRole('heading', { name: 'Biblioteca', level: 1 })).toBeVisible();
    await expect(page.getByText('Tu biblioteca está vacía')).toBeVisible();
    await expectFitsScreen(page, 'biblioteca vacía');

    // Una salida a una escena que no existe: dice qué falla y dónde.
    const broken = JSON.parse(JSON.stringify(file)) as { scenes: { exits: { to: string }[] }[] };
    const exit = broken.scenes[0]?.exits[0];
    if (!exit)
      throw new Error('La aventura de ejemplo cambió: su primera escena no tiene salidas.');
    exit.to = 'no-existe';
    await upload('roto.json', broken);
    await expect(page.getByText('No existe «no-existe» en scenes.')).toBeVisible();

    await upload('molino.json', file);
    await expect(page.getByRole('heading', { name: 'El molino que no duerme' })).toBeVisible();
    await expect(page.getByText('Lino Zarzal, Runa Yunquefrío')).toBeVisible();
    await expectFitsScreen(page, 'biblioteca con una aventura');
    await shots(page, 'biblioteca');
  });

  await test.step('empezar en una campaña nueva con un héroe del libro', async () => {
    await page.getByRole('button', { name: 'Jugar', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Jugar «El molino que no duerme»' });
    await dialog.getByRole('checkbox', { name: 'Lino Zarzal' }).check();
    await expect(dialog.getByText(/los combates se ajustan a la mesa/)).toBeVisible();
    await expectFitsScreen(page, 'empezar desde la biblioteca');
    await dialog.getByRole('button', { name: 'Empezar' }).click();
    await expect(page).toHaveURL(/\/adventures\/[0-9a-f-]+$/);
    await dismissPlayGuide(page);
  });

  await test.step('la primera escena sale del libro', async () => {
    await expect(page.getByText('La fonda del Vado').first()).toBeVisible();
    await expect(page.getByLabel('Tu idea')).toHaveValue('La fonda del Vado');
    await page.getByRole('button', { name: 'Empezar la escena 1' }).click();
    await expect(page.getByRole('button', { name: 'Empezar la escena 1' })).toBeHidden();
  });

  const book = page.getByRole('dialog', { name: 'La aventura' });

  await test.step('descubrir lo que hay en la escena', async () => {
    await page.getByRole('button', { name: 'Ver la escena' }).click();
    await expect(book.getByText(/La lluvia los empuja dentro de la fonda/)).toBeVisible();
    // Lo que se puede descubrir no se ve hasta que lo consiguen.
    await expect(book.getByText(/Nerea ofrece dos noches/)).toBeHidden();
    await expect(book.getByRole('button', { name: 'Subir hacia el molino' })).toBeHidden();
    const cartel = book.getByRole('listitem').filter({ hasText: 'Leer el cartel' });
    await cartel.getByRole('button', { name: 'Lo lograron' }).click();
    await expect(cartel.getByText(/Nerea ofrece dos noches/)).toBeVisible();
    await expectFitsScreen(page, 'panel de la aventura');
    await shots(page, 'aventura-escena');
  });

  await test.step('lo que sabe el GM, solo tras pedirlo', async () => {
    const secret = /Nadie en la sala quiere ser el primero/;
    await expect(book.getByText(secret)).toBeHidden();
    await book.getByRole('button', { name: 'Ver lo que sabe el GM' }).click();
    await expect(book.getByText(secret)).toBeVisible();
    await shots(page, 'aventura-gm');
    await book.getByRole('button', { name: 'Ocultar lo que sabe el GM' }).click();
    await expect(book.getByText(secret)).toBeHidden();
  });

  await test.step('seguir hasta el molino', async () => {
    await book.getByRole('button', { name: 'Subir hacia el molino' }).click();
    await expect(book.getByRole('heading', { name: 'La subida' })).toBeVisible();
    await book.getByRole('button', { name: 'Llegar al molino' }).click();
    await expect(book.getByRole('heading', { name: 'El patio del molino' })).toBeVisible();
    // Los de la ronda salen según los héroes que haya: ese combate no necesita ajuste.
    await expect(book.getByText(/la aventura pide/)).toBeHidden();
    await book.getByRole('button', { name: 'Entrar por la puerta grande' }).click();
    await expect(book.getByRole('heading', { name: 'El taller' })).toBeVisible();
  });

  await test.step('un combate del libro ajustado a un solo héroe', async () => {
    const taller = book
      .getByRole('listitem')
      .filter({ hasText: 'Enfrentarse a quien manda en el taller' });
    await expect(taller.getByText(/Es 1 héroe y la aventura pide 3/)).toBeVisible();
    await taller.getByRole('button', { name: 'Empezar el combate' }).click();
    await expect(book).toBeHidden();
    const combat = page.getByRole('dialog', { name: /^Combate/ });
    await expect(
      combat.getByText('Ajustado a la mesa: es 1 héroe y la aventura pide 3.'),
    ).toBeVisible();
    await expectFitsScreen(page, 'combate ajustado');
    await shots(page, 'combate-ajustado');
    await combat.getByRole('button', { name: 'Quitar el ajuste' }).click();
    await expect(combat.getByText(/Ajustado a la mesa/)).toBeHidden();
    await page.keyboard.press('Escape');
    await expect(combat).toBeHidden();
  });

  await test.step('lo descubierto queda en el feed y en el diario', async () => {
    const log = page.getByRole('log', { name: 'Registro de la escena' });
    await expect(log.getByRole('article', { name: 'Escena: El taller' })).toBeVisible();
    await expect(log.getByRole('article', { name: 'Descubierto: Leer el cartel' })).toBeVisible();
    await page.goto(`${new URL(page.url()).pathname}/journal`);
    await expect(
      page.getByRole('heading', { name: 'Lo descubierto en la aventura' }),
    ).toBeVisible();
    await expect(page.getByRole('article', { name: 'Descubierto: Leer el cartel' })).toBeVisible();
    await expectFitsScreen(page, 'diario con lo descubierto');
  });

  // El único error es el del archivo roto, que se subió a propósito.
  expect(errors).toEqual([
    'console: Failed to load resource: the server responded with a status of 400 (Bad Request)',
  ]);
});
