/**
 * La crónica (docs/04 D33, docs/14): lo jugado se lee como un libro, un capítulo se pule a mano y
 * se elige qué versión se lee, los dados del margen se quitan, y el libro se imprime sin la
 * interfaz. Las ilustraciones las pinta un servicio de mentira (fake-openai.ts).
 */
import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { devLogin, dismissPlayGuide, expectFitsScreen, watchErrors } from './helpers.ts';

test('lee la aventura como un libro, pule un capítulo y lo imprime', async ({ page }) => {
  const errors = watchErrors(page);
  await devLogin(page, 'Cronista');
  await page.getByRole('link', { name: 'Nueva campaña' }).first().click();
  await page.getByRole('button', { name: 'Siguiente' }).click();
  await page.getByRole('button', { name: 'Empezar ya con valores por defecto' }).click();
  await dismissPlayGuide(page);
  const adventureUrl = new URL(page.url()).pathname.split('/').slice(0, 3).join('/');
  const api = `/api/v1${adventureUrl}`;
  const post = async (path: string, data: Record<string, unknown>) => {
    const response = await page.request.post(`${api}/${path}`, {
      data,
      headers: { Origin: new URL(page.url()).origin, 'Idempotency-Key': randomUUID() },
    });
    expect(response.ok(), `${path}: ${await response.text()}`).toBe(true);
  };

  await test.step('juega tres escenas', async () => {
    await post('narrate', {
      text: 'Llueve desde hace tres días. El camino de la loma es un arroyo de barro, y la torre aparece de golpe entre la niebla, más alta de lo que decían en la aldea.\n\nNo hay luz en ninguna ventana. La puerta está entornada, y alguien ha dejado en el umbral un cuenco de leche que todavía humea.',
    });
    await post('fate-questions', {
      question: '¿Hay alguien vigilando la torre?',
      odds: 'likely',
      manualRolls: [1],
    });
    await post('narrate', {
      text: 'La luz de una vela pasa detrás de una ventana y se apaga.\n\n[voz: Lila] ¿Hola? Venimos de parte del molinero.\n\n[narrador] Nadie contesta. Arriba, muy despacio, cruje una tabla.',
    });
    await post('illustrations', {
      description: 'Una torre de piedra bajo la lluvia, con la puerta entornada.',
      caption: 'La torre de la loma',
    });
    const state = (await (await page.request.get(api)).json()) as {
      currentScene: { id: string };
    };
    await post('journal', {
      body: 'El molinero no dijo quién vive aquí. Preguntarle al volver.',
      sceneId: state.currentScene.id,
    });
    await post('scenes/current/end', {
      summary: 'Llegan a la torre de la loma y descubren que alguien los esperaba.',
      pcInControl: true,
    });
    await post('scenes', { expectedScene: 'Suben por la escalera', manualRolls: [10] });
    await post('narrate', {
      text: 'La escalera gira sobre sí misma y huele a cera. En el segundo piso hay una mesa puesta para cuatro.',
    });
    await post('fate-questions', {
      question: '¿Siguen solos en la sala?',
      odds: 'fiftyFifty',
      manualRolls: [100],
    });
    await post('narrate', {
      text: 'La puerta se cierra detrás de Lila. Cuando se da la vuelta, en la cuarta silla hay alguien sentado.',
    });
    await post('scenes/current/end', { summary: 'La cena estaba servida.', pcInControl: false });
    await post('scenes', { expectedScene: 'El anfitrión habla', manualRolls: [10] });
    await post('narrate', { text: '[voz: Anfitrión] Se enfría la sopa.' });
    await expect
      .poll(async () => {
        const response = await page.request.get(`${api}/illustrations`);
        const { illustrations } = (await response.json()) as {
          illustrations: { status: string }[];
        };
        return illustrations[0]?.status;
      })
      .toBe('ready');
  });

  const book = page.getByRole('article');
  const first = book.locator('#capitulo-1');
  await test.step('se lee como un libro, desde el diario', async () => {
    await page.goto(`${adventureUrl}/journal`);
    await page.getByRole('link', { name: 'Leer la crónica' }).click();
    await expect(first.getByRole('heading', { name: 'Capítulo 1' })).toBeVisible();
    await expect(first).toContainText('El camino de la loma es un arroyo de barro');
    await expect(first).toContainText('Lila¿Hola? Venimos de parte del molinero.');
    await expect(first).toContainText('El molinero no dijo quién vive aquí');
    await expect(book.locator('#capitulo-2')).toContainText('¿Siguen solos en la sala?');
    await expectFitsScreen(page, 'crónica');
  });

  await test.step('el índice lleva al capítulo', async () => {
    await page.getByRole('navigation', { name: 'Índice' }).getByText('Capítulo 2').click();
    await expect(book.locator('#capitulo-2 h2')).toBeInViewport();
    await expectFitsScreen(page, 'crónica, capítulo 2');
  });

  await test.step('pule un capítulo a mano', async () => {
    await first.getByRole('button', { name: 'Pulir el capítulo 1' }).click();
    const dialog = page.getByRole('dialog', { name: 'Pulir el capítulo 1' });
    const body = dialog.getByLabel(/^Texto/);
    await expect(body).toHaveValue(/—¿Hola\? Venimos de parte del molinero\./);
    await expectFitsScreen(page, 'pulir un capítulo');
    await dialog.getByLabel('Título').fill('El cuenco de leche');
    await body.fill(
      'Llovía desde hacía tres días cuando la torre salió de la niebla.\n\nLa puerta estaba entornada. En el umbral, un cuenco de leche todavía humeaba.\n\n[ilustración 1]\n\n* * *\n\n—¿Hola? —dijo Lila—. Venimos de parte del molinero.\n\nArriba, muy despacio, crujió una tabla.',
    );
    await dialog.getByRole('button', { name: 'Guardar' }).click();
    await expect(dialog).toBeHidden();
    await expect(
      first.getByRole('heading', { name: 'Capítulo 1: El cuenco de leche' }),
    ).toBeVisible();
    await expect(first).toContainText('Arriba, muy despacio, crujió una tabla.');
    await expectFitsScreen(page, 'capítulo pulido');
  });

  await test.step('se puede volver a lo jugado', async () => {
    await first.getByRole('button', { name: 'Lo jugado' }).click();
    await expect(first).toContainText('El camino de la loma es un arroyo de barro');
    await first.getByRole('button', { name: 'Versión pulida', exact: true }).click();
    await expect(first).toContainText('crujió una tabla');
  });

  await test.step('los dados del margen se quitan, y se recuerda', async () => {
    const dice = page.getByRole('checkbox', { name: 'Los dados, al margen' });
    const moment = book.getByText('¿Siguen solos en la sala?');
    await expect(moment).toBeVisible();
    await dice.uncheck();
    await expect(moment).toBeHidden();
    await page.reload();
    await expect(dice).not.toBeChecked();
    await dice.check();
  });

  await test.step('se imprime el libro, sin la interfaz', async () => {
    await page.evaluate(() => {
      window.print = () => {
        document.body.dataset['printed'] = document.title;
      };
    });
    await page.getByRole('button', { name: 'Imprimir o guardar en PDF' }).click();
    await expect(page.locator('body')).toHaveAttribute('data-printed', /· Crónica$/);
    await page.emulateMedia({ media: 'print' });
    await expect(page.getByRole('banner')).toBeHidden();
    await expect(page.getByRole('button', { name: /^Cambiar la versión/ })).toBeHidden();
    await expect(first.getByRole('heading')).toBeVisible();
    await expectFitsScreen(page, 'crónica en papel');
  });

  expect(errors).toEqual([]);
});
