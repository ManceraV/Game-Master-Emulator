/**
 * Sonidos de la Mesa (docs/09 §8): los dados y los resultados suenan, hechos por el navegador en el
 * momento. No se puede oír en una prueba: se cuentan las notas y los ruidos que empiezan y cuándo.
 */
import { expect, type Page, test } from '@playwright/test';
import { devLogin, dismissPlayGuide, expectFitsScreen, watchErrors } from './helpers.ts';

test.use({ reducedMotion: 'no-preference' });

/** Apunta en qué momento empieza cada nota o ruido. */
async function listen(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const starts: number[] = [];
    Object.assign(window, { __starts: starts });
    for (const { prototype } of [AudioScheduledSourceNode, AudioBufferSourceNode]) {
      if (!Object.hasOwn(prototype, 'start')) continue;
      const real = Object.getOwnPropertyDescriptor(prototype, 'start')?.value as (
        ...args: unknown[]
      ) => void;
      prototype.start = function (this: AudioScheduledSourceNode, ...args: unknown[]) {
        starts.push(this.context.currentTime);
        real.apply(this, args);
      };
    }
  });
}

const starts = (page: Page): Promise<number[]> =>
  page.evaluate(() => [...(window as unknown as { __starts: number[] }).__starts]);
const count = async (page: Page): Promise<number> => (await starts(page)).length;

async function setUp(
  page: Page,
  { dice, fx }: { dice: 'on' | 'off'; fx: 'on' | 'off' },
): Promise<void> {
  await page.goto('/settings');
  await page.getByRole('combobox', { name: 'Dados, combate y viajes en 3D' }).selectOption(dice);
  await page.getByRole('combobox', { name: 'Ambiente 3D' }).selectOption('off');
  await page.getByRole('combobox', { name: 'Efectos especiales' }).selectOption(fx);
}

async function ask(page: Page, text: string): Promise<void> {
  await page.getByRole('textbox', { name: 'Pregunta al GM' }).fill(text);
  await page.getByRole('button', { name: 'Tirar', exact: true }).click();
  await expect(
    page.getByRole('article', { name: 'Pregunta de Destino' }).filter({ hasText: text }),
  ).toBeVisible();
}

test('los dados y los resultados suenan, y se pueden apagar', async ({ page }) => {
  const errors = watchErrors(page);
  await listen(page);
  await devLogin(page, 'Eco');

  await test.step('en Ajustes vienen encendidos y se prueban', async () => {
    await setUp(page, { dice: 'off', fx: 'off' });
    const on = page.getByRole('checkbox', { name: /^Que suenen los dados y los resultados/ });
    await expect(on).toBeChecked();
    await on.scrollIntoViewIfNeeded();
    await expectFitsScreen(page, 'ajuste de sonido');
    await page.getByRole('button', { name: 'Probar los sonidos' }).click();
    // Primero los dados y, al pararse, el éxito.
    await expect
      .poll(async () => new Set((await starts(page)).map((at) => at.toFixed(1))).size)
      .toBeGreaterThan(1);
  });

  await page.goto('/');
  await page.getByRole('link', { name: 'Nueva campaña' }).first().click();
  await page.getByRole('button', { name: 'Siguiente' }).click();
  await page.getByRole('button', { name: 'Empezar ya con valores por defecto' }).click();
  await dismissPlayGuide(page);
  const table = page.url();

  await test.step('sin 3D ni efectos, una pregunta se oye: los dados y la respuesta', async () => {
    const before = await count(page);
    await ask(page, '¿Cruje la escalera?');
    await expect.poll(() => count(page)).toBeGreaterThan(before);
    const dice = await count(page);
    await expect.poll(() => count(page)).toBeGreaterThan(dice);
    await expect(page.getByTestId('fx-layer')).toHaveCount(0);
  });

  await test.step('al volver a entrar, lo ya jugado no suena', async () => {
    await page.reload();
    const question = page.getByRole('textbox', { name: 'Pregunta al GM' });
    await question.click();
    await page.waitForTimeout(1200);
    expect(await count(page)).toBe(0);
  });

  await test.step('en la Mesa, el panel «Voz y sonido» los apaga', async () => {
    await page.getByRole('button', { name: 'Voz y sonido' }).click();
    const dialog = page.getByRole('dialog', { name: 'Voz y sonido' });
    const on = dialog.getByRole('checkbox', { name: /^Que suenen los dados/ });
    await dialog.getByRole('button', { name: 'Probar los sonidos' }).scrollIntoViewIfNeeded();
    await expectFitsScreen(page, 'panel de sonido');
    await on.uncheck();
    await expect(dialog.getByRole('slider', { name: /Volumen de los sonidos/ })).toBeDisabled();
    await dialog.getByRole('button', { name: 'Cerrar' }).click();
    const before = await count(page);
    await ask(page, '¿Se oye algo?');
    await page.waitForTimeout(1200);
    expect(await count(page)).toBe(before);
  });

  await test.step('con dados 3D, cada golpe suena cuando se ve', async () => {
    await setUp(page, { dice: 'on', fx: 'off' });
    await page.getByRole('checkbox', { name: /^Que suenen los dados y los resultados/ }).check();
    await page.goto(table);
    await ask(page, '¿Ruedan los dados?');
    await expect
      .poll(async () => new Set(await starts(page)).size, { timeout: 20_000 })
      .toBeGreaterThan(5);
  });

  expect(errors).toEqual([]);
});
