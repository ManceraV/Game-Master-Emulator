/**
 * Experiencia y Fase de Comunidad de The One Ring: la mesa da dos hitos con la herramienta «Hito»,
 * empieza una Fase de Comunidad en Bree, quita Sombra, gasta los puntos en una habilidad, escribe
 * una canción y vuelve a la aventura. Cada paso deja su tarjeta en el feed y cabe en la pantalla.
 */
import { expect, type Page, test } from '@playwright/test';
import { devLogin, dismissPlayGuide, expectFitsScreen, watchErrors } from './helpers.ts';
import { createHero, next, openTorTool } from './tor-helpers.ts';

async function giveJourneyMilestone(page: Page, note: string, warned: boolean): Promise<void> {
  await openTorTool(page, 'Hito');
  const dialog = page.getByRole('dialog', { name: 'Hito de experiencia' });
  // Uno por escena: si la escena ya tuvo uno, avisa pero deja darlo.
  await expect(dialog.getByRole('alert')).toHaveCount(warned ? 1 : 0);
  await dialog.getByRole('radio', { name: /^Completar un viaje importante/ }).click();
  await expect(dialog.getByRole('checkbox', { name: 'Bain' })).toBeChecked();
  await dialog.getByRole('textbox', { name: 'Qué pasó (opcional)' }).fill(note);
  await dialog.getByRole('button', { name: 'Dar el hito' }).click();
  await expect(dialog).toBeHidden();
  const log = page.getByRole('log', { name: 'Registro de la escena' });
  await expect(log.getByRole('article').last()).toContainText(
    'Hito «Completar un viaje importante»: Bain (2 puntos de Habilidad cada uno).',
  );
}

test('Fase de Comunidad: hitos, descanso, mejoras, empresa y vuelta a la aventura', async ({
  page,
}) => {
  const errors = watchErrors(page);
  await devLogin(page, 'Bard');

  await test.step('crear la campaña y un héroe', async () => {
    await page.getByRole('link', { name: 'Nueva campaña' }).first().click();
    await next(page);
    await page.getByRole('textbox', { name: /Sistema de rol/ }).fill('anillo');
    await page.getByRole('button', { name: 'The One Ring — modo Strider (sin GM)' }).click();
    await page.getByRole('textbox', { name: 'Título' }).fill('El invierno en Bree');
    await page.getByRole('button', { name: 'Empezar ya con valores por defecto' }).click();
    await createHero(page, { culture: /^Bardianos/, row: 2, name: 'Bain', player: 'Ana' });
    await page.getByRole('link', { name: 'Ir a la Mesa' }).click();
    await expect(page).toHaveURL(/\/adventures\/[0-9a-f-]+$/);
    await dismissPlayGuide(page);
  });

  await test.step('dos hitos: 4 puntos de Habilidad', async () => {
    await giveJourneyMilestone(page, 'Llegaron a Bree', false);
    await expectFitsScreen(page, 'Mesa tras el hito');
    await giveJourneyMilestone(page, 'Cruzaron las Quebradas', true);
    await expect(page.getByText('4 Hab. · 0 Av.')).toBeAttached();
  });

  const dialog = page.getByRole('dialog', { name: /Fase de Comunidad/ });
  const last = dialog.locator('[aria-live="polite"]');

  await test.step('empezar la Fase de Comunidad en Bree', async () => {
    // En plena escena no hay aviso «Entre aventuras…»: la Fase se abre con la herramienta.
    await openTorTool(page, 'Comunidad');
    await expect(dialog).toHaveAccessibleName('Empezar una Fase de Comunidad');
    await expect(dialog.getByRole('radio', { name: /^Fase normal/ })).toBeChecked();
    await dialog.getByRole('textbox', { name: 'Refugio' }).fill('Bree');
    await expectFitsScreen(page, 'empezar la Fase de Comunidad');
    await dialog.getByRole('button', { name: 'Empezar la Fase de Comunidad' }).click();
    await expect(dialog).toHaveAccessibleName('Fase de Comunidad');
    await expect(last).toContainText('Fase de Comunidad en Bree (7 días): Bain Esperanza');
    await expect(page.getByText('Fase de Comunidad en Bree: 7 días')).toBeVisible();
  });

  await test.step('quitar Sombra', async () => {
    await dialog.getByRole('radio', { name: /^Lo frenaron un poco/ }).click();
    await dialog.getByRole('button', { name: 'Quitar Sombra' }).click();
    await expect(dialog.getByText('Ya se hizo en esta Fase.')).toBeVisible();
    await expect(last).toContainText('Recuperación espiritual (1): Bain');
  });

  await test.step('subir una habilidad con los 4 puntos', async () => {
    await expect(dialog.getByText('Tiene 4 puntos de Habilidad y 0 de Aventura.')).toBeVisible();
    const skills = dialog.locator('details').filter({ hasText: /^Habilidades/ });
    await skills.getByText('Habilidades (0 elegidas)').click();
    // Cualquier habilidad aún sin rangos: el primer rango cuesta 4 puntos.
    const untrained = skills
      .locator('div')
      .filter({ hasText: '0 → 1: 4 puntos', has: page.getByRole('checkbox') })
      .last();
    await untrained.getByRole('checkbox').check();
    await expect(skills.getByText('Habilidades (1 elegida)')).toBeVisible();
    await expect(dialog.getByText('Cuesta 4 puntos de Habilidad y 0 de Aventura.')).toBeVisible();
    await expectFitsScreen(page, 'gastar la experiencia');
    await dialog.getByRole('button', { name: 'Mejorar' }).click();
    await expect(last).toContainText(
      /Bain mejora: .+\. Le quedan 0 puntos de Habilidad y 0 de Aventura\./,
    );
    await expect(dialog.getByText('Tiene 0 puntos de Habilidad y 0 de Aventura.')).toBeVisible();
  });

  await test.step('escribir una canción', async () => {
    await expect(dialog.getByText('Aún no eligieron ninguna.')).toBeVisible();
    await dialog
      .getByRole('combobox', { name: 'Empresa' })
      .selectOption({ label: 'Escribir una canción' });
    await dialog.getByRole('textbox', { name: 'Título' }).fill('La balada del vado');
    await dialog.getByRole('button', { name: 'Elegir la empresa' }).click();
    await expect(dialog.getByText('Ya elegidas: Escribir una canción.')).toBeVisible();
    await expect(last).toContainText('Empresa «Escribir una canción»');
    const song = dialog.getByRole('listitem').filter({ hasText: '«La balada del vado»' });
    await expect(song.getByRole('button', { name: 'Cantar' })).toBeVisible();
  });

  await test.step('volver a la aventura', async () => {
    await dialog.getByRole('button', { name: 'Volver a la aventura' }).click();
    await expect(dialog.getByText('¿Terminar la Fase de Comunidad?')).toBeVisible();
    await dialog.getByRole('button', { name: 'Volver a la aventura' }).click();
    await expect(dialog).toBeHidden();
    const log = page.getByRole('log', { name: 'Registro de la escena' });
    await expect(log.getByRole('article').last()).toContainText('Vuelven a la aventura');
    await expect(log).toContainText('Empresa «Escribir una canción»');
    await expect(page.getByText('Fase de Comunidad en Bree: 7 días')).toBeHidden();
    await expectFitsScreen(page, 'Mesa tras la Fase de Comunidad');
  });

  expect(errors).toEqual([]);
});
