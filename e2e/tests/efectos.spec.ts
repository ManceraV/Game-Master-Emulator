/**
 * Efectos especiales (docs/09 §7): las palabras de inspiración aparecen hechas de lo que evocan y
 * una respuesta del destino brilla o se apaga. No estorban: un clic los quita y en Ajustes se
 * apagan. Los dados 3D se apagan para no esperar a que paren.
 */
import { expect, type Page, test } from '@playwright/test';
import {
  devLogin,
  dismissPlayGuide,
  expectFitsScreen,
  openGmTool,
  watchErrors,
} from './helpers.ts';

test.use({ reducedMotion: 'no-preference' });

async function setEffects(page: Page, value: 'auto' | 'on' | 'off'): Promise<void> {
  await page.goto('/settings');
  await page.getByRole('combobox', { name: 'Efectos especiales' }).selectOption(value);
}

async function inspire(page: Page): Promise<void> {
  await openGmTool(page, 'Inspiración');
  await page
    .getByRole('dialog', { name: 'Inspiración' })
    .getByRole('button', { name: 'Dame dos palabras' })
    .click();
}

test('las palabras y las respuestas tienen su efecto, y se puede apagar', async ({ page }) => {
  const errors = watchErrors(page);
  await devLogin(page, 'Chispa');
  await page.goto('/settings');
  await page.getByRole('combobox', { name: 'Dados, combate y viajes en 3D' }).selectOption('off');
  await page.getByRole('combobox', { name: 'Ambiente 3D' }).selectOption('off');
  await expect(page.getByRole('combobox', { name: 'Efectos especiales' })).toHaveValue('auto');
  await expect(page.getByTestId('fx-status')).toContainText('el Ojo de Sauron se abre');

  await page.goto('/');
  await page.getByRole('link', { name: 'Nueva campaña' }).first().click();
  await page.getByRole('button', { name: 'Siguiente' }).click();
  await page.getByRole('button', { name: 'Empezar ya con valores por defecto' }).click();
  await dismissPlayGuide(page);
  const table = page.url();
  const layer = page.getByTestId('fx-layer');
  const question = page.getByRole('textbox', { name: 'Pregunta al GM' });

  await test.step('las dos palabras de inspiración, en escena', async () => {
    await inspire(page);
    await expect(layer).toHaveAttribute('data-cue', /^.+=.+ .+=.+$/);
    await expect(layer).toHaveAttribute('data-state', 'playing');
    await expect(layer).toHaveAttribute('aria-hidden', 'true');
    await expectFitsScreen(page, 'con palabras');
  });

  await test.step('no estorba: se quita al tocar, y el clic llega a su sitio', async () => {
    await question.click();
    await expect(question).toBeFocused();
    await expect(layer).toHaveCount(0);
  });

  await test.step('una respuesta del destino también, y se va sola', async () => {
    await question.fill('¿Salta la chispa?');
    await page.getByRole('button', { name: 'Tirar', exact: true }).click();
    await expect(layer).toHaveAttribute('data-cue', /^(success|failure|triumph|disaster)$/);
    await expect(layer).toHaveCount(0, { timeout: 12_000 });
  });

  await test.step('al volver a entrar, lo ya jugado no repite su efecto', async () => {
    await page.reload();
    await expect(page.getByRole('article', { name: 'Pregunta de Destino' }).first()).toContainText(
      '¿Salta la chispa?',
    );
    await page.waitForTimeout(700);
    await expect(layer).toHaveCount(0);
  });

  await test.step('«Nunca» los apaga', async () => {
    await setEffects(page, 'off');
    await page.goto(table);
    await expect(question).toBeVisible();
    await inspire(page);
    await expect(page.getByRole('article', { name: 'Significado' })).toHaveCount(2);
    await page.waitForTimeout(700);
    await expect(layer).toHaveCount(0);
  });

  expect(errors).toEqual([]);
});
