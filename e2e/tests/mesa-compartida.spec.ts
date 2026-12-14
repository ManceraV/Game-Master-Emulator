/**
 * Mesa compartida (D14): dos cuentas, cada una en su navegador, juegan la misma campaña. Ana crea
 * un enlace de invitación, Beto lo abre sin sesión, entra y se une; lo que pregunta cada cual en
 * la Mesa le aparece al otro con su nombre.
 */
import {
  type Browser,
  type BrowserContextOptions,
  expect,
  type Page,
  test,
  type TestInfo,
} from '@playwright/test';
import { devLogin, dismissPlayGuide, expectFitsScreen, watchErrors } from './helpers.ts';

/** Pregunta al GM desde la barra de la Mesa. */
async function ask(page: Page, question: string): Promise<void> {
  await page.getByRole('textbox', { name: 'Pregunta al GM' }).fill(question);
  await page.getByRole('radio', { name: /^Probable/ }).click();
  await page.getByRole('button', { name: 'Tirar', exact: true }).click();
}

const questionCard = (page: Page, question: string) =>
  page
    .getByRole('log', { name: 'Registro de la escena' })
    .getByRole('listitem')
    .filter({ has: page.getByRole('article', { name: 'Pregunta de Destino' }) })
    .filter({ hasText: question });

/** Otra "máquina": mismo dispositivo que el proyecto, cookies y almacenamiento aparte. */
async function otherBrowser(browser: Browser, testInfo: TestInfo) {
  const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch, locale, baseURL } =
    testInfo.project.use;
  const options: BrowserContextOptions = {
    ...(viewport !== undefined && { viewport }),
    ...(userAgent !== undefined && { userAgent }),
    ...(deviceScaleFactor !== undefined && { deviceScaleFactor }),
    ...(isMobile !== undefined && { isMobile }),
    ...(hasTouch !== undefined && { hasTouch }),
    ...(locale !== undefined && { locale }),
    ...(baseURL !== undefined && { baseURL }),
  };
  const context = await browser.newContext(options);
  return { context, page: await context.newPage() };
}

/** Beto abre el enlace sin sesión, entra con su cuenta y acepta la invitación. */
async function joinAs(page: Page, link: string, name: string, title: string): Promise<void> {
  await page.goto(link);
  await expect(page).toHaveURL(/\/login\?next=/);
  await expect(page.getByText('Inicia sesión para unirte a la mesa')).toBeVisible();
  await page.getByRole('textbox', { name: 'Nombre' }).fill(name);
  await page.getByRole('button', { name: 'Entrar en modo desarrollo' }).click();
  await expect(page.getByText('Ana te invita a jugar')).toBeVisible();
  await expect(page.getByRole('heading', { name: `«${title}»` })).toBeVisible();
  await expectFitsScreen(page, 'invitación');
  await page.getByRole('button', { name: 'Unirme a la mesa' }).click();
  await expect(page.getByRole('heading', { name: title })).toBeVisible();
  await expect(page.getByText('Compartida por Ana')).toBeVisible();
}

test('dos cuentas juegan juntas la misma campaña', async ({ page: ana, browser }, testInfo) => {
  const anaErrors = watchErrors(ana);
  const { baseURL } = testInfo.project.use;
  const { context: betoContext, page: beto } = await otherBrowser(browser, testInfo);
  const betoErrors = watchErrors(beto);
  const title = `La Torre Gris ${testInfo.project.name}`;
  let campaignId = '';
  let adventureUrl = '';
  let link = '';

  await test.step('Ana crea la campaña y empieza la primera escena', async () => {
    await devLogin(ana, 'Ana');
    const response = await ana.request.post('/api/v1/campaigns', {
      headers: { origin: baseURL ?? '' },
      data: {
        kind: 'campaign',
        title,
        rpgSystem: 'The One Ring',
        firstAdventure: { threads: ['Llegar a la torre'] },
      },
    });
    expect(response.status()).toBe(201);
    const created = (await response.json()) as { campaign: { id: string }; adventureId: string };
    campaignId = created.campaign.id;
    adventureUrl = `/adventures/${created.adventureId}`;
    await ana.goto(adventureUrl);
    await dismissPlayGuide(ana);
    await ana.getByRole('radio', { name: /^Sorpréndeme/ }).check();
    await ana.getByRole('button', { name: 'Empezar la escena 1' }).click();
    await expect(ana.getByRole('article', { name: 'Primera escena' })).toBeVisible();
  });

  await test.step('Ana crea un enlace de invitación', async () => {
    await ana.goto(`/campaigns/${campaignId}`);
    await ana.getByRole('tab', { name: /^Compañeros de mesa/ }).click();
    await expect(ana.getByText('Por ahora juegas en solitario.', { exact: false })).toBeVisible();
    await ana.getByRole('button', { name: 'Crear enlace de invitación' }).click();
    const input = ana.getByRole('textbox', { name: 'Enlace de invitación' });
    await expect(input).toHaveValue(/\/join\/[A-Za-z0-9_-]{43}$/);
    link = await input.inputValue();
    await expect(ana.getByText(/Usado 0 de 8/)).toBeVisible();
    await expectFitsScreen(ana, 'compañeros de mesa');
  });

  await test.step('Beto abre el enlace, entra con su cuenta y se une', async () => {
    await joinAs(beto, link, 'Beto', title);
    // Beto no gestiona la campaña: ni reglas ni enlaces.
    await beto.getByRole('tab', { name: 'Reglas' }).click();
    await expect(beto.getByText('Solo Ana, que creó la campaña', { exact: false })).toBeVisible();
    await beto.getByRole('tab', { name: /^Compañeros de mesa/ }).click();
    await expect(beto.getByText('2 personas en la mesa')).toBeVisible();
    await expect(beto.getByRole('button', { name: 'Crear enlace de invitación' })).toHaveCount(0);
  });

  await test.step('Beto ve en su inicio la campaña compartida', async () => {
    await beto.goto('/');
    // Los dos proyectos comparten servidor: Beto puede tener más campañas de Ana.
    const card = beto.getByRole('listitem').filter({ hasText: title });
    await expect(card).toBeVisible();
    await expect(card.getByText('Compartida por Ana')).toBeVisible();
  });

  await test.step('lo que pregunta Ana le aparece a Beto, con su nombre', async () => {
    await beto.goto(adventureUrl);
    await dismissPlayGuide(beto);
    await ana.goto(adventureUrl);
    await ask(ana, '¿Hay luz en la torre?');
    await expect(questionCard(ana, '¿Hay luz en la torre?')).toContainText('Ana preguntó');
    const seenByBeto = questionCard(beto, '¿Hay luz en la torre?');
    await expect(seenByBeto).toBeVisible();
    await expect(seenByBeto).toContainText('Ana preguntó');
  });

  await test.step('y lo que pregunta Beto le aparece a Ana', async () => {
    await ask(beto, '¿Nos han visto llegar?');
    await expect(questionCard(beto, '¿Nos han visto llegar?')).toContainText('Beto preguntó');
    const seenByAna = questionCard(ana, '¿Nos han visto llegar?');
    await expect(seenByAna).toBeVisible();
    await expect(seenByAna).toContainText('Beto preguntó');
    await expectFitsScreen(beto, 'la Mesa compartida');
  });

  expect(anaErrors).toEqual([]);
  expect(betoErrors).toEqual([]);
  await betoContext.close();
});

/** Héroe válido (Hobbit Buscatesoros), como en los tests de la API. */
const hobbit = (name: string) => ({
  name,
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
});

test('The One Ring: quien se une tira por la Compañía', async ({
  page: ana,
  browser,
}, testInfo) => {
  const anaErrors = watchErrors(ana);
  const { baseURL } = testInfo.project.use;
  const headers = { origin: baseURL ?? '' };
  const { context: betoContext, page: beto } = await otherBrowser(browser, testInfo);
  const betoErrors = watchErrors(beto);
  const title = `El Vado del Bruinen ${testInfo.project.name}`;
  let adventureUrl = '';
  let link = '';

  await test.step('Ana prepara la Compañía y un enlace', async () => {
    await devLogin(ana, 'Ana');
    const created = await ana.request.post('/api/v1/campaigns', {
      headers,
      data: { kind: 'campaign', title, rpgSystem: 'The One Ring 2e', ruleset: 'tor-strider' },
    });
    expect(created.status()).toBe(201);
    const body = (await created.json()) as { campaign: { id: string }; adventureId: string };
    adventureUrl = `/adventures/${body.adventureId}`;
    const hero = await ana.request.post(`/api/v1/campaigns/${body.campaign.id}/tor/heroes`, {
      headers,
      data: { playerName: 'Ana', build: hobbit('Pía Tallarrisas') },
    });
    expect(hero.status()).toBe(201);
    const invite = await ana.request.post(`/api/v1/campaigns/${body.campaign.id}/invites`, {
      headers,
    });
    expect(invite.status()).toBe(201);
    link = `${baseURL ?? ''}/join/${((await invite.json()) as { token: string }).token}`;
  });

  await test.step('Beto se une y tira por la heroína de Ana', async () => {
    await joinAs(beto, link, 'Beto', title);
    await beto.goto(adventureUrl);
    await dismissPlayGuide(beto);
    // La aventura aún no ha empezado: Beto abre la primera escena.
    await beto.getByRole('radio', { name: /^Sorpréndeme/ }).check();
    await beto.getByRole('button', { name: 'Empezar la escena 1' }).click();
    await expect(beto.getByRole('article', { name: 'Primera escena' })).toBeVisible();
    await beto
      .getByRole('button', { name: 'Tirada', exact: true })
      .filter({ visible: true })
      .click();
    const dialog = beto.getByRole('dialog', { name: 'Tirada' });
    await dialog.getByRole('radio', { name: /^Pía Tallarrisas/ }).click();
    await dialog.getByRole('textbox', { name: 'Qué intenta (opcional)' }).fill('Cruzar el vado');
    await dialog.getByRole('button', { name: 'Tirar', exact: true }).click();
    await expect(dialog).toBeHidden();
    const roll = beto
      .getByRole('log', { name: 'Registro de la escena' })
      .getByRole('listitem')
      .filter({ hasText: 'Cruzar el vado' });
    await expect(roll).toContainText(/Éxito|Fallo/);
    await expect(roll).toContainText('Jugada de Beto');
    await expectFitsScreen(beto, 'Mesa TOR compartida');
  });

  await test.step('Ana ve la tirada de Beto en su Mesa', async () => {
    await ana.goto(adventureUrl);
    await dismissPlayGuide(ana);
    const roll = ana
      .getByRole('log', { name: 'Registro de la escena' })
      .getByRole('listitem')
      .filter({ hasText: 'Cruzar el vado' });
    await expect(roll).toContainText('Jugada de Beto');
  });

  expect(anaErrors).toEqual([]);
  expect(betoErrors).toEqual([]);
  await betoContext.close();
});
