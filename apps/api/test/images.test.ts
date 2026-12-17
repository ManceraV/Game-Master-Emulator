/**
 * Ilustraciones (D26): pedirlas responde al instante y se pintan en segundo plano; se cuentan al
 * mes, se guardan con el diario y quien no está en la campaña no las ve. Con pintores falsos: aquí
 * no se llama a ningún servicio.
 */
import { illustrations } from '@gme/db';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { imageInfo } from '../src/modules/images/info.ts';
import { ImageError } from '../src/modules/images/provider.ts';
import { captionOf } from '../src/modules/images/service.ts';
import { STALE_MS } from '../src/modules/images/studio.ts';
import { api, Client, createTestApp, type TestApp } from './helpers.ts';
import { painter, PNG } from './image-fixtures.ts';
import { connectMcp, mcp, toolText } from './mcp-helpers.ts';

interface Illustration {
  id: string;
  status: string;
  error: string | null;
  caption: string;
  style: string | null;
  service: string | null;
  sceneId: string | null;
  eventId: string | null;
  width: number | null;
  height: number | null;
  source: string;
}

async function setUp(t: TestApp, name: string, body: object = {}) {
  const client = new Client(t.app);
  await client.devLogin(name);
  const created = await client.json<{ adventureId: string; campaign: { id: string } }>(
    client.post(api('/campaigns'), {
      kind: 'campaign',
      title: 'La cripta',
      rpgSystem: 'D&D 5e',
      genres: ['horror'],
      characters: [{ name: 'Berit', concept: 'enana guerrera' }],
      ...body,
    }),
  );
  return { client, adventureId: created.adventureId, campaignId: created.campaign.id };
}

const list = async (client: Client, adventureId: string) =>
  (
    await client.json<{ illustrations: Illustration[] }>(
      client.get(api(`/adventures/${adventureId}/illustrations`)),
    )
  ).illustrations;

const settled = (client: Client, adventureId: string, id: string) =>
  vi.waitFor(async () => {
    const found = (await list(client, adventureId)).find((i) => i.id === id);
    if (!found || found.status === 'pending') throw new Error('Sigue pintándose');
    return found;
  });

const ask = (client: Client, adventureId: string, body: object) =>
  client.post(api(`/adventures/${adventureId}/illustrations`), body);

describe('con dos servicios', () => {
  let t: TestApp;
  let client: Client;
  let adventureId: string;
  let campaignId: string;
  const openai = painter('openai');
  let geminiFails = new ImageError('refused', 'No lo pinta.', 400);
  const gemini = painter('gemini', () => Promise.reject(geminiFails));
  const usage = () =>
    client.json<{ used: number; limit: number; available: boolean; services: unknown[] }>(
      client.get(api('/images')),
    );

  beforeAll(async () => {
    t = await createTestApp({ IMAGE_MONTHLY_LIMIT: '4' }, { imageProviders: [openai, gemini] });
    ({ client, adventureId, campaignId } = await setUp(t, 'Pintora'));
  });
  afterAll(() => t.close());

  let first = '';

  it('responde al instante, pinta en segundo plano y guarda la imagen', async () => {
    const response = await ask(client, adventureId, {
      description: 'Berit abre la puerta. Detrás hay niebla.',
    });
    expect(response.statusCode, response.body).toBe(201);
    const created = response.json<Illustration>();
    expect(created).toMatchObject({
      status: 'pending',
      caption: 'Berit abre la puerta.',
      // Por el género de la campaña.
      style: 'ink',
      service: 'openai',
      source: 'user',
      sceneId: null,
    });
    first = created.id;
    const done = await settled(client, adventureId, first);
    expect(done).toMatchObject({ status: 'ready', error: null, width: 3, height: 2 });
    expect(openai.prompts[0]).toContain('Berit: enana guerrera');

    const image = await client.get(api(`/illustrations/${first}/image`));
    expect(image.statusCode).toBe(200);
    expect(image.headers['content-type']).toBe('image/png');
    expect(image.headers['cache-control']).toContain('immutable');
    expect([...image.rawPayload]).toEqual([...PNG]);
    expect(await usage()).toMatchObject({
      used: 1,
      limit: 4,
      available: true,
      services: [
        { id: 'openai', model: 'openai-prueba', references: true },
        { id: 'gemini', model: 'gemini-prueba', references: true },
      ],
    });
  });

  it('se cuelga de la tarjeta que ilustra y mantiene el estilo de la aventura', async () => {
    const played = await client.json<{ events: { id: string; sceneId: string }[] }>(
      client.post(api(`/adventures/${adventureId}/scenes/first`), {
        strategy: 'idea',
        idea: 'En la cripta',
      }),
    );
    const event = played.events.at(-1);
    const created = (
      await ask(client, adventureId, {
        description: 'La cripta.',
        caption: 'Bajo tierra',
        style: 'comic',
        eventId: event?.id,
      })
    ).json<Illustration>();
    expect(created).toMatchObject({
      caption: 'Bajo tierra',
      eventId: event?.id,
      sceneId: event?.sceneId,
    });
    await settled(client, adventureId, created.id);
  });

  it('si el servicio no quiere, dice por qué y no gasta del mes', async () => {
    const before = (await usage()).used;
    const created = (
      await ask(client, adventureId, { description: 'Algo.', service: 'gemini' })
    ).json<Illustration>();
    expect(created.style).toBe('comic');
    expect(await settled(client, adventureId, created.id)).toMatchObject({
      status: 'failed',
      error: 'refused',
    });
    expect((await usage()).used).toBe(before);
    expect((await client.get(api(`/illustrations/${created.id}/image`))).statusCode).toBe(404);

    geminiFails = new ImageError('credits', 'Sin saldo.', 429);
    const retried = await client.post(api(`/illustrations/${created.id}/retry`));
    expect(retried.json<Illustration>().status).toBe('pending');
    expect(await settled(client, adventureId, created.id)).toMatchObject({ error: 'credits' });
    await client.delete(api(`/illustrations/${created.id}`));
  });

  it('una lista no se puede reintentar; el pie se corrige; borrarla no devuelve la cuota', async () => {
    expect((await client.post(api(`/illustrations/${first}/retry`))).statusCode).toBe(409);
    const renamed = await client.patch(api(`/illustrations/${first}`), { caption: 'La puerta' });
    expect(renamed.json<Illustration>().caption).toBe('La puerta');
    const before = (await usage()).used;
    expect((await client.delete(api(`/illustrations/${first}`))).statusCode).toBe(200);
    expect((await list(client, adventureId)).map((i) => i.id)).not.toContain(first);
    expect((await usage()).used).toBe(before);
  });

  it('una escena o una tarjeta de otra aventura no valen', async () => {
    const other = '00000000-0000-4000-8000-000000000001';
    for (const anchor of [{ eventId: other }, { sceneId: other }]) {
      const response = await ask(client, adventureId, { description: 'Algo.', ...anchor });
      expect(response.statusCode).toBe(400);
    }
  });

  it('la mesa sube una imagen suya: no gasta del mes y solo valen imágenes', async () => {
    const before = (await usage()).used;
    const send = (bytes: Uint8Array, body: object = {}) =>
      client.post(api(`/adventures/${adventureId}/illustrations/upload`), {
        image: Buffer.from(bytes).toString('base64'),
        caption: 'Nuestro mapa',
        ...body,
      });
    const response = await send(PNG);
    expect(response.statusCode, response.body).toBe(201);
    const uploaded = response.json<Illustration>();
    expect(uploaded).toMatchObject({
      status: 'ready',
      caption: 'Nuestro mapa',
      shape: 'landscape',
      width: 3,
      height: 2,
      style: null,
      service: null,
    });
    expect([...(await client.get(api(`/illustrations/${uploaded.id}/image`))).rawPayload]).toEqual([
      ...PNG,
    ]);
    expect((await usage()).used).toBe(before);

    const svg = await send(new TextEncoder().encode('<svg onload="alert(1)"/>'));
    expect(svg.statusCode).toBe(400);
    expect(svg.body).toContain('no es una imagen');
    const giant = Uint8Array.from(PNG);
    giant[16] = 1;
    expect((await send(giant)).body).toContain('píxeles');
    expect((await send(PNG, { caption: ' ' })).statusCode).toBe(400);
    // Un cuerpo de casi 3 MB cabe aquí, aunque no en el resto de la API.
    const big = new Uint8Array(1_900_000);
    big.set(PNG);
    const bigOne = await send(big);
    expect(bigOne.statusCode).toBe(201);
    expect((await send(new Uint8Array(2_300_000))).statusCode).toBeGreaterThanOrEqual(400);
    await client.delete(api(`/illustrations/${uploaded.id}`));
    await client.delete(api(`/illustrations/${bigOne.json<Illustration>().id}`));
  });

  it('quien no está en la campaña no ve nada', async () => {
    const intruder = new Client(t.app);
    await intruder.devLogin('Intruso');
    const [mine] = await list(client, adventureId);
    for (const path of [
      `/illustrations/${mine?.id ?? ''}/image`,
      `/adventures/${adventureId}/illustrations`,
      `/campaigns/${campaignId}/illustrations`,
    ]) {
      expect((await intruder.get(api(path))).statusCode, path).toBe(404);
    }
    expect((await new Client(t.app).get(api('/images'))).statusCode).toBe(401);
  });

  it('Claude ilustra con gm_illustrate y lo ve en read_journal', async () => {
    const { accessToken } = await connectMcp(t.app, client);
    const call = (name: string, args: object) =>
      mcp(t.app, accessToken, 'tools/call', { name, arguments: args });
    const asked = toolText(
      await call('gm_illustrate', {
        adventureId,
        description: 'A dwarf with a red beard lifts a lantern.',
        caption: 'La última luz',
      }),
    );
    expect(asked).toContain('Being painted with openai');
    const mine = (await list(client, adventureId)).find((i) => i.caption === 'La última luz');
    expect(mine?.source).toBe('mcpClient');
    await settled(client, adventureId, mine?.id ?? '');
    const journal = toolText(await call('read_journal', { adventureId }));
    expect(journal).toContain('La última luz');
    expect(journal).toContain('"status":"ready"');
  });

  it('el álbum junta las de la campaña, y al llegar al tope se acaba', async () => {
    const album = await client.json<{ illustrations: Illustration[] }>(
      client.get(api(`/campaigns/${campaignId}/illustrations`)),
    );
    expect(album.illustrations.map((i) => i.caption)).toEqual(['Bajo tierra', 'La última luz']);
    const last = (
      await ask(client, adventureId, { description: 'La cuarta.' })
    ).json<Illustration>();
    await settled(client, adventureId, last.id);
    expect(await usage()).toMatchObject({ used: 4, available: false });
    const extra = await ask(client, adventureId, { description: 'La quinta.' });
    expect(extra.statusCode).toBe(409);
    expect(extra.body).toContain('este mes');
  });
});

describe('la que Claude hizo con otro conector (D32)', () => {
  let t: TestApp;
  let client: Client;
  let adventureId: string;
  let call: (args: object) => Promise<string>;
  const asked: string[] = [];
  let file: Uint8Array = PNG;

  beforeAll(async () => {
    // Sin ningún servicio en el servidor: no hace falta.
    t = await createTestApp(
      {},
      {
        imageProviders: [],
        fetchImage: (url) => {
          asked.push(url);
          return Promise.resolve(file);
        },
      },
    );
    ({ client, adventureId } = await setUp(t, 'Con plan'));
    const { accessToken } = await connectMcp(t.app, client);
    call = async (args) =>
      toolText(
        await mcp(t.app, accessToken, 'tools/call', {
          name: 'gm_illustrate',
          arguments: {
            adventureId,
            description: 'A torch on the stairs.',
            caption: 'Bajamos',
            ...args,
          },
        }),
      );
  });
  afterAll(() => t.close());

  it('se copia al momento, con lo que se pidió, y no gasta del mes', async () => {
    const saved = await call({ imageUrl: 'https://cdn.example/a.png?firma=1' });
    expect(saved).toContain('already at the Table');
    expect(saved).toContain('"madeElsewhere":true');
    expect(asked).toEqual(['https://cdn.example/a.png?firma=1']);
    const [mine] = await list(client, adventureId);
    expect(mine).toMatchObject({
      status: 'ready',
      caption: 'Bajamos',
      description: 'A torch on the stairs.',
      source: 'mcpClient',
      service: null,
      style: null,
    });
    const image = await client.get(api(`/illustrations/${mine?.id ?? ''}/image`));
    expect(image.headers['content-type']).toBe('image/png');
    expect((await client.get(api('/images'))).json()).toMatchObject({ used: 0 });
  });

  it('si el servidor no puede pintar, le dice a Claude cómo traerla de otro conector', async () => {
    const refused = await call({});
    expect(refused).toContain('it has no image service');
    expect(refused).toContain('imageUrl');
  });

  it('si no es una imagen, o no es un enlace https, lo dice y no guarda nada', async () => {
    file = new TextEncoder().encode('<html>Inicia sesión</html>');
    expect(await call({ imageUrl: 'https://cdn.example/pagina' })).toContain('no es una imagen');
    const before = asked.length;
    expect(await call({ imageUrl: 'http://cdn.example/a.png' })).toContain('imageUrl');
    expect(asked).toHaveLength(before);
    expect(await list(client, adventureId)).toHaveLength(1);
  });

  it('en la partida de otros, ni siquiera se baja', async () => {
    const other = await setUp(t, 'Ajena');
    const before = asked.length;
    const refused = await call({
      adventureId: other.adventureId,
      imageUrl: 'https://cdn.example/a.png',
    });
    expect(refused).toContain('no existe');
    expect(asked).toHaveLength(before);
  });
});

describe('a medias', () => {
  let t: TestApp;
  let client: Client;
  let adventureId: string;
  const never = painter('openai', () => new Promise(() => undefined));

  beforeAll(async () => {
    t = await createTestApp({}, { imageProviders: [never] });
    ({ client, adventureId } = await setUp(t, 'Paciente'));
  });
  afterAll(() => t.close());

  it('no más de tres a la vez; una que quedó colgada se puede reintentar', async () => {
    const ids: string[] = [];
    for (const description of ['Una.', 'Dos.', 'Tres.']) {
      ids.push((await ask(client, adventureId, { description })).json<Illustration>().id);
    }
    const fourth = await ask(client, adventureId, { description: 'Cuatro.' });
    expect(fourth.statusCode).toBe(409);

    const [hung = ''] = ids;
    await t.handle.db
      .update(illustrations)
      .set({ startedAt: new Date(Date.now() - STALE_MS - 1000) })
      .where(eq(illustrations.id, hung));
    const found = (await list(client, adventureId)).find((i) => i.id === hung);
    expect(found).toMatchObject({ status: 'failed', error: 'interrupted' });
    const retried = await client.post(api(`/illustrations/${hung}/retry`));
    expect(retried.json<Illustration>()).toMatchObject({ status: 'pending', error: null });
  });
});

describe('sin ninguna clave', () => {
  it('lo dice, y pedir una responde 409', async () => {
    const t = await createTestApp();
    const { client, adventureId } = await setUp(t, 'Sin pintor');
    expect(await client.json(client.get(api('/images')))).toEqual({
      services: [],
      used: 0,
      limit: 0,
      available: false,
    });
    const response = await ask(client, adventureId, { description: 'Algo.' });
    expect(response.statusCode).toBe(409);
    expect(response.body).toContain('No hay ningún servicio');
    await t.close();
  });
});

describe('detalles', () => {
  it('el pie por defecto es la primera frase, sin cortar palabras', () => {
    expect(captionOf('  Cae la noche…\nAlguien llama. ')).toBe('Cae la noche…');
    expect(captionOf('Sin punto final')).toBe('Sin punto final');
    const long = captionOf('palabra '.repeat(60));
    expect(long.length).toBeLessThanOrEqual(200);
    expect(long.endsWith('palabra…')).toBe(true);
  });

  it('reconoce PNG, JPEG y WebP por sus bytes, con sus medidas; nada más', () => {
    expect(imageInfo(PNG)).toEqual({ mime: 'image/png', width: 3, height: 2 });
    const hex = (s: string) => Uint8Array.from(Buffer.from(s.replace(/\s/g, ''), 'hex'));
    // APP0 (16 bytes) y después SOF0: alto 512, ancho 768.
    expect(
      imageInfo(
        hex(`ffd8 ffe0 0010 4a46494600010100000100010000 ffc0 0011 08 0200 0300 03 012200 021101`),
      ),
    ).toEqual({ mime: 'image/jpeg', width: 768, height: 512 });
    const webp = (chunk: string) => hex(`52494646 00000000 57454250 ${chunk} 0000000000000000`);
    // VP8X: ancho − 1 = 1535, alto − 1 = 1023, en 24 bits.
    expect(imageInfo(webp('56503858 0a000000 00000000 ff0500 ff0300'))).toEqual({
      mime: 'image/webp',
      width: 1536,
      height: 1024,
    });
    // VP8 con pérdida: 1024 × 768.
    expect(imageInfo(webp('56503820 00000000 000000 9d012a 0004 0003'))).toEqual({
      mime: 'image/webp',
      width: 1024,
      height: 768,
    });
    expect(imageInfo(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"/>'))).toBe(
      null,
    );
    expect(imageInfo(new Uint8Array())).toBe(null);
  });
});
