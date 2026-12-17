/**
 * Voz del GM (D15): la pantalla activa «Narrar en esta pantalla», el GM publica una narración (como
 * haría Claude con gm_narrate) y la Mesa la muestra en su tarjeta y la lee en voz alta. La voz del
 * navegador es falsa: apunta lo que diría. Sin voz en el servidor, no se llama a ElevenLabs. Y las
 * voces de los personajes (D27): cada quien habla con la suya y en el panel se cambia.
 */
import { expect, type Page, test } from '@playwright/test';
import { devLogin, dismissPlayGuide, expectFitsScreen, watchErrors } from './helpers.ts';

interface Said {
  text: string;
  voice: string;
  pitch: number;
}

/** Sustituye la voz del navegador antes de cargar la página: guarda las frases en `__spoken`. */
async function fakeSpeech(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const spoken: { text: string; voice: string; pitch: number }[] = [];
    Object.assign(window, { __spoken: spoken });
    class Utterance {
      text: string;
      lang = '';
      voice: { name: string } | null = null;
      rate = 1;
      pitch = 1;
      volume = 1;
      onend: (() => void) | null = null;
      onerror: ((e: { error: string }) => void) | null = null;
      constructor(text: string) {
        this.text = text;
      }
    }
    const voices = ['Dalia', 'Jorge', 'Sabina'].map((name, i) => ({
      name,
      lang: 'es-MX',
      voiceURI: name,
      default: i === 0,
    }));
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: Utterance });
    Object.defineProperty(window, 'speechSynthesis', {
      value: {
        speak(u: Utterance) {
          spoken.push({ text: u.text, voice: u.voice?.name ?? '', pitch: u.pitch });
          setTimeout(() => u.onend?.(), 10);
        },
        cancel() {
          // Nada que cortar.
        },
        getVoices: () => voices,
        addEventListener() {
          // Las voces ya están.
        },
        removeEventListener() {
          // Nada que quitar.
        },
      },
    });
  });
}

const said = (page: Page) =>
  page.evaluate(() => (window as unknown as { __spoken: Said[] }).__spoken);
const spoken = async (page: Page) => (await said(page)).map((u) => u.text);

/** Publica una narración como la haría Claude con gm_narrate. */
const narrate = (page: Page, adventureId: string, body: { text: string; cast?: unknown }) =>
  page.evaluate(
    async ([id, json]) => {
      const response = await fetch(`/api/v1/adventures/${id}/narrate`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: json,
      });
      return response.status;
    },
    [adventureId, JSON.stringify(body)] as const,
  );

test('la Mesa lee en voz alta lo que narra el GM', async ({ page }) => {
  const errors = watchErrors(page);
  await fakeSpeech(page);
  await devLogin(page, 'Galadriel');
  await page.getByRole('link', { name: 'Nueva campaña' }).first().click();
  await page.getByRole('button', { name: 'Siguiente' }).click();
  await page.getByRole('button', { name: 'Empezar ya con valores por defecto' }).click();
  await dismissPlayGuide(page);
  const adventureId = /\/adventures\/([0-9a-f-]+)/.exec(page.url())?.[1] ?? '';
  const log = page.getByRole('log', { name: 'Registro de la escena' });

  await test.step('esta pantalla narra', async () => {
    await page.getByRole('button', { name: 'Voz y sonido' }).click();
    const dialog = page.getByRole('dialog', { name: 'Voz y sonido' });
    await expect(dialog.getByText('No hay voz en el servidor')).toBeVisible();
    await dialog.getByRole('checkbox', { name: 'Narrar en esta pantalla' }).check();
    await expectFitsScreen(page, 'panel de voz');
    await dialog.getByRole('button', { name: 'Probar la voz' }).click();
    await expect.poll(() => spoken(page)).toContain('Nadie la tocó.');
    await dialog.getByRole('button', { name: 'Cerrar' }).click();
  });

  await test.step('el GM narra y la Mesa la lee sola', async () => {
    expect(
      await narrate(page, adventureId, {
        text: '[susurro] El viento apaga las velas. [pausa corta] [normal] ¿Quién entra primero?',
      }),
    ).toBe(200);
    const card = log.getByRole('article', { name: 'Narración del GM' });
    await expect(card).toContainText('El viento apaga las velas. ¿Quién entra primero?');
    await expect
      .poll(() => spoken(page), { timeout: 15_000 })
      .toEqual(expect.arrayContaining(['El viento apaga las velas.', '¿Quién entra primero?']));
    await expectFitsScreen(page, 'narración en la Mesa');
  });

  await test.step('cada personaje habla con su voz', async () => {
    expect(
      await narrate(page, adventureId, {
        text: 'La puerta cede. [voz: Osric] ¡Atrás, o suelto a los perros! [voz: Berit] No les hagan caso. [narrador] Nadie se mueve.',
        cast: [{ name: 'Osric', voice: 'deepMale' }],
      }),
    ).toBe(200);
    const card = log.getByRole('article', { name: 'Narración del GM' }).last();
    await expect(card).toContainText('¡Atrás, o suelto a los perros!');
    await expect(card).not.toContainText('[voz');
    await expect.poll(() => spoken(page), { timeout: 15_000 }).toContain('Nadie se mueve.');
    const lines = await said(page);
    const line = (text: string) => lines.find((u) => u.text === text);
    expect(line('Nadie se mueve.')).toMatchObject({ voice: 'Dalia', pitch: 1 });
    expect(line('¡Atrás, o suelto a los perros!')).toMatchObject({ voice: 'Jorge', pitch: 0.7 });
    // A Berit no la repartió Claude: la app le da otra, distinta de la del narrador y la de Osric.
    expect(line('No les hagan caso.')).toMatchObject({ voice: 'Jorge', pitch: 1 });
  });

  await test.step('el reparto se ve y se cambia en el panel', async () => {
    await page.getByRole('button', { name: 'Voz y sonido' }).click();
    const cast = page
      .getByRole('dialog', { name: 'Voz y sonido' })
      .getByRole('region', { name: 'Voces de los personajes' });
    const osric = cast.getByRole('combobox', { name: 'Osric' });
    await expect(osric).toHaveValue('deepMale');
    await osric.scrollIntoViewIfNeeded();
    await expectFitsScreen(page, 'reparto de voces');
    await osric.selectOption({ label: 'Criatura' });
    await expect(cast.getByText('la eligió Claude')).toHaveCount(0);
    await cast.getByRole('combobox', { name: 'Personaje' }).fill('La abadesa');
    await cast.getByRole('combobox', { name: 'Tipo de voz' }).selectOption({ label: 'Anciana' });
    await cast.getByRole('button', { name: 'Añadir' }).click();
    await expect(cast.getByRole('combobox', { name: 'La abadesa' })).toHaveValue('oldWoman');
    await cast.getByRole('button', { name: 'Quitar la voz de Berit' }).click();
    await expect(cast.getByRole('combobox', { name: 'Berit' })).toHaveCount(0);
    await page.reload();
    await page.getByRole('button', { name: 'Voz y sonido' }).click();
    await expect(osric).toHaveValue('creature');
  });

  expect(errors).toEqual([]);
});
