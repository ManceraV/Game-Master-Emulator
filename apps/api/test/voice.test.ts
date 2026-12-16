/**
 * Voz del GM (D15): la narración es un evento del registro; con proveedor, el servidor genera su
 * audio una sola vez, lo guarda y lleva la cuenta de los créditos del mes.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { elevenLabsProvider, TtsError, type TtsProvider } from '../src/modules/voice/provider.ts';
import { api, Client, createTestApp, type TestApp } from './helpers.ts';
import { connectMcp, mcp, toolText } from './mcp-helpers.ts';

/**
 * Proveedor falso: cuesta un crédito por carácter y responde un «MP3» de tres bytes. Apunta lo que
 * dice cada voz; la del narrador, sin su id.
 */
function fakeVoice() {
  const calls: string[] = [];
  const state: { fail: boolean; castProblem?: string } = { fail: false };
  const real = elevenLabsProvider({ apiKey: 'x', voiceId: 'voz12345', model: 'eleven_v4_turbo' });
  const provider: TtsProvider = {
    ...real,
    credits: (lines) => lines.reduce((sum, line) => sum + line.text.length, 0),
    synthesize(lines) {
      calls.push(
        lines
          .map((l) => (l.voiceId === 'voz12345' ? l.text : `${l.voiceId}: ${l.text}`))
          .join(' | '),
      );
      if (state.fail) {
        return Promise.reject(new TtsError('ElevenLabs respondió 401: invalid_api_key.', 401));
      }
      return Promise.resolve({
        audio: new Uint8Array([73, 68, 51]),
        mime: 'audio/mpeg',
        ...(state.castProblem && { castProblem: state.castProblem }),
      });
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
  const created = await client.json<{ adventureId: string; campaign: { id: string } }>(
    client.post(api('/campaigns'), {
      kind: 'campaign',
      title: 'La cripta',
      rpgSystem: 'D&D 5e',
      characters: [{ name: 'Berit', concept: 'enana herrera' }],
    }),
  );
  return { client, adventureId: created.adventureId, campaignId: created.campaign.id };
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
      castProblem: null,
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
      castProblem: null,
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

describe('varias voces', () => {
  let t: TestApp;
  let client: Client;
  let adventureId: string;
  let campaignId: string;
  const voice = fakeVoice();

  interface Voices {
    cast: { name: string; voice: string; by: string }[];
    ids: Record<string, string>;
    serverSlots: string[];
  }
  const voices = () => client.json<Voices>(client.get(api(`/campaigns/${campaignId}/voices`)));
  const change = (body: object) => client.patch(api(`/campaigns/${campaignId}/voices`), body);
  const narrate = async (body: object) => {
    const response = await client.post(api(`/adventures/${adventureId}/narrate`), body);
    expect(response.statusCode, response.body).toBe(200);
    const event = response.json<Narrated>().events.at(-1);
    await client.get(audioPath(adventureId, event?.id ?? ''));
    return { event, said: voice.calls.at(-1) };
  };

  beforeAll(async () => {
    t = await createTestApp(
      {
        ELEVENLABS_API_KEY: 'clave-de-prueba',
        ELEVENLABS_VOICE_ID: 'voz12345',
        ELEVENLABS_VOICE_DEEP_MALE: 'vozgrave1',
        ELEVENLABS_VOICE_FEMALE: 'vozfemenina1',
      },
      { voiceProvider: voice.provider },
    );
    ({ client, adventureId, campaignId } = await setUp(t, 'Directora'));
  });
  afterAll(() => t.close());

  it('cada personaje con la suya: la que pide el GM o la que elige el sistema', async () => {
    const { event, said } = await narrate({
      text: 'La puerta cede. [voz: Berit] ¡Atrás! [voz: Osric] [susurro] Tarde. [narrador] Ríe.',
      cast: [{ name: 'Osric', voice: 'deepMale' }],
    });
    expect(said).toBe(
      'La puerta cede. | vozfemenina1: ¡Atrás! | vozgrave1: [whispers] Tarde. | Ríe.',
    );
    expect(event?.value.plain).toBe('La puerta cede. ¡Atrás! Tarde. Ríe.');
    expect(event).not.toHaveProperty('input.cast');
    expect(await voices()).toEqual({
      cast: [
        { name: 'Osric', voice: 'deepMale', by: 'gm' },
        // Por su concepto: «enana herrera».
        { name: 'Berit', voice: 'female', by: 'auto' },
      ],
      ids: {},
      serverSlots: ['narrator', 'deepMale', 'female'],
    });
  });

  it('el reparto se recuerda, y lo que pone la mesa manda', async () => {
    expect((await change({ cast: [{ name: 'osric', voice: 'female' }] })).statusCode).toBe(200);
    const { said } = await narrate({
      text: '[voz: Osric] Otra vez ustedes.',
      cast: [{ name: 'Osric', voice: 'deepMale' }],
    });
    expect(said).toBe('vozfemenina1: Otra vez ustedes.');
    expect((await voices()).cast[0]).toEqual({ name: 'Osric', voice: 'female', by: 'table' });

    expect((await change({ cast: [{ name: 'Osric', voice: null }] })).statusCode).toBe(200);
    expect((await voices()).cast.map((c) => c.name)).toEqual(['Berit']);
  });

  it('la campaña puede poner sus voces, también la del narrador, y volver a las del servidor', async () => {
    const response = await change({ ids: { narrator: 'otronarrador', female: 'otravoz123' } });
    expect(response.json<Voices>().ids).toEqual({ narrator: 'otronarrador', female: 'otravoz123' });
    const { said } = await narrate({ text: 'Llueve. [voz: Berit] Mucho.' });
    expect(said).toBe('otronarrador: Llueve. | otravoz123: Mucho.');
    expect((await change({ ids: { narrator: null, female: null } })).json<Voices>().ids).toEqual(
      {},
    );
    expect((await change({ ids: { female: '../otra' } })).statusCode).toBe(400);
    expect((await change({})).statusCode).toBe(400);
  });

  it('si no salió a varias voces, el panel lo dice', async () => {
    voice.state.castProblem = 'voice_not_found';
    await narrate({ text: 'Truena. [voz: Berit] ¿Oyeron?' });
    const status = () => client.json<{ castProblem: string | null }>(client.get(api('/voice')));
    expect((await status()).castProblem).toBe('voice_not_found');
    delete voice.state.castProblem;
    await narrate({ text: 'Escampa. [voz: Berit] Por fin.' });
    expect((await status()).castProblem).toBeNull();
  });

  it('quien juega cambia el reparto, pero no las voces de ElevenLabs', async () => {
    const invite = await client.json<{ token: string }>(
      client.post(api(`/campaigns/${campaignId}/invites`)),
    );
    const player = new Client(t.app);
    await player.devLogin('Jugador');
    await player.post(api('/invites/accept'), { token: invite.token });
    const path = api(`/campaigns/${campaignId}/voices`);
    const recast = { cast: [{ name: 'Berit', voice: 'oldWoman' }] };
    expect((await player.patch(path, recast)).statusCode).toBe(200);
    expect((await player.patch(path, { ids: { male: 'vozdelotro1' } })).statusCode).toBe(403);
  });

  it('Claude reparte las voces y las ve en el estado', async () => {
    const { accessToken } = await connectMcp(t.app, client);
    const call = async (name: string, args: object) =>
      toolText(await mcp(t.app, accessToken, 'tools/call', { name, arguments: args }));
    const narrated = await call('gm_narrate', {
      adventureId,
      text: '[voz: La bruja] Los esperaba. [voz: Tomás] ¿A nosotros?',
      cast: [{ name: 'Tomás', voice: 'high' }],
    });
    expect(narrated).toContain('The app picked a voice for La bruja = female');
    const state = await call('get_adventure_state', { adventureId });
    expect(state).toContain('"voiceCast":{"Berit":"oldWoman","Tomás":"high","La bruja":"female"}');
  });
});
