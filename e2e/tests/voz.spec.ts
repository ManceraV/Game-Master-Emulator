/**
 * Voz del GM (D15): la pantalla activa «Narrar en esta pantalla», el GM publica una narración (como
 * haría Claude con gm_narrate) y la Mesa la muestra en su tarjeta y la lee en voz alta. La voz del
 * navegador es falsa: apunta lo que diría. Sin voz en el servidor, no se llama a ElevenLabs.
 */
import { expect, type Page, test } from '@playwright/test';
import { devLogin, dismissPlayGuide, expectFitsScreen, watchErrors } from './helpers.ts';

/** Sustituye la voz del navegador antes de cargar la página: guarda las frases en `__spoken`. */
async function fakeSpeech(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const spoken: string[] = [];
    Object.assign(window, { __spoken: spoken });
    class Utterance {
      text: string;
      lang = '';
      voice: unknown = null;
      rate = 1;
      volume = 1;
      onend: (() => void) | null = null;
      onerror: ((e: { error: string }) => void) | null = null;
      constructor(text: string) {
        this.text = text;
      }
    }
    const voices = [{ name: 'Voz de prueba', lang: 'es-MX', voiceURI: 'prueba', default: true }];
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: Utterance });
    Object.defineProperty(window, 'speechSynthesis', {
      value: {
        speak(u: Utterance) {
          spoken.push(u.text);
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

const spoken = (page: Page) =>
  page.evaluate(() => (window as unknown as { __spoken: string[] }).__spoken);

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
    await page.getByRole('button', { name: 'Voz del GM' }).click();
    const dialog = page.getByRole('dialog', { name: 'Voz del GM' });
    await expect(dialog.getByText('No hay voz en el servidor')).toBeVisible();
    await dialog.getByRole('checkbox', { name: 'Narrar en esta pantalla' }).check();
    await expectFitsScreen(page, 'panel de voz');
    await dialog.getByRole('button', { name: 'Probar la voz' }).click();
    await expect.poll(() => spoken(page)).toContain('Nadie la tocó.');
    await dialog.getByRole('button', { name: 'Cerrar' }).click();
  });

  await test.step('el GM narra y la Mesa la lee sola', async () => {
    const status = await page.evaluate(async (id) => {
      const response = await fetch(`/api/v1/adventures/${id}/narrate`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          text: '[susurro] El viento apaga las velas. [pausa corta] [normal] ¿Quién entra primero?',
        }),
      });
      return response.status;
    }, adventureId);
    expect(status).toBe(200);
    const card = log.getByRole('article', { name: 'Narración del GM' });
    await expect(card).toContainText('El viento apaga las velas. ¿Quién entra primero?');
    await expect
      .poll(() => spoken(page), { timeout: 15_000 })
      .toEqual(expect.arrayContaining(['El viento apaga las velas.', '¿Quién entra primero?']));
    await expectFitsScreen(page, 'narración en la Mesa');
  });

  expect(errors).toEqual([]);
});
