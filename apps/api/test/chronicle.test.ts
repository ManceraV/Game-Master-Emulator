/**
 * Crónica (D33): el libro se arma con lo jugado que sigue en pie, y la mesa o Claude pueden escribir
 * encima la versión pulida de un capítulo sin perder lo jugado.
 */
import type { Chronicle } from '@gme/contracts';
import { illustrations } from '@gme/db';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { z } from 'zod';
import { api, Client, createTestApp, type TestApp } from './helpers.ts';
import { connectMcp, mcp, toolText } from './mcp-helpers.ts';

type Book = z.infer<typeof Chronicle>;
interface Play {
  events: { id: string; kind: string }[];
  state: { scenes: { id: string; number: number }[] };
}

let t: TestApp;
let client: Client;
let userId: string;
let adventureId: string;
let token: string;

const play = async (path: string, body: object = {}): Promise<Play> => {
  const response = await client.post(api(`/adventures/${adventureId}${path}`), body);
  if (response.statusCode >= 300) throw new Error(`${path}: ${response.body}`);
  return response.json<Play>();
};
const narrate = async (text: string, replaces?: string) => {
  const { events } = await play('/narrate', { text, ...(replaces && { replaces }) });
  return events.find((e) => e.kind === 'narration')?.id ?? '';
};
const read = (locale = 'es') =>
  client.json<Book>(client.get(api(`/adventures/${adventureId}/chronicle?locale=${locale}`)));
const chapter = async (number: number) => {
  const found = (await read()).chapters.find((c) => c.number === number);
  if (!found) throw new Error(`No está el capítulo ${String(number)}`);
  return found;
};
const write = (sceneId: string | null, body: object) =>
  client.patch(api(`/adventures/${adventureId}/chronicle/${sceneId ?? ''}`), body);
const told = (c: Book['chapters'][number]) =>
  c.blocks.map((b) =>
    b.type === 'narration'
      ? b.lines.map((l) => l.text).join(' ')
      : `${b.type}: ${'text' in b ? b.text : b.caption}`,
  );
async function call(name: string, args: object = {}) {
  const response = await mcp(t.app, token, 'tools/call', {
    name,
    arguments: { adventureId, ...args },
  });
  const text = toolText(response);
  const json = text.indexOf('\n\n{');
  return {
    text,
    data: json < 0 ? {} : (JSON.parse(text.slice(json + 2)) as Record<string, unknown>),
  };
}

beforeAll(async () => {
  t = await createTestApp();
  client = new Client(t.app);
  userId = (await client.devLogin('Berta')).id;
  const created = await client.json<{ adventureId: string }>(
    client.post(api('/campaigns'), {
      kind: 'campaign',
      title: 'La cripta',
      rpgSystem: 'D&D 5e',
      genres: ['horror'],
      characters: [{ name: 'Berit', concept: 'enana guerrera' }],
    }),
  );
  ({ adventureId } = created);
  token = (await connectMcp(t.app, client)).accessToken;
});
afterAll(() => t.close());

describe('lo jugado, como libro', () => {
  it('una aventura sin empezar es un libro en blanco con su reparto', async () => {
    const book = await read();
    expect(book).toMatchObject({ chapters: [], loose: [], startedAt: null });
    expect(book.heroes).toMatchObject([{ name: 'Berit', concept: 'enana guerrera' }]);
  });

  it('un capítulo por escena, en orden, con quien habla y sin marcas de voz', async () => {
    await narrate('[dramático] Nadie recuerda quién cavó la cripta.');
    await play('/scenes/first', { strategy: 'idea', idea: 'En la posada' });
    const gate = await narrate(
      'La puerta cede. [voz: Berit] [grito] ¡Al suelo! [narrador] Algo pasa volando.',
    );
    await play('/fate-questions', { question: '¿Llueve?', odds: 'fiftyFifty', manualRolls: [50] });
    await play('/fate-questions', {
      question: '¿Hay alguien?',
      odds: 'fiftyFifty',
      manualRolls: [1],
    });
    await client.post(api(`/adventures/${adventureId}/journal`), { body: 'Comprar sal.' });
    const { scenes } = await client.json<Play['state']>(
      client.get(api(`/adventures/${adventureId}`)),
    );
    await client.post(api(`/adventures/${adventureId}/journal`), {
      body: 'Berit odia los murciélagos.',
      sceneId: scenes[0]?.id,
    });
    // Se pintó después, pero retrata la puerta: va con ella.
    await t.handle.db.insert(illustrations).values(
      (['ready', 'pending'] as const).map((status) => ({
        adventureId,
        sceneId: scenes[0]?.id,
        eventId: gate,
        authorId: userId,
        caption: `La puerta (${status})`,
        description: 'La puerta',
        shape: 'landscape',
        source: 'user' as const,
        status,
      })),
    );
    await play('/scenes/current/end', { summary: 'Entran en la cripta', pcInControl: true });

    const book = await read();
    expect(book.chapters.map((c) => c.number)).toEqual([null, 1]);
    expect(book.chapters[0]).toMatchObject({ sceneId: null, polished: null, version: 'played' });
    expect(book.chapters[0]?.blocks).toMatchObject([
      {
        type: 'narration',
        lines: [{ speaker: null, text: 'Nadie recuerda quién cavó la cripta.' }],
      },
    ]);
    const first = await chapter(1);
    expect(first.summary).toBe('Entran en la cripta');
    expect(first.blocks).toMatchObject([
      {
        type: 'narration',
        lines: [
          { speaker: null, text: 'La puerta cede.' },
          { speaker: 'Berit', text: '¡Al suelo!' },
          { speaker: null, text: 'Algo pasa volando.' },
        ],
      },
      { type: 'illustration', caption: 'La puerta (ready)' },
      { type: 'moment', sign: 'triumph', text: '¿Hay alguien? Sí, y además…' },
      { type: 'note', text: 'Berit odia los murciélagos.', authorName: 'Berta' },
    ]);
    expect(book.loose).toMatchObject([{ type: 'note', text: 'Comprar sal.' }]);
  });

  it('los momentos clave van en el idioma que se pide', async () => {
    const book = await read('en');
    expect(JSON.stringify(book)).toContain('¿Hay alguien? Yes, and…');
  });

  it('el resumen corregido en el diario es el del libro, y no sale dos veces', async () => {
    const { entries } = await client.json<{ entries: { id: string; body: string }[] }>(
      client.get(api(`/adventures/${adventureId}/journal`)),
    );
    const summary = entries.find((e) => e.body === 'Entran en la cripta');
    await client.patch(api(`/journal/${summary?.id ?? ''}`), { body: 'Bajan a la cripta' });
    const first = await chapter(1);
    expect(first.summary).toBe('Bajan a la cripta');
    expect(told(first)).not.toContain('note: Bajan a la cripta');
  });

  it('lo que se narra entre escenas sigue en el capítulo anterior', async () => {
    await narrate('La noche pasa sin más ruidos.');
    expect(told(await chapter(1)).at(-1)).toBe('La noche pasa sin más ruidos.');
  });
});

describe('la versión pulida', () => {
  let sceneId: string | null;
  beforeAll(async () => {
    ({ sceneId } = await chapter(1));
  });

  it('se escribe a mano, se elige cuál se lee y se borra sin tocar lo jugado', async () => {
    expect((await write(sceneId, { version: 'polished' })).statusCode).toBe(400);
    expect((await write(sceneId, { title: 'Solo título' })).statusCode).toBe(400);
    expect((await write(sceneId, {})).statusCode).toBe(400);
    expect((await write(sceneId, { title: 'La puerta', body: 'Cedió.' })).statusCode).toBe(200);
    const played = told(await chapter(1));
    expect(await chapter(1)).toMatchObject({
      version: 'polished',
      polished: {
        title: 'La puerta',
        body: 'Cedió.',
        source: 'user',
        authorName: 'Berta',
        stale: false,
      },
    });
    await write(sceneId, { version: 'played' });
    expect(await chapter(1)).toMatchObject({ version: 'played', polished: { body: 'Cedió.' } });
    // Corregir el texto sin cambiar de versión.
    await write(sceneId, { body: 'La puerta cedió.', version: 'played' });
    expect(await chapter(1)).toMatchObject({
      version: 'played',
      polished: { title: null, body: 'La puerta cedió.' },
    });
    const url = api(`/adventures/${adventureId}/chronicle/${sceneId ?? ''}`);
    expect((await client.delete(url)).statusCode).toBe(200);
    expect((await client.delete(url)).statusCode).toBe(404);
    expect(await chapter(1)).toMatchObject({ version: 'played', polished: null });
    expect(told(await chapter(1))).toEqual(played);
  });

  it('una escena de otra aventura no vale', async () => {
    const other = '00000000-0000-4000-8000-000000000001';
    expect((await write(other, { body: 'Hola.' })).statusCode).toBe(404);
  });

  it('Claude lee lo jugado y escribe el capítulo', async () => {
    const index = await call('read_chronicle');
    expect(index.data).toMatchObject({
      heroes: ['Berit'],
      chapters: [
        { scene: 0, prologue: true, narrations: 1 },
        { scene: 1, summary: 'Bajan a la cripta', narrations: 2 },
      ],
    });
    const source = await call('read_chronicle', { scene: 1 });
    expect(source.data).toMatchObject({
      played: [
        { told: 'La puerta cede.\n[Berit] ¡Al suelo!\nAlgo pasa volando.' },
        { picture: 1, caption: 'La puerta (ready)' },
        { dice: '¿Hay alguien? Sí, y además…' },
        { note: 'Berit odia los murciélagos.', by: 'Berta' },
        { told: 'La noche pasa sin más ruidos.' },
      ],
    });
    expect((await call('read_chronicle', { scene: 7 })).text).toContain('"scenes":[0,1]');
    const text = 'La puerta cedió de golpe.\n\n[ilustración 1]';
    await call('gm_write_chapter', { scene: 1, title: 'Bajo tierra', text });
    expect(await chapter(1)).toMatchObject({
      version: 'polished',
      polished: { title: 'Bajo tierra', body: text, source: 'mcpClient', stale: false },
    });
    expect((await call('gm_write_chapter', { scene: 0, title: 'x', text: 'x' })).text).toMatch(
      /Invalid|validation|prólogo/i,
    );
  });

  it('queda vieja si después se narra algo en la escena o se corrige lo que cuenta', async () => {
    await play('/scenes', { expectedScene: 'El pozo', manualRolls: [10] });
    const wrong = await narrate('El pozo está seco.');
    const { sceneId: second } = await chapter(2);
    await call('gm_write_chapter', { scene: 2, title: 'El pozo', text: 'Estaba seco.' });
    expect((await chapter(2)).polished?.stale).toBe(false);
    expect((await call('read_chronicle', { scene: 2 })).data['previousChapter']).toMatchObject({
      title: 'Bajo tierra',
    });

    const right = await narrate('El pozo tiene agua.', wrong);
    expect((await chapter(2)).polished?.stale).toBe(true);
    expect(told(await chapter(2))).toEqual(['El pozo tiene agua.']);
    expect(JSON.stringify((await call('read_chronicle')).data)).toContain('"outdated":true');

    // Claude no pisa lo que corrigió una persona, salvo que se lo pidan.
    await write(second, { title: 'El pozo', body: 'Tenía agua.' });
    const again = { scene: 2, title: 'El pozo', text: 'Brillaba el agua.' };
    expect((await call('gm_write_chapter', again)).text).toContain('CONFLICT');
    expect((await chapter(2)).polished?.body).toBe('Tenía agua.');
    await call('gm_write_chapter', { ...again, overwrite: true });
    expect((await chapter(2)).polished).toMatchObject({ body: 'Brillaba el agua.', stale: false });

    // Volver atrás deshace la corrección: vale otra vez lo primero, y el texto pulido cuenta otra cosa.
    await play('/backtrack', { to: 'event', eventId: right });
    expect(told(await chapter(2))).toEqual(['El pozo está seco.']);
    expect((await chapter(2)).polished?.stale).toBe(true);
  });

  it('un capítulo de una escena deshecha desaparece del libro', async () => {
    const { events } = await client.json<{ events: { id: string; kind: string }[] }>(
      client.get(api(`/adventures/${adventureId}/events?limit=200`)),
    );
    const test = events.findLast((e) => e.kind === 'sceneTest');
    await play('/backtrack', { to: 'event', eventId: test?.id });
    expect((await read()).chapters.map((c) => c.number)).toEqual([null, 1]);
    expect((await write(sceneId, { version: 'played' })).statusCode).toBe(200);
  });
});
