import { describe, expect, it, vi } from 'vitest';
import { elevenLabsProvider, TtsError } from '../src/modules/voice/provider.ts';

/** El reparto de estas pruebas: Gandalf, voz grave; el resto, el narrador. */
const voiceOf = (speaker: string | null) => (speaker === 'Gandalf' ? 'vozgrave1' : 'voz12345');
const config = { apiKey: 'clave-secreta', voiceId: 'voz12345', model: 'eleven_v4_turbo' };

describe('ElevenLabs', () => {
  it('traduce el marcado, cuenta medio crédito por carácter en turbo y pide un MP3', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(() =>
      Promise.resolve(new Response(new Uint8Array([1, 2, 3]), { status: 200 })),
    );
    const voice = elevenLabsProvider(config, fetch);
    const lines = voice.prepare('[susurro] Hola [pausa] amigo', voiceOf);
    const text = '[whispers] Hola [pause] amigo';
    expect(lines).toEqual([{ voiceId: 'voz12345', text }]);
    expect(voice.credits(lines)).toBe(15);
    const result = await voice.synthesize(lines);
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
    const lines = voice.prepare('[susurro] Hola [pausa] amigo', voiceOf);
    const text = 'Hola <break time="0.5s" /> amigo';
    expect(lines).toEqual([{ voiceId: 'voz12345', text }]);
    expect(voice.credits(lines)).toBe(text.length);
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
      .synthesize([{ voiceId: 'voz12345', text: 'Hola' }])
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(TtsError);
    expect((error as TtsError).message).toBe('ElevenLabs respondió 401: quota_exceeded.');
    expect((error as TtsError).status).toBe(401);
  });

  it('sin red, un error legible', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(() =>
      Promise.reject(new TypeError('fetch failed')),
    );
    await expect(
      elevenLabsProvider(config, fetch).synthesize([{ voiceId: 'voz12345', text: 'Hola' }]),
    ).rejects.toThrow('ElevenLabs no responde.');
  });
});

describe('ElevenLabs a varias voces', () => {
  const RAW =
    'La puerta cede. [voz: Gandalf] [grito] ¡Atrás! [voz: Nadie] ¿Quién? [narrador] Silencio.';
  const LINES = [
    { voiceId: 'voz12345', text: 'La puerta cede.' },
    { voiceId: 'vozgrave1', text: '[shouting] ¡Atrás!' },
    // «Nadie» no tiene voz propia: la dice el narrador, de seguido con lo suyo.
    { voiceId: 'voz12345', text: '¿Quién? Silencio.' },
  ];
  const answers = (...responses: (() => Response)[]) => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    for (const response of responses)
      fetch.mockImplementationOnce(() => Promise.resolve(response()));
    const sent = (index: number) => {
      const [url, init] = fetch.mock.calls[index] ?? [];
      return { url, body: JSON.parse(init?.body as string) as unknown };
    };
    return { fetch, sent };
  };
  const audio = () => new Response(new Uint8Array([1]), { status: 200 });
  const refuse = (status: number, code: string) => () =>
    Response.json({ detail: { code } }, { status });

  it('lo pide de una vez, cada trozo con su voz', async () => {
    const { fetch, sent } = answers(audio);
    const voice = elevenLabsProvider(config, fetch);
    const lines = voice.prepare(RAW, voiceOf);
    expect(lines).toEqual(LINES);
    const result = await voice.synthesize(lines);
    expect(result).not.toHaveProperty('castProblem');
    expect(sent(0)).toEqual({
      url: 'https://api.elevenlabs.io/v1/text-to-dialogue?output_format=mp3_44100_64',
      body: {
        model_id: 'eleven_v4_turbo',
        inputs: LINES.map((l) => ({ text: l.text, voice_id: l.voiceId })),
      },
    });
  });

  it('con otro modelo para los diálogos, se paga el suyo', () => {
    const voice = elevenLabsProvider({ ...config, dialogueModel: 'eleven_v4' });
    const lines = voice.prepare(RAW, voiceOf);
    const characters = LINES.reduce((sum, l) => sum + l.text.length, 0);
    expect(voice.credits(lines)).toBe(characters);
    expect(voice.credits(voice.prepare('Hola', voiceOf))).toBe(2);
  });

  it('si ElevenLabs no puede con el diálogo, lo lee entero el narrador y se sabe por qué', async () => {
    const { fetch, sent } = answers(refuse(404, 'voice_not_found'), audio);
    const result = await elevenLabsProvider(config, fetch).synthesize(LINES);
    expect(result.castProblem).toBe('voice_not_found');
    expect(sent(1)).toEqual({
      url: 'https://api.elevenlabs.io/v1/text-to-speech/voz12345?output_format=mp3_44100_64',
      body: {
        model_id: 'eleven_v4_turbo',
        text: 'La puerta cede. [shouting] ¡Atrás! [normal voice] ¿Quién? Silencio.',
      },
    });
  });

  it('si el modelo de siempre no entiende etiquetas, el narrador no las lee en voz alta', async () => {
    const { fetch, sent } = answers(refuse(400, 'model_not_supported'), audio);
    const voice = elevenLabsProvider(
      { ...config, model: 'eleven_multilingual_v2', dialogueModel: 'eleven_v4' },
      fetch,
    );
    await voice.synthesize(voice.prepare(RAW, voiceOf));
    expect(sent(0).body).toMatchObject({
      model_id: 'eleven_v4',
      inputs: LINES.map((l) => ({ text: l.text, voice_id: l.voiceId })),
    });
    expect(sent(1).body).toEqual({
      model_id: 'eleven_multilingual_v2',
      text: 'La puerta cede. ¡Atrás! ¿Quién? Silencio.',
    });
  });

  it('el susurro de uno no pasa a otro que suena con la misma voz', () => {
    const lines = elevenLabsProvider(config).prepare(
      '[voz: Ana] [susurro] Ven. [voz: Luis] ¿Adónde?',
      voiceOf,
    );
    expect(lines).toEqual([
      { voiceId: 'voz12345', text: '[whispers] Ven. [normal voice] ¿Adónde?' },
    ]);
  });

  it('sin saldo o con mala clave no insiste', async () => {
    const { fetch } = answers(refuse(401, 'quota_exceeded'));
    await expect(elevenLabsProvider(config, fetch).synthesize(LINES)).rejects.toThrow(
      'ElevenLabs respondió 401: quota_exceeded.',
    );
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('un modelo que no sabe de diálogos lo lee todo con una voz', () => {
    const voice = elevenLabsProvider({ ...config, model: 'eleven_multilingual_v2' });
    expect(voice.prepare(RAW, voiceOf)).toEqual([
      { voiceId: 'voz12345', text: 'La puerta cede. ¡Atrás! ¿Quién? Silencio.' },
    ]);
  });
});
