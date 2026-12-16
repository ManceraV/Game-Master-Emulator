/**
 * Tiempo real (D23): lo que cambia fuera de esta pestaña (otra persona, Claude) aparece al momento
 * por el canal en vivo, sin estar preguntando cada pocos segundos. Si el canal no funciona, la Mesa
 * sigue con su sondeo.
 */
import { expect, type Page, test, type TestInfo } from '@playwright/test';
import { devLogin, dismissPlayGuide, watchErrors } from './helpers.ts';

/** Campaña nueva con la primera escena abierta en la Mesa. */
async function openTable(page: Page, testInfo: TestInfo, title: string): Promise<string> {
  await devLogin(page, 'Ana');
  const response = await page.request.post('/api/v1/campaigns', {
    headers: { origin: testInfo.project.use.baseURL ?? '' },
    data: { kind: 'oneShot', title: `${title} ${testInfo.project.name}`, rpgSystem: 'Fate' },
  });
  expect(response.status()).toBe(201);
  const { adventureId } = (await response.json()) as { adventureId: string };
  await page.goto(`/adventures/${adventureId}`);
  await dismissPlayGuide(page);
  await page.getByRole('radio', { name: /^Sorpréndeme/ }).check();
  await page.getByRole('button', { name: 'Empezar la escena 1' }).click();
  await expect(page.getByRole('article', { name: 'Primera escena' })).toBeVisible();
  return adventureId;
}

/** Una pregunta hecha desde fuera de la web, como haría Claude. */
async function askFromOutside(page: Page, testInfo: TestInfo, id: string, question: string) {
  const response = await page.request.post(`/api/v1/adventures/${id}/fate-questions`, {
    headers: {
      origin: testInfo.project.use.baseURL ?? '',
      'idempotency-key': crypto.randomUUID(),
    },
    data: { question, odds: 'likely' },
  });
  expect(response.status()).toBe(200);
}

test('lo que pasa fuera de la pestaña aparece al momento, sin sondear', async ({
  page,
}, testInfo) => {
  const errors = watchErrors(page);
  const adventureId = await openTable(page, testInfo, 'Canal en vivo');

  const reads: string[] = [];
  await test.step('con el canal abierto no se pregunta cada pocos segundos', async () => {
    const live = page.waitForResponse((r) => r.url().endsWith('/live'));
    await page.reload();
    expect((await live).headers()['content-type']).toContain('text/event-stream');
    await expect(page.getByRole('article', { name: 'Primera escena' })).toBeVisible();
    // Al conectar se pone al día una vez; después, silencio (el sondeo era cada 4 s).
    await page.waitForTimeout(1500);
    page.on('request', (r) => {
      if (r.method() === 'GET' && r.url().includes(`/adventures/${adventureId}`)) {
        reads.push(r.url());
      }
    });
    await page.waitForTimeout(5000);
    expect(reads).toEqual([]);
  });

  await test.step('lo que hace otro llega en menos de dos segundos', async () => {
    await askFromOutside(page, testInfo, adventureId, '¿Se oye la campana?');
    await expect(
      page.getByRole('article', { name: 'Pregunta de Destino' }).filter({ hasText: 'campana' }),
    ).toBeVisible({ timeout: 2000 });
    expect(reads.length).toBeGreaterThan(0);
  });

  await test.step('lo que hace esta pestaña no la hace volver a pedirlo todo', async () => {
    await page.waitForTimeout(500);
    reads.length = 0;
    await page.getByRole('textbox', { name: 'Pregunta al GM' }).fill('¿Hay alguien más?');
    await page.getByRole('radio', { name: /^Probable/ }).click();
    await page.getByRole('button', { name: 'Tirar', exact: true }).click();
    await expect(
      page.getByRole('article', { name: 'Pregunta de Destino' }).filter({ hasText: 'alguien' }),
    ).toBeVisible();
    await page.waitForTimeout(700);
    expect(reads).toEqual([]);
  });
  expect(errors).toEqual([]);
});

test('sin el canal, la Mesa sigue preguntando cada pocos segundos', async ({ page }, testInfo) => {
  await page.route('**/live', (route) => route.abort());
  const adventureId = await openTable(page, testInfo, 'Sin canal');
  await askFromOutside(page, testInfo, adventureId, '¿Aguanta el puente?');
  await expect(
    page.getByRole('article', { name: 'Pregunta de Destino' }).filter({ hasText: 'puente' }),
  ).toBeVisible({ timeout: 8000 });
});
