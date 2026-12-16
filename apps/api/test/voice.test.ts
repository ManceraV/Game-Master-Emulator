/**
 * Voz del GM (D15): la narración es un evento del registro; con proveedor, el servidor genera su
 * audio una sola vez, lo guarda y lleva la cuenta de los créditos del mes.
 */
import { taggedNarration } from '@gme/content';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TtsError, type TtsProvider } from '../src/modules/voice/provider.ts';
import { api, Client, createTestApp, type TestApp } from './helpers.ts';
import { connectMcp, mcp, toolText } from './mcp-helpers.ts';

/** Proveedor falso: cuesta un crédito por carácter y responde un «MP3» de tres bytes. */
function fakeVoice() {
  const calls: string[] = [];
  const state = { fail: false };
  const provider: TtsProvider = {
    id: 'elevenlabs',
    model: 'eleven_v4_turbo',
    voiceId: 'voz12345',
    prepare: (raw) => taggedNarration(raw, true),
    credits: (text) => text.length,
    synthesize(text) {
      calls.push(text);
      if (state.fail) {
        return Promise.reject(new TtsError('ElevenLabs respondió 401: invalid_api_key.', 401));
      }
      return Promise.resolve({ audio: new Uint8Array([73, 68, 51]), mime: 'audio/mpeg' });
    },
  };
  return { provider, calls, state };
}

interface Narrated {
  events: { id: string; kind: string; value: { plain: string; characters: number } }[];
}

async function setUp(t: TestApp, name: string) {
  const client = new Client(t.app);
  await client.devLogin(name);
  const created = await client.json<{ adventureId: string }>(
    client.post(api('/campaigns'), {
      kind: 'campaign',
      title: 'La cripta',
      rpgSystem: 'D&D 5e',
    }),
  );
  return { client, adventureId: created.adventureId };
}

const audioPath = (adventureId: string, eventId: string) =>
  api(`/adventures/${adventureId}/narrations/${eventId}/audio`);

describe('sin voz en el servidor', () => {
  let t: TestApp;
  let client: Client;
  let adventureId: string;
  beforeAll(async () => {
    t = await createTestApp();
    ({ client, adventureId } = await setUp(t, 'Narradora'));
  });
  afterAll(() => t.close());

  it('la narración queda en el registro, sin marcas en su valor', async () => {
    const response = await client.post(api(`/adventures/${adventureId}/narrate`), {
      text: '[susurro] La puerta cede… [pausa larga] ¿Qué hacen?',
    });
    expect(response.statusCode, response.body).toBe(200);
    const [event] = response.json<Narrated>().events;
    expect(event?.kind).toBe('narration');
    expect(event?.value).toEqual({ plain: 'La puerta cede… ¿Qué hacen?', characters: 27 });

    const audio = await client.get(audioPath(adventureId, event?.id ?? ''));
    expect(audio.statusCode).toBe(409);
    expect(audio.json<{ error: { message: string } }>().error.message).toMatch(
      /no está configurada/,
    );
    const voice = await client.json(client.get(api('/voice')));
    expect(voice).toEqual({
      provider: null,
      model: null,
      creditsUsed: 0,
      creditsLimit: 0,
      available: false,
    });
  });

  it('una narración con solo marcas no vale', async () => {
    const response = await client.post(api(`/adventures/${adventureId}/narrate`), {
      text: '[pausa] [susurro]',
    });
    expect(response.statusCode).toBe(400);
  });

  it('se puede anular con un retcon', async () => {
    const narrated = await client.json<Narrated>(
      client.post(api(`/adventures/${adventureId}/narrate`), { text: 'Llueve.' }),
    );
    const response = await client.post(api(`/events/${narrated.events[0]?.id ?? ''}/retcon`), {
      reason: 'Me adelanté',
    });
    expect(response.statusCode, response.body).toBe(200);
  });
});

describe('con ElevenLabs', () => {
  let t: TestApp;
  let client: Client;
  let adventureId: string;
  const voice = fakeVoice();
  const used = async () =>
    (await client.json<{ creditsUsed: number }>(client.get(api('/voice')))).creditsUsed;

  beforeAll(async () => {
    t = await createTestApp(
      {
        ELEVENLABS_API_KEY: 'clave-de-prueba',
        ELEVENLABS_VOICE_ID: 'voz12345',
        TTS_MONTHLY_CREDITS: '120',
      },
      { voiceProvider: voice.provider },
    );
    ({ client, adventureId } = await setUp(t, 'Narradora'));
  });
  afterAll(() => t.close());

  let first = '';

  it('genera el audio una sola vez aunque lo pidan las dos PCs', async () => {
    const narrated = await client.json<Narrated>(
      client.post(api(`/adventures/${adventureId}/narrate`), {
        text: '[susurro] La puerta cede. [pausa] ¿Qué hacen?',
      }),
    );
    first = narrated.events[0]?.id ?? '';
    const [a, b] = await Promise.all([
      client.get(audioPath(adventureId, first)),
      client.get(audioPath(adventureId, first)),
    ]);
    for (const response of [a, b]) {
      expect(response.statusCode, response.body).toBe(200);
      expect(response.headers['content-type']).toBe('audio/mpeg');
      expect([...response.rawPayload]).toEqual([73, 68, 51]);
    }
    expect(voice.calls).toEqual(['[whispers] La puerta cede. [pause] ¿Qué hacen?']);
    const again = await client.get(audioPath(adventureId, first));
    expect(again.statusCode).toBe(200);
    expect(voice.calls).toHaveLength(1);
    expect(await client.json(client.get(api('/voice')))).toEqual({
      provider: 'elevenlabs',
      model: 'eleven_v4_turbo',
      creditsUsed: 46,
      creditsLimit: 120,
      available: true,
    });
  });

  it('sin créditos para una narración, responde 409 y no llama al proveedor', async () => {
    const long =
      'Las antorchas se apagan una a una mientras el eco repite sus nombres en la cripta.';
    const narrated = await client.json<Narrated>(
      client.post(api(`/adventures/${adventureId}/narrate`), { text: long }),
    );
    const response = await client.get(audioPath(adventureId, narrated.events[0]?.id ?? ''));
    expect(response.statusCode).toBe(409);
    expect(response.json<{ error: { message: string } }>().error.message).toMatch(
      /Se acabaron los créditos/,
    );
    expect(voice.calls).toHaveLength(1);
    expect(await used()).toBe(46);
  });

  it('si el proveedor falla, devuelve los créditos', async () => {
    voice.state.fail = true;
    const narrated = await client.json<Narrated>(
      client.post(api(`/adventures/${adventureId}/narrate`), { text: 'Silencio.' }),
    );
    const response = await client.get(audioPath(adventureId, narrated.events[0]?.id ?? ''));
    expect(response.statusCode).toBe(409);
    expect(response.json<{ error: { message: string } }>().error.message).toMatch(
      /La voz del servidor falló: ElevenLabs respondió 401/,
    );
    expect(await used()).toBe(46);
    voice.state.fail = false;
  });

  it('el audio de una campaña ajena no existe', async () => {
    const intruder = new Client(t.app);
    await intruder.devLogin('Intrusa');
    expect((await intruder.get(audioPath(adventureId, first))).statusCode).toBe(404);
    const other = await setUp(t, 'Otra');
    expect((await other.client.get(audioPath(other.adventureId, first))).statusCode).toBe(404);
    expect((await new Client(t.app).get(audioPath(adventureId, first))).statusCode).toBe(401);
  });

  it('Claude narra con gm_narrate', async () => {
    const { accessToken } = await connectMcp(t.app, client);
    const response = await mcp(t.app, accessToken, 'tools/call', {
      name: 'gm_narrate',
      arguments: { adventureId, text: '[dramático] Alguien pronuncia sus nombres.' },
    });
    const text = toolText(response);
    expect(text).toContain('Narration published to the Table.');
    expect(text).toContain('The server voices it with eleven_v4_turbo');
    expect(text).toContain('Narración del GM: «Alguien pronuncia sus nombres.»');
  });
});
