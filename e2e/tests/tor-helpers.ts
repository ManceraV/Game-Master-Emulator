/** Pasos compartidos por las pruebas de The One Ring: crear un héroe con el asistente. */
import { expect, type Page } from '@playwright/test';

export const next = (page: Page) => page.getByRole('button', { name: 'Siguiente' }).click();

/** El mismo recorrido del creador que en the-one-ring.spec.ts, con una daga. */
export async function createHero(
  page: Page,
  hero: { culture: RegExp; row: number; name: string; player: string },
): Promise<void> {
  await expect(page.getByRole('heading', { name: 'Nuevo héroe' })).toBeVisible();
  await page.getByRole('radio', { name: hero.culture }).click();
  await next(page);
  await page.getByRole('radio', { name: new RegExp(`^Fila ${String(hero.row)}`) }).click();
  await next(page);
  await next(page);
  await next(page);
  const features = page.getByRole('checkbox');
  await features.nth(0).click();
  await features.nth(1).click();
  await next(page);
  const favoured = page.getByRole('group', { name: /Habilidades favorecidas/ });
  await favoured.getByRole('checkbox').nth(0).click();
  await favoured.getByRole('checkbox').nth(1).click();
  await next(page);
  await next(page);
  await page
    .getByRole('group', { name: 'Armas (una por competencia)' })
    .getByRole('checkbox')
    .first()
    .click();
  await next(page);
  await next(page);
  await page.getByRole('textbox', { name: 'Nombre del héroe' }).fill(hero.name);
  await page.getByRole('textbox', { name: 'Jugador' }).fill(hero.player);
  await next(page);
  await expect(page.getByText('Todo encaja con las reglas.')).toBeVisible();
  await page.getByRole('button', { name: 'Crear héroe' }).click();
  await expect(page.getByText(hero.name, { exact: true })).toBeVisible();
}

/** Una herramienta de The One Ring: en el ordenador, en la barra; en el móvil, en la hoja. */
export async function openTorTool(page: Page, tool: string): Promise<void> {
  const group = page.getByRole('group', { name: 'Herramientas de The One Ring' });
  const button = group.getByRole('button', { name: tool, exact: true });
  if (await button.isVisible()) {
    await button.click();
    return;
  }
  await group.getByRole('button', { name: 'The One Ring' }).click();
  await page
    .getByRole('dialog', { name: 'Herramientas de The One Ring' })
    .getByRole('button', { name: new RegExp(`^${tool}`) })
    .click();
}
