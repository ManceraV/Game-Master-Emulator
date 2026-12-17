/**
 * Avisos en el celular (D34): quién recibe qué, cuándo se juntan y qué los borra. El servicio de
 * avisos es de mentira; los navegadores abren de verdad lo que les llega.
 */
import { liveUrl, type PushStatus } from '@gme/contracts';
import { pushSubscriptions, sessions, users } from '@gme/db';
import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { api, Client, createTestApp, type TestApp } from './helpers.ts';
import { painter, PNG } from './image-fixtures.ts';
import { connectMcp, mcp } from './mcp-helpers.ts';
import { type Browser, browser, pushService, VAPID_PRIVATE_KEY } from './push-fixtures.ts';

const GATHER_MS = 100;
const service = pushService();
let t: TestApp;
let ana: Client;
let beto: Client;
let carla: Client;
let carlaId: string;
let claude: string;
let campaignId: string;
let adventureId: string;
let token: string;
/** Los aparatos de cada quien, nuevos en cada prueba. */
let anas: Browser;
let betos: Browser;

const status = (client: Client) => client.json<PushStatus>(client.get(api('/push')));
/** Cada vez desde una red distinta: el tope por minuto es de cada red. */
let networks = 0;
const subscribe = (client: Client, device = browser()) =>
  client.request({
    method: 'POST',
    url: api('/push/device'),
    payload: device.subscription,
    remoteAddress: `10.0.${Math.floor(++networks / 250)}.${(networks % 250) + 1}`,
  });
const notices = (client: Client, body: object) => client.patch(api('/push/notices'), body);
const ask = (client: Client, question = '¿Llueve?', headers: Record<string, string> = {}) =>
  client.post(
    api(`/adventures/${adventureId}/fate-questions`),
    { question, odds: 'likely' },
    headers,
  );
const tool = (name: string, args: object) =>
  mcp(t.app, claude, 'tools/call', { name, arguments: { adventureId, ...args } });
const narrate = (text: string) => tool('gm_narrate', { text });

/** Deja pasar el tiempo en que se juntan las jugadas y lo que tarde en salir. */
const settle = () => new Promise((resolve) => setTimeout(resolve, GATHER_MS * 2));
const arrives = (device: Browser, n = 1) =>
  vi.waitFor(() => {
    const inbox = service.inbox(device);
    if (inbox.length < n) throw new Error('Todavía no llega');
    return inbox;
  });

beforeAll(async () => {
  t = await createTestApp(
    { VAPID_PRIVATE_KEY },
    {
      push: { fetch: service.fetch, gatherMs: GATHER_MS },
      imageProviders: [painter('gemini')],
      fetchImage: () => Promise.resolve(PNG),
    },
  );
  [ana, beto, carla] = [new Client(t.app), new Client(t.app), new Client(t.app)];
  await ana.devLogin('Ana');
  await beto.devLogin('Beto');
  carlaId = (await carla.devLogin('Carla')).id;
  const created = await ana.json<{ campaign: { id: string }; adventureId: string }>(
    ana.post(api('/campaigns'), {
      kind: 'campaign',
      title: 'La cripta',
      rpgSystem: 'D&D 5e',
      genres: ['horror'],
      characters: [{ name: 'Berit', concept: 'enana guerrera' }],
    }),
  );
  campaignId = created.campaign.id;
  adventureId = created.adventureId;
  ({ token } = await ana.json<{ token: string }>(
    ana.post(api(`/campaigns/${campaignId}/invites`)),
  ));
  await beto.post(api('/invites/accept'), { token });
  claude = (await connectMcp(t.app, ana)).accessToken;
});
afterAll(() => t.close());

beforeEach(async () => {
  anas = browser();
  betos = browser('https://web.push.apple.com');
  await subscribe(ana, anas);
  await subscribe(beto, betos);
});
afterEach(async () => {
  await settle();
  service.clear();
  await t.handle.db.delete(pushSubscriptions);
  await t.handle.db.update(users).set({ mutedNotices: [], locale: 'es' });
});

describe('Quién recibe qué', () => {
  it('lo que narra Claude llega a todos, también a quien le presta su cuenta', async () => {
    // Carla no está en la campaña: aunque tenga los avisos activados, no se entera.
    const carlas = browser();
    await subscribe(carla, carlas);
    expect((await narrate('[grave] La puerta\n\ncruje. [pausa] «¿Quién vive?»')).statusCode).toBe(
      200,
    );
    for (const device of [anas, betos]) {
      const [notice] = await arrives(device);
      expect(notice).toEqual({
        title: 'La cripta',
        body: expect.stringMatching(/^El GM: La puerta cruje\. .*«¿Quién vive\?»$/) as string,
        tag: `adventure:${adventureId}`,
        url: `/adventures/${adventureId}`,
        lang: 'es',
      });
      expect(service.to(device)[0]?.request.headers['urgency']).toBe('high');
    }
    await settle();
    expect(service.inbox(carlas)).toEqual([]);
    expect(service.requests).toHaveLength(2);
  });

  it('lo que narra una persona en la web llega a los demás', async () => {
    await beto.post(api(`/adventures/${adventureId}/narrate`), { text: 'Se apaga la antorcha.' });
    expect((await arrives(anas))[0]?.body).toBe('El GM: Se apaga la antorcha.');
    await settle();
    expect(service.inbox(betos)).toEqual([]);
  });

  it('una jugada en la web llega a los demás, con lo que preguntó; a quien jugó, no', async () => {
    await ask(beto, '¿Hay alguien en la cripta?');
    expect((await arrives(anas))[0]?.body).toBe('Beto preguntó: «¿Hay alguien en la cripta?»');
    await settle();
    expect(service.inbox(betos)).toEqual([]);
  });

  it('lo que tira Claude no avisa: ya lo contará al narrar', async () => {
    await tool('mythic_ask_fate_question', { question: '¿Cae el puente?', odds: 'likely' });
    await settle();
    expect(service.requests).toEqual([]);
  });

  it('una ilustración lista llega a todos, también a quien la pidió', async () => {
    await beto.post(api(`/adventures/${adventureId}/illustrations`), {
      description: 'La cripta inundada.',
      caption: 'La cripta inundada',
    });
    for (const device of [anas, betos]) {
      expect((await arrives(device))[0]?.body).toBe('Ilustración lista: La cripta inundada');
    }
  });

  it('la que trae Claude de otro servicio también avisa; la que sube alguien y los retratos, no', async () => {
    await beto.post(api(`/adventures/${adventureId}/illustrations/upload`), {
      image: Buffer.from(PNG).toString('base64'),
      caption: 'Mi dibujo',
    });
    const { characters } = await ana.json<{ characters: { id: string }[] }>(
      ana.get(api(`/campaigns/${campaignId}`)),
    );
    await ana.post(api(`/adventures/${adventureId}/portraits`), {
      characterId: characters[0]?.id,
      description: 'Trenzas rojas.',
    });
    await settle();
    expect(service.requests).toEqual([]);

    const brought = await tool('gm_illustrate', {
      imageUrl: 'https://example.com/puente.png',
      description: 'Un puente de piedra roto.',
      caption: 'El puente roto',
    });
    expect(brought.body).not.toContain('"isError":true');
    expect((await arrives(betos))[0]?.body).toBe('Ilustración lista: El puente roto');
  });

  it('cada persona lo lee en su idioma', async () => {
    await beto.patch(api('/me'), { locale: 'en' });
    await ask(ana, '¿Se oye algo?');
    expect((await arrives(betos))[0]).toMatchObject({
      body: 'Ana asked: “¿Se oye algo?”',
      lang: 'en',
    });
    await narrate('Silencio.');
    expect((await arrives(betos, 2))[1]?.body).toBe('The GM: Silencio.');
    expect((await arrives(anas))[0]?.body).toBe('El GM: Silencio.');
  });

  it.each(['sale', 'sacan'])('a quien %s de la campaña ya no le llegan', async (how) => {
    const carlas = browser();
    await subscribe(carla, carlas);
    await carla.post(api('/invites/accept'), { token });
    await narrate('Uno.');
    await arrives(carlas);
    const left =
      how === 'sale'
        ? await carla.post(api(`/campaigns/${campaignId}/leave`))
        : await ana.delete(api(`/campaigns/${campaignId}/members/${carlaId}`));
    expect(left.statusCode).toBe(200);
    await narrate('Dos.');
    await arrives(betos, 2);
    await settle();
    expect(service.inbox(carlas)).toHaveLength(1);
  });
});

describe('Los tres interruptores', () => {
  const doIt = {
    narration: () => narrate('Amanece.'),
    play: () => ask(ana),
    illustration: () =>
      ana.post(api(`/adventures/${adventureId}/illustrations`), { description: 'El alba.' }),
  };

  it.each(['narration', 'play', 'illustration'] as const)(
    'apagar «%s» solo calla ese, y en todos sus aparatos',
    async (muted) => {
      const changed = await beto.json<PushStatus>(notices(beto, { [muted]: false }));
      expect(changed.notices).toEqual({
        narration: muted !== 'narration',
        play: muted !== 'play',
        illustration: muted !== 'illustration',
      });
      for (const kind of ['narration', 'play', 'illustration'] as const) {
        await doIt[kind]();
        await settle();
        expect(service.inbox(betos), kind).toHaveLength(kind === muted ? 0 : 1);
        service.clear();
      }
    },
  );

  it('cambiar uno no toca los otros', async () => {
    await notices(beto, { narration: false });
    await notices(beto, { play: false });
    await notices(beto, { narration: true });
    expect((await status(beto)).notices).toEqual({
      narration: true,
      play: false,
      illustration: true,
    });
    // Son de cada quien.
    expect((await status(ana)).notices.play).toBe(true);
  });
});

// Va contra el reloj: en una máquina muy cargada, las jugadas podrían no caber en la espera.
describe('Juntar', { retry: 2 }, () => {
  it('varias jugadas seguidas son un aviso, con la última', async () => {
    await ask(beto, '¿Primera?');
    await ask(beto, '¿Segunda?');
    await ask(beto, '¿Tercera?');
    await settle();
    expect(service.inbox(anas).map((n) => n.body)).toEqual(['Beto preguntó: «¿Tercera?»']);
  });

  it('el nuevo reemplaza al anterior de la misma aventura, aquí y en el servicio', async () => {
    await narrate('Uno.');
    await arrives(betos);
    await ask(ana);
    const [first, second] = await arrives(betos, 2);
    expect(first?.tag).toBe(second?.tag);
    const topics = service.to(betos).map((r) => r.request.headers['topic']);
    expect(topics[0]).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(topics[1]).toBe(topics[0]);
  });

  it('si Claude narra antes de que salga la jugada, solo queda lo narrado', async () => {
    await notices(ana, { narration: false });
    await ask(beto, '¿Se abre?');
    await narrate('La puerta se abre.');
    await settle();
    // Ana calló las narraciones: a ella sí le interesa la jugada.
    expect(service.inbox(anas).map((n) => n.body)).toEqual(['Beto preguntó: «¿Se abre?»']);

    service.clear();
    await ask(ana, '¿Se cierra?');
    await narrate('Se cierra de golpe.');
    await settle();
    expect(service.inbox(betos).map((n) => n.body)).toEqual(['El GM: Se cierra de golpe.']);
  });
});

describe('Lo que no debe pasar', () => {
  it('repetir la misma petición no avisa dos veces', async () => {
    const again = { 'idempotency-key': '6b0d9f52-6a37-4d0e-9d55-6d6a0f5b7a11' };
    await ask(beto, '¿Otra vez?', again);
    await settle();
    expect((await ask(beto, '¿Otra vez?', again)).statusCode).toBe(200);
    await settle();
    expect(service.inbox(anas)).toHaveLength(1);
  });

  it('una jugada rechazada no avisa', async () => {
    const response = await ana.post(api(`/adventures/${adventureId}/fate-questions`), {});
    expect(response.statusCode).toBe(400);
    await settle();
    expect(service.requests).toEqual([]);
  });

  it('si el servicio de avisos se cae o no contesta, la jugada sigue igual', async () => {
    service.answer(() => Promise.reject(new Error('sin red')));
    expect((await narrate('Sin red.')).statusCode).toBe(200);
    await settle();
    expect(service.requests).toHaveLength(2);

    service.answer(() => new Promise(() => undefined));
    const started = Date.now();
    const response = await beto.post(api(`/adventures/${adventureId}/narrate`), { text: 'Lento.' });
    expect(response.statusCode).toBe(200);
    expect(Date.now() - started).toBeLessThan(2000);
    // Un tropiezo del servicio no borra el aparato.
    expect((await status(ana)).thisDevice).toBe(true);
  });

  it.each([404, 410])('si contesta %i, ese aparato se olvida', async (code) => {
    service.answer((url) => ({ status: url === anas.endpoint ? code : 201 }));
    await narrate('Uno.');
    await vi.waitFor(async () => {
      expect((await status(ana)).thisDevice).toBe(false);
    });
    expect((await status(beto)).thisDevice).toBe(true);
    await narrate('Dos.');
    await arrives(betos, 2);
    expect(service.to(anas)).toHaveLength(1);
  });
});

describe('Con la campaña a la vista', () => {
  let base: string;
  beforeAll(async () => {
    base = await t.app.listen({ host: '127.0.0.1', port: 0 });
  });

  /** Abre la Mesa como el navegador y lee el nombre del canal en el saludo. */
  async function openTable(client: Client) {
    const controller = new AbortController();
    const response = await fetch(base + liveUrl(campaignId), {
      headers: { cookie: client.cookie ?? '' },
      signal: controller.signal,
    });
    const reader = response.body?.getReader();
    const hello = new TextDecoder().decode((await reader?.read())?.value as Uint8Array);
    return {
      channel: /^id: (.+)$/m.exec(hello)?.[1] ?? '',
      close: async () => {
        controller.abort();
        await reader?.closed.catch(() => undefined);
        await settle();
      },
    };
  }
  const setView = (client: Client, channel: string, visible: boolean) =>
    client.post(api(`/campaigns/${campaignId}/live/view`), { channel, visible });

  it('no avisa a quien la está mirando; si la deja detrás o la cierra, sí', async () => {
    const table = await openTable(beto);
    await narrate('La ve en la pantalla.');
    await arrives(anas);
    await settle();
    expect(service.inbox(betos)).toEqual([]);

    expect((await setView(beto, table.channel, false)).json()).toEqual({ ok: true });
    await narrate('Con el celular bloqueado.');
    expect((await arrives(betos))[0]?.body).toBe('El GM: Con el celular bloqueado.');

    await setView(beto, table.channel, true);
    await narrate('Volvió.');
    await arrives(anas, 3);
    await settle();
    expect(service.inbox(betos)).toHaveLength(1);

    await table.close();
    await narrate('Se fue.');
    expect(await arrives(betos, 2)).toHaveLength(2);
  });

  it('nadie puede cambiar el canal de otra persona', async () => {
    const table = await openTable(beto);
    await setView(ana, table.channel, false);
    await narrate('Beto sigue mirando.');
    await arrives(anas);
    await settle();
    expect(service.inbox(betos)).toEqual([]);
    await table.close();
  });
});

describe('Los aparatos', () => {
  it('cerrar sesión, aquí o desde otro aparato, lo olvida', async () => {
    const phone = new Client(t.app);
    await phone.devLogin('Beto');
    const phones = browser();
    await subscribe(phone, phones);
    expect(await status(beto)).toMatchObject({ thisDevice: true, devices: 2 });
    await phone.post(api('/auth/logout'));
    expect((await status(beto)).devices).toBe(1);

    const tablet = new Client(t.app);
    await tablet.devLogin('Beto');
    await subscribe(tablet);
    const { sessions: open } = await beto.json<{ sessions: { id: string; current: boolean }[] }>(
      beto.get(api('/auth/sessions')),
    );
    for (const other of open.filter((s) => !s.current)) {
      await beto.delete(api(`/auth/sessions/${other.id}`));
    }
    expect((await status(beto)).devices).toBe(1);
    await narrate('Uno.');
    await arrives(betos);
    await settle();
    expect(service.inbox(phones)).toEqual([]);
  });

  it('borrar la cuenta borra los suyos', async () => {
    const dora = new Client(t.app);
    const { id } = await dora.devLogin('Dora');
    const doras = browser();
    await subscribe(dora, doras);
    await dora.delete(api('/me'), { confirm: 'DELETE' });
    const left = await t.handle.db
      .select()
      .from(pushSubscriptions)
      .where(eq(pushSubscriptions.endpoint, doras.endpoint));
    expect(left).toEqual([]);
    expect(await t.handle.db.select().from(users).where(eq(users.id, id))).toEqual([]);
  });

  it('con la sesión caducada siguen llegando un tiempo; después, no', async () => {
    const [mine] = await t.handle.db
      .select({ id: pushSubscriptions.sessionId })
      .from(pushSubscriptions)
      .where(eq(pushSubscriptions.endpoint, betos.endpoint));
    const expire = (days: number) =>
      t.handle.db
        .update(sessions)
        .set({ expiresAt: new Date(Date.now() - days * 86_400_000) })
        .where(eq(sessions.id, mine?.id ?? ''));
    await expire(2);
    await narrate('Aún llega.');
    await arrives(betos);
    await expire(31);
    await narrate('Ya no.');
    await arrives(anas, 2);
    await settle();
    expect(service.inbox(betos)).toHaveLength(1);
    await expire(-30);
  });

  it('uno por sesión: activar otra vez sustituye al de antes', async () => {
    const renewed = browser();
    await subscribe(beto, renewed);
    expect((await status(beto)).devices).toBe(1);
    await narrate('Uno.');
    await arrives(renewed);
    expect(service.to(betos)).toEqual([]);
  });

  it('si otra persona entra en el mismo navegador, los avisos pasan a ser suyos', async () => {
    await subscribe(carla, betos);
    expect((await status(beto)).thisDevice).toBe(false);
    await narrate('Uno.');
    await arrives(anas);
    await settle();
    expect(service.to(betos)).toEqual([]);
  });

  it('hay un tope por persona: al pasarse sale el más antiguo', async () => {
    const devices = [];
    for (let i = 0; i < 11; i++) {
      const client = new Client(t.app);
      await client.devLogin('Elsa');
      const device = browser();
      await subscribe(client, device);
      devices.push({ client, device });
    }
    expect((await status(devices[10]?.client ?? ana)).devices).toBe(10);
    expect((await status(devices[0]?.client ?? ana)).thisDevice).toBe(false);
    expect((await status(devices[1]?.client ?? ana)).thisDevice).toBe(true);
    // El tope es de cada quien.
    expect((await status(beto)).thisDevice).toBe(true);
  });

  it('solo acepta direcciones de los servicios de avisos conocidos y claves de verdad', async () => {
    const good = browser();
    for (const endpoint of [
      'https://example.com/push',
      'http://fcm.googleapis.com/fcm/send/x',
      'https://127.0.0.1/x',
      'javascript:alert(1)',
    ]) {
      const response = await ana.post(api('/push/device'), { ...good.subscription, endpoint });
      expect(response.statusCode, endpoint).toBe(400);
    }
    const bad = {
      endpoint: good.endpoint,
      keys: { ...good.subscription.keys, p256dh: 'B'.repeat(87) },
    };
    expect((await ana.post(api('/push/device'), bad)).statusCode).toBe(400);
    // Lo que ya tenía sigue ahí.
    expect((await status(ana)).thisDevice).toBe(true);
  });

  it('la prueba llega solo a este aparato, esté lo que esté apagado', async () => {
    await notices(beto, { narration: false, play: false, illustration: false });
    expect((await beto.post(api('/push/test'))).json()).toEqual({ result: 'sent' });
    expect(service.inbox(betos)).toEqual([
      {
        title: 'Game Master Emulator',
        body: 'Así llegarán los avisos a este dispositivo.',
        tag: 'test',
        url: '/settings',
        lang: 'es',
      },
    ]);
    expect(service.requests).toHaveLength(1);

    service.answer(() => ({ status: 503 }));
    expect((await beto.post(api('/push/test'))).json()).toEqual({ result: 'failed' });
    service.answer(() => ({ status: 410 }));
    expect((await beto.post(api('/push/test'))).json()).toEqual({ result: 'gone' });
    expect((await status(beto)).thisDevice).toBe(false);
    expect((await beto.post(api('/push/test'))).json()).toEqual({ result: 'gone' });
  });

  it('se pueden quitar de este aparato', async () => {
    const left = await beto.json<PushStatus>(beto.delete(api('/push/device')));
    expect(left).toMatchObject({ thisDevice: false, devices: 0 });
  });

  it('sin sesión no se ve ni se guarda nada', async () => {
    const nobody = new Client(t.app);
    expect((await nobody.get(api('/push'))).statusCode).toBe(401);
    expect((await subscribe(nobody)).statusCode).toBe(401);
  });

  it('otro sitio web no puede activar avisos en nombre de nadie', async () => {
    const response = await ana.post(api('/push/device'), browser().subscription, {
      origin: 'https://evil.example',
    });
    expect(response.statusCode).toBe(403);
  });
});

describe('Sin la clave del servidor', () => {
  it('la función se apaga y lo dice; la partida sigue igual', async () => {
    const off = await createTestApp({ VAPID_PRIVATE_KEY: 'no es una clave' });
    try {
      const client = new Client(off.app);
      await client.devLogin('Ana');
      expect(await status(client)).toEqual({
        publicKey: null,
        thisDevice: false,
        devices: 0,
        notices: { narration: true, play: true, illustration: true },
      });
      expect((await subscribe(client)).statusCode).toBe(409);
      expect((await client.post(api('/push/test'))).json()).toEqual({ result: 'gone' });
    } finally {
      await off.close();
    }
  });
});
