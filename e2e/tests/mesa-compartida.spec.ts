/**
 * Mesa compartida (D14): dos cuentas, cada una en su navegador, juegan la misma campaña. Ana crea
 * un enlace de invitación, Beto lo abre sin sesión, entra y se une; lo que pregunta cada cual en
 * la Mesa le aparece al otro con su nombre.
 */
import { type BrowserContextOptions, expect, type Page, test } from '@playwright/test';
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

test('dos cuentas juegan juntas la misma campaña', async ({ page: ana, browser }, testInfo) => {
  const anaErrors = watchErrors(ana);
  // Beto usa otro contexto (otra "máquina"): mismas opciones de dispositivo, cookies aparte.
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
  const betoContext = await browser.newContext(options);
  const beto = await betoContext.newPage();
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
    await beto.goto(link);
    await expect(beto).toHaveURL(/\/login\?next=/);
    await expect(beto.getByText('Inicia sesión para unirte a la mesa')).toBeVisible();
    await beto.getByRole('textbox', { name: 'Nombre' }).fill('Beto');
    await beto.getByRole('button', { name: 'Entrar en modo desarrollo' }).click();
    await expect(beto.getByText('Ana te invita a jugar')).toBeVisible();
    await expect(beto.getByRole('heading', { name: `«${title}»` })).toBeVisible();
    await expectFitsScreen(beto, 'invitación');
    await beto.getByRole('button', { name: 'Unirme a la mesa' }).click();
    await expect(beto.getByRole('heading', { name: title })).toBeVisible();
    await expect(beto.getByText('Compartida por Ana')).toBeVisible();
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
