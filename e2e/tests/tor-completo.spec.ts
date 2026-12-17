/**
 * Lo que completa The One Ring en la Mesa (docs/07 §14): descansar, el daño fuera de combate, las
 * Virtudes que se eligen al tirar, la marcha forzada y los adversarios guardados para otro combate.
 */
import { expect, type Page, test, type TestInfo } from '@playwright/test';
import { devLogin, dismissPlayGuide, expectFitsScreen, watchErrors } from './helpers.ts';
import { openTorTool } from './tor-helpers.ts';

const PIA = {
  name: 'Pía Tallarrisas',
  culture: 'hobbits-of-the-shire',
  attributeRow: 1,
  cultureFavoured: 'stealth',
  combatPrimary: 'bows',
  combatSecondary: 'swords',
  features: ['eager', 'merry'],
  calling: 'treasure-hunter',
  callingFavoured: ['explore', 'scan'],
  experienceSkills: { lore: 2 },
  experienceProficiencies: {},
  weapons: ['short-sword', 'bow'],
  armour: 'leather-shirt',
  helm: false,
  shield: null,
  virtue: 'hardiness',
  reward: 'close-fitting',
  rewardTarget: 'armour',
};

/** Una campaña de The One Ring con Pía, en el estado que pide la prueba, ya en la Mesa. */
async function atTheTable(
  page: Page,
  testInfo: TestInfo,
  title: string,
  state: Record<string, unknown> = {},
): Promise<void> {
  const headers = { origin: testInfo.project.use.baseURL ?? '' };
  const created = await page.request.post('/api/v1/campaigns', {
    headers,
    data: { kind: 'campaign', title, rpgSystem: 'The One Ring 2e', ruleset: 'tor-strider' },
  });
  expect(created.status()).toBe(201);
  const body = (await created.json()) as { campaign: { id: string }; adventureId: string };
  const heroes = `/api/v1/campaigns/${body.campaign.id}/tor/heroes`;
  const hero = await page.request.post(heroes, {
    headers,
    data: { playerName: 'Ana', build: PIA },
  });
  expect(hero.status()).toBe(201);
  const company = (await hero.json()) as { heroes: { id: string }[] };
  const updated = await page.request.patch(`${heroes}/${company.heroes[0]?.id ?? ''}`, {
    headers,
    data: { state },
  });
  expect(updated.status()).toBe(200);
  await page.goto(`/adventures/${body.adventureId}`);
  await dismissPlayGuide(page);
  await page.getByRole('radio', { name: /^Sorpréndeme/ }).check();
  await page.getByRole('button', { name: 'Empezar la escena 1' }).click();
  await expect(page.getByRole('article', { name: 'Primera escena' })).toBeVisible();
}

test('descansar, el daño fuera de combate y una Virtud en la tirada', async ({
  page,
}, testInfo) => {
  const errors = watchErrors(page);
  await devLogin(page, 'Melilot');
  await atTheTable(page, testInfo, 'La posada del camino', {
    endurance: 9,
    hope: 4,
    fatigue: 2,
    extraVirtues: ['broken-spells'],
  });
  const log = page.getByRole('log', { name: 'Registro de la escena' });

  await test.step('una noche a cubierto, con Comunidad', async () => {
    await openTorTool(page, 'Descansar');
    const dialog = page.getByRole('dialog', { name: 'Descansar' });
    await dialog.getByRole('radio', { name: /^Descanso Prolongado/ }).click();
    await dialog.getByRole('checkbox', { name: 'Es un lugar seguro y resguardado' }).check();
    await dialog.getByRole('button', { name: 'Subir Pía Tallarrisas' }).click();
    await expect(dialog.getByText(/^Pía Tallarrisas: .*Esperanza/)).toBeVisible();
    await expectFitsScreen(page, 'descansar');
    await dialog.getByRole('button', { name: 'Descansar', exact: true }).click();
    await expect(dialog).toBeHidden();
    const card = log.getByRole('article').last();
    await expect(card).toContainText('Descanso Prolongado');
    await expect(card).toContainText('Gastaron 1 punto de Comunidad');
  });

  await test.step('una caída', async () => {
    await openTorTool(page, 'Daño');
    const dialog = page.getByRole('dialog', { name: 'Daño fuera de combate' });
    await dialog.getByRole('radio', { name: 'Caída' }).click();
    await dialog.getByRole('radio', { name: 'Severo' }).click();
    await dialog.getByRole('textbox', { name: 'Qué pasó (opcional)' }).fill('Cedió la escalera');
    await expectFitsScreen(page, 'daño');
    await dialog.getByRole('button', { name: 'Tirar el daño' }).click();
    await expect(dialog).toBeHidden();
    const card = log.getByRole('article').filter({ hasText: 'Cedió la escalera' });
    await expect(card).toContainText('Pía Tallarrisas');
    await expect(card).toContainText(/Aguante|ileso/);
    await expectFitsScreen(page, 'tarjetas de descanso y daño');
  });

  await test.step('«Hechizos rotos» acierta seguro y marca la habilidad', async () => {
    await openTorTool(page, 'Tirada');
    const dialog = page.getByRole('dialog', { name: 'Tirada' });
    await dialog.getByRole('combobox', { name: 'Habilidad' }).selectOption('song');
    await dialog.getByRole('combobox', { name: 'Usar una Virtud' }).selectOption('Hechizos rotos');
    await expect(dialog.getByText(/Canto queda marcada/)).toBeVisible();
    const hope = dialog.getByRole('checkbox', { name: /^Gastar 1 de Esperanza/ });
    await expect(hope).toBeChecked();
    await expect(hope).toBeDisabled();
    await dialog
      .getByRole('textbox', { name: 'Qué intenta (opcional)' })
      .fill('Romper el encanto de la puerta');
    await expectFitsScreen(page, 'tirada con Virtud');
    await dialog.getByRole('button', { name: 'Tirar', exact: true }).click();
    await expect(dialog).toBeHidden();
    const card = log.getByRole('article').filter({ hasText: 'Romper el encanto' });
    await expect(card).toContainText('Virtud: «Hechizos rotos»');
    await expect(card).toContainText(/éxito/i);
    await expectFitsScreen(page, 'tarjeta con Virtud');
  });

  expect(errors).toEqual([]);
});

test('marcha forzada: la mitad de días, y la Fatiga al llegar', async ({ page }, testInfo) => {
  const errors = watchErrors(page);
  await devLogin(page, 'Estella');
  await atTheTable(page, testInfo, 'A toda prisa');
  await openTorTool(page, 'Viaje');
  const setup = page.getByRole('dialog', { name: 'Viaje' });
  await setup.getByRole('combobox', { name: 'Desde' }).fill('Bree');
  await setup.getByRole('combobox', { name: 'Hasta' }).fill('Rivendel');
  await setup.getByRole('radio', { name: 'Marcha forzada' }).click();
  await expect(setup.getByText(/de Fatiga por la marcha forzada/)).toBeVisible();
  await expectFitsScreen(page, 'marcha forzada');
  await setup.getByRole('button', { name: 'Emprender el viaje' }).click();
  const dialog = page.getByRole('dialog', { name: 'Bree → Rivendel' });
  await expect(dialog.getByText('Marcha forzada', { exact: true }).first()).toBeVisible();
  await dialog.getByRole('button', { name: 'Tirar VIAJAR' }).click();
  await expect(dialog.getByText(/^Hexágono ([1-9]|1\d) de 29$/)).toBeVisible();
  await expectFitsScreen(page, 'en marcha forzada');
  expect(errors).toEqual([]);
});

test('un adversario guardado vuelve en otro combate', async ({ page }, testInfo) => {
  const errors = watchErrors(page);
  await devLogin(page, 'Rosamunda');
  await atTheTable(page, testInfo, 'La araña del puente', { extraVirtues: ['small-folk'] });
  const dialog = page.getByRole('dialog', { name: /^Combate/ });
  const saved = dialog.getByRole('group', { name: 'Guardados de otros combates' });

  await test.step('se inventa y se guarda', async () => {
    await openTorTool(page, 'Combate');
    await expect(saved).toHaveCount(0);
    await dialog.getByRole('button', { name: 'Inventar un adversario' }).click();
    const form = dialog.getByRole('group', { name: 'Adversario propio' });
    await form.getByRole('textbox', { name: 'Cómo se llama' }).fill('Araña del puente');
    await form
      .getByRole('combobox', { name: 'Copiar los números de' })
      .selectOption('Lobo salvaje');
    await form.getByRole('checkbox', { name: 'Guardarlo para otros combates' }).check();
    await expectFitsScreen(page, 'guardar adversario');
    await form.getByRole('button', { name: 'Agregar al combate' }).click();
    await dialog.getByRole('checkbox', { name: 'Es un sitio estrecho' }).check();
    await dialog.getByRole('button', { name: 'Empezar el combate' }).click();
    const field = dialog.getByRole('figure', { name: 'Campo de batalla' });
    await expect(field).toContainText('Araña del puente');
    await expect(field).toContainText('Sitio estrecho');
    await expectFitsScreen(page, 'sitio estrecho');
  });

  await test.step('en el combate siguiente sale en la lista', async () => {
    const end = dialog.getByRole('region', { name: 'Ronda y final' });
    await end.getByRole('combobox', { name: 'Cómo termina' }).selectOption('parley');
    await end.getByRole('button', { name: 'Terminar el combate' }).click();
    await expect(dialog).toBeHidden();
    await openTorTool(page, 'Combate');
    await expect(saved).toContainText('Araña del puente');
    await saved.getByRole('button', { name: 'Agregar: Araña del puente' }).click();
    await expect(dialog.getByText('1 enemigo: Araña del puente')).toBeVisible();
    await expectFitsScreen(page, 'adversario guardado');
  });

  await test.step('y se puede olvidar', async () => {
    page.once('dialog', (confirm) => void confirm.accept());
    await saved.getByRole('button', { name: 'Olvidar: Araña del puente' }).click();
    await expect(saved).toHaveCount(0);
  });

  expect(errors).toEqual([]);
});
