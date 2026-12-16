/**
 * Corregir al GM (D24): volver a un punto anterior deshace todo lo que vino después, sin borrar nada
 * del registro; y las correcciones quedan pendientes hasta que alguien las atiende.
 */
import {
  type AdventureLog,
  type AdventureState,
  type JournalEntry,
  ledgerBodyOf,
  type OracleEvent,
  verifyChain,
} from '@gme/contracts';
import { adventureCheckpoints } from '@gme/db';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { z } from 'zod';
import { api, Client, createTestApp, type TestApp } from './helpers.ts';
import { connectMcp, mcp, toolText } from './mcp-helpers.ts';
import { hobbitBuild } from './tor-fixtures.ts';

type State = z.infer<typeof AdventureState>;
type Play = { events: OracleEvent[]; state: State };

let t: TestApp;

/** Una partida en marcha y lo que se hace con ella. */
async function newGame(client: Client, ruleset: 'generic' | 'tor-strider' = 'generic') {
  const created = await client.post(api('/campaigns'), {
    kind: 'campaign',
    title: 'La colina',
    rpgSystem: ruleset === 'generic' ? 'Fate' : 'The One Ring 2e',
    ruleset,
    genres: ['fantasy'],
    preset: 'classic',
    firstAdventure: { threads: ['Encontrar el Ojo'], characters: ['La posadera'] },
  });
  expect(created.statusCode).toBe(201);
  const { campaign, adventureId } = created.json<{
    campaign: { id: string };
    adventureId: string;
  }>();
  const game = {
    campaignId: campaign.id,
    adventureId,
    raw: (path: string, payload: unknown = {}) =>
      client.post(api(`/adventures/${adventureId}${path}`), payload),
    async play(path: string, payload: unknown = {}): Promise<Play> {
      const response = await game.raw(path, payload);
      if (response.statusCode !== 200)
        throw new Error(`${path} → ${String(response.statusCode)} ${response.body}`);
      return response.json<Play>();
    },
    state: async () => (await client.get(api(`/adventures/${adventureId}`))).json<State>(),
    events: async () =>
      (await client.get(api(`/adventures/${adventureId}/events?limit=200`))).json<{
        events: OracleEvent[];
      }>().events,
    journal: async () =>
      (await client.get(api(`/adventures/${adventureId}/journal`))).json<{
        entries: z.infer<typeof JournalEntry>[];
      }>().entries,
  };
  return game;
}
type Game = Awaited<ReturnType<typeof newGame>>;

/** Lo que tiene que volver a ser igual (la versión y las fechas cambian). */
const story = ({ adventure, ...s }: State) => ({
  chaos: adventure.chaosFactor,
  scenes: s.scenes,
  currentScene: s.currentScene,
  phase: s.phase,
  lists: s.allLists,
  tracks: s.tracks,
  keyedScenes: s.keyedScenes,
  perilPoints: s.perilPoints,
  canChooseFocus: s.canChooseFocus,
});

const firstId = (play: Play) => play.events[0]?.id ?? '';

beforeAll(async () => {
  t = await createTestApp();
});
afterAll(() => t.close());

describe('volver atrás', () => {
  let client: Client;
  let game: Game;
  beforeAll(async () => {
    client = new Client(t.app);
    await client.devLogin('Ana');
    game = await newGame(client);
    await game.play('/scenes/first', { strategy: 'idea', idea: 'En la posada' });
  });

  it('deja escenas, listas, Caos, marcadores y diario como estaban, y lo deshecho sigue en el registro', async () => {
    await game.play('/fate-questions', { question: '¿Llueve?', odds: 'likely' });
    const before = await game.state();

    const added = await game.play('/lists', {
      op: 'create',
      list: 'characters',
      name: 'El emboscado',
    });
    const threadId = before.lists.threads.slots[0]?.elementId;
    await game.play('/tracks', { op: 'create', threadId, length: 10 });
    await game.play('/list-sets', { op: 'create', kinds: ['threads'], label: 'Bosque' });
    await game.play('/scenes/current/end', {
      summary: 'Los emboscan en el camino',
      pcInControl: false,
      listUpdates: [],
    });
    await game.play('/scenes', { expectedScene: 'Huyen al bosque' });
    await game.raw('/journal', { body: 'Una nota mía' });
    const after = await game.state();
    expect(after.scenes).toHaveLength(2);
    expect(after.adventure.chaosFactor).not.toBe(before.adventure.chaosFactor);

    const target = { to: 'event', eventId: firstId(added) };
    const preview = await game.raw('/backtrack/preview', target);
    expect(preview.json()).toMatchObject({
      fromSeq: added.events[0]?.seq,
      scene: { number: 1, open: true },
      chaos: { before: after.adventure.chaosFactor, after: before.adventure.chaosFactor },
      restores: true,
    });
    expect(story(await game.state())).toEqual(story(after));

    const back = await game.play('/backtrack', { ...target, reason: 'No los emboscan' });
    expect(back.events).toHaveLength(1);
    expect(back.events[0]).toMatchObject({
      kind: 'backtrack',
      input: { targetEventId: firstId(added), reason: 'No los emboscan' },
    });
    expect(story(back.state)).toEqual(story(before));
    expect(story(await game.state())).toEqual(story(before));

    // El registro conserva todo, con lo deshecho marcado, y sigue siendo verificable.
    const events = await game.events();
    const fromSeq = added.events[0]?.seq ?? 0;
    for (const e of events) {
      const undone = e.seq >= fromSeq && e.kind !== 'backtrack';
      expect(e.retconnedBy).toEqual(
        undone ? { eventId: firstId(back), reason: 'No los emboscan', backtrack: true } : null,
      );
    }
    const log = (await client.get(api(`/adventures/${game.adventureId}/log`))).json<
      z.infer<typeof AdventureLog>
    >();
    const { valid } = await verifyChain(
      log.events.map((e) => ({
        body: ledgerBodyOf(e),
        prevHash: e.prevHash,
        hash: e.hash,
        signature: e.signature,
      })),
      log.publicKey.spki,
    );
    expect(valid).toBe(true);

    // El resumen del cierre deshecho sale del diario; la nota de la persona se queda.
    expect((await game.journal()).map((e) => e.body)).toEqual(['Una nota mía']);

    // Se sigue jugando: la siguiente escena vuelve a ser la 2.
    await game.play('/scenes/current/end', {
      summary: 'Llegan sin problemas',
      pcInControl: true,
      listUpdates: [],
    });
    const next = await game.play('/scenes', { expectedScene: 'En la colina' });
    expect(next.state.currentScene?.number).toBe(2);
    expect(next.state.scenes).toHaveLength(2);
    expect(
      (await client.get(api(`/campaigns/${game.campaignId}/adventures`))).json(),
    ).toMatchObject({ adventures: [{ sceneCount: 2 }] });
  });

  it('deshacer la vuelta atrás lo recupera todo, también el resumen del diario', async () => {
    const before = await game.state();
    const journal = (await game.journal()).map((e) => e.body).sort();
    const back = await game.play('/backtrack', { to: 'sceneStart' }).catch(() => null);
    // La escena 2 acaba de empezar: se retrocede más, hasta antes de cerrar la 1.
    expect(back).toBeNull();
    const end = (await game.events()).findLast((e) => e.kind === 'sceneEnd' && !e.retconnedBy);
    const undo = await game.play('/backtrack', { to: 'event', eventId: end?.id });
    expect(undo.state.currentScene?.number).toBe(1);
    expect((await game.journal()).map((e) => e.body)).toEqual(['Una nota mía']);

    const redo = await game.play('/backtrack', { to: 'event', eventId: firstId(undo) });
    expect(story(redo.state)).toEqual(story(before));
    expect((await game.journal()).map((e) => e.body).sort()).toEqual(journal);
    const events = await game.events();
    expect(events.find((e) => e.id === end?.id)?.retconnedBy).toBeNull();
    expect(events.find((e) => e.id === firstId(undo))?.retconnedBy).toMatchObject({
      backtrack: true,
    });
  });

  it('una jugada se deshace entera y una pregunta suelta no necesita restaurar nada', async () => {
    const quiet = await game.play('/fate-questions', { question: '¿Hay luz?', odds: 'likely' });
    const preview = await game.raw('/backtrack/preview', { to: 'lastPlay' });
    expect(preview.json()).toMatchObject({ fromSeq: quiet.events[0]?.seq, restores: false });
    const back = await game.play('/backtrack', { to: 'lastPlay' });
    expect(back.state.currentScene?.number).toBe(2);

    // «Deshacer la última jugada» otra vez sigue hacia atrás: abrir la escena 2, con su evento.
    const again = await game.play('/backtrack', { to: 'lastPlay' });
    expect(again.state.phase).toBe('betweenScenes');
    expect(again.state.scenes).toHaveLength(1);
  });

  it('el evento elegido puede estar a mitad de una jugada: se deshace desde su principio', async () => {
    const own = await newGame(client);
    const opening = await own.play('/scenes/first', { strategy: 'fourW' });
    expect(opening.events.length).toBeGreaterThan(1);
    const back = await own.play('/backtrack', {
      to: 'event',
      eventId: opening.events.at(-1)?.id,
    });
    expect(back.events[0]).toMatchObject({
      value: { undone: opening.events.length, scene: null, restores: true },
    });
    expect(back.state.phase).toBe('needsFirstScene');
    const restart = await own.play('/scenes/first', { strategy: 'idea', idea: 'Otra cosa' });
    expect(restart.state.currentScene?.number).toBe(1);
  });

  it('vuelve al principio de la escena y conserva la sesión de juego', async () => {
    const own = await newGame(client);
    await own.play('/scenes/first', { strategy: 'idea', idea: 'En la posada' });
    const before = await own.state();
    await own.play('/session', { op: 'start' });
    await own.play('/lists', { op: 'create', list: 'threads', name: 'Otro hilo' });
    const back = await own.play('/backtrack', { to: 'sceneStart' });
    expect(story(back.state)).toEqual(story(before));
    expect(back.state.session).toMatchObject({ number: 1, active: true });
  });

  it('dice que no cuando no se puede', async () => {
    const own = await newGame(client);
    expect((await own.raw('/backtrack', { to: 'lastPlay' })).statusCode).toBe(409);
    expect((await own.raw('/backtrack', { to: 'sceneStart' })).statusCode).toBe(409);
    const first = await own.play('/scenes/first', { strategy: 'idea', idea: 'Aquí' });
    const item = await own.play('/lists', { op: 'create', list: 'threads', name: 'Uno' });

    // De otra aventura, o ya deshecho.
    const foreign = await own.raw('/backtrack', {
      to: 'event',
      eventId: (await game.events())[0]?.id,
    });
    expect(foreign.statusCode).toBe(404);
    await own.play('/backtrack', { to: 'event', eventId: firstId(item) });
    const twice = await own.raw('/backtrack', { to: 'event', eventId: firstId(item) });
    expect(twice.statusCode).toBe(409);

    // Un retcon suelto sobre algo con estado explica la alternativa.
    const retcon = await client.post(api(`/events/${firstId(first)}/retcon`), { reason: 'No' });
    expect(retcon.statusCode).toBe(409);
    expect(retcon.body).toContain('vuelve a un punto anterior');

    // De cuando no se guardaban puntos de retorno: solo lo que no cambiaba nada.
    const question = await own.play('/fate-questions', { question: '¿Sí?', odds: 'likely' });
    await t.handle.db
      .delete(adventureCheckpoints)
      .where(eq(adventureCheckpoints.adventureId, own.adventureId));
    const old = await own.raw('/backtrack', { to: 'event', eventId: firstId(first) });
    expect(old.statusCode).toBe(409);
    expect(old.body).toContain('demasiado atrás');
    await own.play('/backtrack', { to: 'event', eventId: firstId(question) });

    // Terminada, hay que reabrirla.
    await client.patch(api(`/adventures/${own.adventureId}`), { status: 'completed' });
    expect((await own.raw('/backtrack', { to: 'lastPlay' })).statusCode).toBe(409);
  });
});

describe('volver atrás en The One Ring', () => {
  it('restaura la Compañía, sus héroes y el viaje', async () => {
    const client = new Client(t.app);
    await client.devLogin('Berta');
    const game = await newGame(client, 'tor-strider');
    const tor = api(`/campaigns/${game.campaignId}/tor`);
    const company = async () => (await client.get(tor)).json<Record<string, unknown>>();
    const created = await client.post(`${tor}/heroes`, {
      playerName: 'Berta',
      build: hobbitBuild(),
    });
    expect(created.statusCode).toBe(201);
    const heroId = created.json<{ heroes: { id: string }[] }>().heroes[0]?.id;
    await game.play('/scenes/first', { strategy: 'idea', idea: 'En Bree' });

    const before = await company();
    const roll = await game.play('/tor/roll', {
      heroId,
      kind: 'skill',
      skill: 'travel',
      spendHope: true,
    });
    await game.play('/tor/eye', { delta: 3 });
    expect(await company()).not.toEqual(before);

    await game.play('/backtrack', { to: 'event', eventId: firstId(roll) });
    expect(await company()).toEqual(before);

    // Con otra aventura empezada, la Compañía ya siguió: volver atrás aquí la cambiaría.
    await game.play('/tor/eye', { delta: 2 });
    const next = await client.post(api(`/campaigns/${game.campaignId}/adventures`), {
      carryOver: true,
    });
    expect(next.statusCode).toBe(201);
    const late = await game.raw('/backtrack', { to: 'lastPlay' });
    expect(late.statusCode).toBe(409);
    expect(late.body).toContain('otra aventura');
  });
});

describe('correcciones al GM', () => {
  let client: Client;
  let game: Game;
  let access: string;
  const call = async (name: string, args: Record<string, unknown> = {}) => {
    const response = await mcp(t.app, access, 'tools/call', {
      name,
      arguments: { adventureId: game.adventureId, ...args },
    });
    const text = toolText(response);
    const at = text.indexOf('\n\n{');
    return {
      text,
      data: (at < 0 ? {} : JSON.parse(text.slice(at + 2))) as {
        events?: { id: string; kind: string }[];
        state?: Record<string, unknown>;
        corrections?: unknown;
        [key: string]: unknown;
      },
    };
  };

  beforeAll(async () => {
    client = new Client(t.app);
    await client.devLogin('Carla');
    game = await newGame(client);
    await game.play('/scenes/first', { strategy: 'idea', idea: 'En el puente' });
    ({ accessToken: access } = await connectMcp(t.app, client));
  });

  it('lo que la mesa corrige le llega a Claude, y volver a narrarlo lo resuelve', async () => {
    const told = await call('gm_narrate', { text: 'Cruzan el puente de piedra.' });
    const narrationId = told.data.events?.[0]?.id ?? '';
    const corrected = await game.play('/corrections', {
      op: 'add',
      text: 'El puente ya estaba roto',
      targetEventId: narrationId,
    });
    expect(corrected.events[0]?.kind).toBe('gmCorrection');
    expect(corrected.state.corrections).toMatchObject([
      { kind: 'note', text: 'El puente ya estaba roto', targetEventId: narrationId, by: 'Carla' },
    ]);

    const dice = await call('roll_dice', { expression: '1d6' });
    expect(dice.data.state).toMatchObject({
      corrections: [{ text: 'El puente ya estaba roto', eventId: narrationId }],
    });
    expect(dice.text).toContain('The players corrected you');

    const again = await call('gm_narrate', {
      text: 'El puente está roto: hay que buscar otro paso.',
      replaces: narrationId,
    });
    expect(again.data.state).not.toHaveProperty('corrections');
    expect(again.data.events?.map((e) => e.kind)).toEqual(['retcon', 'narration']);
    const events = await game.events();
    expect(events.find((e) => e.id === narrationId)?.retconnedBy).toMatchObject({
      reason: 'Narración corregida',
    });
    expect((await call('gm_narrate', { text: 'Otra vez.', replaces: narrationId })).text).toContain(
      'ya está anulada',
    );
  });

  it('si alguien vuelve atrás en la web, Claude se entera en su próxima jugada', async () => {
    const item = await game.play('/lists', { op: 'create', list: 'threads', name: 'El vado' });
    const back = await game.play('/backtrack', {
      to: 'event',
      eventId: firstId(item),
      reason: 'No hay ningún vado',
    });
    expect(back.state.corrections).toMatchObject([
      { kind: 'backtrack', text: 'No hay ningún vado' },
    ]);
    const state = await call('get_adventure_state');
    expect(state.text).toContain('went back to an earlier point');
    const told = await call('gm_narrate', { text: 'Siguen junto al puente roto.' });
    expect(told.data.state).not.toHaveProperty('corrections');
  });

  it('Claude vuelve atrás: primero lo enseña, después lo hace', async () => {
    const scene = await call('mythic_end_scene', { summary: 'Cruzan a nado', pcInControl: true });
    const eventId = scene.data.events?.[0]?.id;
    const preview = await call('gm_backtrack', { to: 'event', eventId, preview: true });
    expect(preview.text).toContain('This would undo 1 event(s)');
    expect(preview.text).toContain('scene 1, open');
    expect((await game.state()).phase).toBe('betweenScenes');

    const back = await call('gm_backtrack', { to: 'event', eventId, reason: 'No saben nadar' });
    expect(back.text).toContain('No saben nadar');
    const state = await game.state();
    expect(state.phase).toBe('inScene');
    // La hizo Claude: no hace falta avisarle.
    expect(state.corrections).toEqual([]);
  });

  it('se dan por resueltas a mano, y deshacer o anular la tarjeta señalada las quita', async () => {
    const added = await game.play('/corrections', { op: 'add', text: 'Se llama Olga, no Inga' });
    const correctionId = added.state.corrections[0]?.id;
    const done = await call('gm_correction', { op: 'resolve', correctionId });
    expect(done.data.state).not.toHaveProperty('corrections');
    expect((await game.raw('/corrections', { op: 'resolve', correctionId })).statusCode).toBe(404);

    const question = await game.play('/fate-questions', { question: '¿Hay eco?', odds: 'likely' });
    await game.play('/corrections', {
      op: 'add',
      text: 'Eso ya lo sabíamos',
      targetEventId: firstId(question),
    });
    const undone = await client.post(api(`/events/${firstId(question)}/retcon`), {
      reason: 'Sobraba',
    });
    expect(undone.json<Play>().state.corrections).toEqual([]);
    expect(
      (
        await game.raw('/corrections', {
          op: 'add',
          text: 'Nada',
          targetEventId: '00000000-0000-4000-8000-000000000001',
        })
      ).statusCode,
    ).toBe(404);
  });
});
