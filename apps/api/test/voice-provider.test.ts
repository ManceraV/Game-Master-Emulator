import { describe, expect, it, vi } from 'vitest';
import { elevenLabsProvider, TtsError } from '../src/modules/voice/provider.ts';

const config = { apiKey: 'clave-secreta', voiceId: 'voz12345', model: 'eleven_v4_turbo' };

describe('ElevenLabs', () => {
  it('traduce el marcado, cuenta medio crédito por carácter en turbo y pide un MP3', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(() =>
      Promise.resolve(new Response(new Uint8Array([1, 2, 3]), { status: 200 })),
    );
    const voice = elevenLabsProvider(config, fetch);
    const text = voice.prepare('[susurro] Hola [pausa] amigo');
    expect(text).toBe('[whispers] Hola [pause] amigo');
    expect(voice.credits(text)).toBe(15);
    const result = await voice.synthesize(text);
    expect([...result.audio]).toEqual([1, 2, 3]);
    expect(result.mime).toBe('audio/mpeg');
    const [url, init] = fetch.mock.calls[0] ?? [];
    expect(url).toBe(
      'https://api.elevenlabs.io/v1/text-to-speech/voz12345?output_format=mp3_44100_64',
    );
    expect(new Headers(init?.headers).get('xi-api-key')).toBe('clave-secreta');
    expect(JSON.parse(init?.body as string)).toEqual({ text, model_id: 'eleven_v4_turbo' });
  });

  it('un modelo sin etiquetas recibe pausas <break> y paga un crédito por carácter', () => {
    const voice = elevenLabsProvider({ ...config, model: 'eleven_multilingual_v2' });
    const text = voice.prepare('[susurro] Hola [pausa] amigo');
    expect(text).toBe('Hola <break time="0.5s" /> amigo');
    expect(voice.credits(text)).toBe(text.length);
  });

  it('un error dice el código de ElevenLabs, nunca la clave', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(() =>
      Promise.resolve(
        Response.json(
          { detail: { status: 'quota_exceeded', message: 'clave-secreta' } },
          { status: 401 },
        ),
      ),
    );
    const error = await elevenLabsProvider(config, fetch)
      .synthesize('Hola')
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(TtsError);
    expect((error as TtsError).message).toBe('ElevenLabs respondió 401: quota_exceeded.');
    expect((error as TtsError).status).toBe(401);
  });

  it('sin red, un error legible', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(() =>
      Promise.reject(new TypeError('fetch failed')),
    );
    await expect(elevenLabsProvider(config, fetch).synthesize('Hola')).rejects.toThrow(
      'ElevenLabs no responde.',
    );
  });
});
