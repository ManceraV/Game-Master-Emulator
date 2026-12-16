import type { AdventureState, OracleEvent } from '@gme/contracts';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { z } from 'zod';
import { api, Client, createTestApp, type TestApp } from './helpers.ts';

type State = z.infer<typeof AdventureState>;
type Play = { events: OracleEvent[]; state: State };

let t: TestApp;
let client: Client;
let adventureId: string;
let campaignId: string;
let traitor: string;
let escape: string;
let traitorTrack: string;
let escapeTrack: string;

beforeAll(async () => {
  t = await createTestApp();
  client = new Client(t.app);
  await client.devLogin('Jugadora');
  const created = await client.post(api('/campaigns'), {
    kind: 'adventure',
    title: 'La Corte de Ceniza',
    rpgSystem: 'Fate',
    genres: ['fantasy'],
    characters: [{ name: 'Ilse', concept: 'Espía de la reina' }],
    firstAdventure: {
      threads: ['Encontrar al traidor', 'Salir de la ciudad'],
      characters: ['La Reina'],
    },
  });
  expect(created.statusCode).toBe(201);
  const body = created.json<{ campaign: { id: string }; adventureId: string }>();
  campaignId = body.campaign.id;
  adventureId = body.adventureId;
  const state = await client.json<State>(client.get(api(`/adventures/${adventureId}`)));
  const id = (name: string) => state.elements.find((e) => e.name === name)?.id ?? '';
  traitor = id('Encontrar al traidor');
  escape = id('Salir de la ciudad');
});
afterAll(() => t.close());

const playOn = (path: string, payload: unknown = {}) =>
  client.post(api(`/adventures/${adventureId}${path}`), payload);

async function ok(path: string, payload: unknown = {}): Promise<Play> {
  const response = await playOn(path, payload);
  if (response.statusCode !== 200)
    throw new Error(`${path} → ${response.statusCode} ${response.body}`);
  return response.json<Play>();
}

const kinds = (events: OracleEvent[]) => events.map((e) => e.kind);
const trackIn = (state: State, trackId: string) => state.tracks.find((tr) => tr.id === trackId);

describe('Marcadores de progreso', () => {
  it('se crean sobre un hilo de la lista, uno por hilo', async () => {
    const { events, state } = await ok('/tracks', { op: 'create', threadId: traitor, length: 10 });
    expect(kinds(events)).toEqual(['trackUpdate']);
    expect(state.tracks).toHaveLength(1);
    traitorTrack = state.tracks[0]?.id ?? '';
    expect(state.tracks[0]).toMatchObject({
      threadId: traitor,
      length: 10,
      points: 0,
      flashpointInPhase: [false],
      status: 'active',
      pendingFlashpoints: [],
      pendingConclusion: false,
    });
    expect(events[0]?.value).toMatchObject({ op: 'create', trackId: traitorTrack, length: 10 });

    const twice = await playOn('/tracks', { op: 'create', threadId: traitor, length: 15 });
    expect(twice.statusCode).toBe(409);
    const notAThread = await playOn('/tracks', {
      op: 'create',
      threadId: '00000000-0000-4000-8000-000000000001',
      length: 10,
    });
    expect(notAThread.statusCode).toBe(409);
    const badLength = await playOn('/tracks', { op: 'create', threadId: escape, length: 12 });
    expect(badLength.statusCode).toBe(400);

    const second = await ok('/tracks', { op: 'create', threadId: escape, length: 15 });
    escapeTrack = second.state.tracks.find((tr) => tr.threadId === escape)?.id ?? '';
    expect(trackIn(second.state, escapeTrack)?.flashpointInPhase).toEqual([false, false]);
  });

  it('la prueba de descubrimiento necesita una escena y al menos 50/50', async () => {
    const noScene = await playOn('/tracks/discovery', { trackId: traitorTrack, odds: 'likely' });
    expect(noScene.statusCode).toBe(409);
    await ok('/scenes/first', { strategy: 'idea', idea: 'Un baile en palacio' });
    const unlikely = await playOn('/tracks/discovery', { trackId: traitorTrack, odds: 'unlikely' });
    expect(unlikely.statusCode).toBe(400);
  });

  it('un avance a mano suma 2 puntos sin más', async () => {
    const { events, state } = await ok('/tracks/progress', { trackId: traitorTrack });
    expect(kinds(events)).toEqual(['trackProgress']);
    expect(events[0]?.value).toMatchObject({
      before: 0,
      after: 2,
      triggeredFlashpointPhases: [],
      concluded: false,
    });
    expect(trackIn(state, traitorTrack)?.points).toBe(2);
  });

  it('una fase sin Punto crítico: el marcador lo provoca enseguida y suma 2', async () => {
    const { events, state } = await ok('/tracks/progress', { trackId: traitorTrack, points: 3 });
    expect(kinds(events)).toEqual(['trackProgress', 'randomEvent', 'trackProgress']);
    const [crossed, flashpoint, bonus] = events;
    expect(crossed?.value).toMatchObject({ after: 5, triggeredFlashpointPhases: [0] });
    if (flashpoint?.kind !== 'randomEvent') throw new Error('tipo inesperado');
    expect(flashpoint.input).toMatchObject({
      cause: 'flashpoint',
      causeEventId: crossed?.id,
      context: 'Encontrar al traidor',
      focus: 'currentContext',
    });
    expect(flashpoint.value.focus).toBe('currentContext');
    expect(bonus?.input).toMatchObject({ kind: 'triggeredFlashpoint', points: 2 });
    expect(bonus?.value).toMatchObject({ before: 5, after: 7, triggeredFlashpointPhases: [] });
    expect(trackIn(state, traitorTrack)).toMatchObject({
      points: 7,
      flashpointInPhase: [true],
      status: 'active',
    });
  });

  it('un Punto crítico anotado marca la fase: al cruzarla no se provoca otro', async () => {
    const marked = await ok('/tracks/progress', {
      trackId: escapeTrack,
      kind: 'flashpoint',
      points: 2,
    });
    expect(trackIn(marked.state, escapeTrack)?.flashpointInPhase).toEqual([true, false]);
    const { events, state } = await ok('/tracks/progress', { trackId: escapeTrack, points: 3 });
    expect(kinds(events)).toEqual(['trackProgress']);
    expect(trackIn(state, escapeTrack)?.points).toBe(5);
  });

  it('el hilo protegido no se cierra mientras el marcador esté abierto', async () => {
    const response = await playOn('/lists', { op: 'remove', list: 'threads', elementId: traitor });
    expect(response.statusCode).toBe(422);
    expect(response.json()).toMatchObject({ error: { code: 'RULE_VIOLATION' } });
  });

  it('descubrimiento: un Sí tira en la tabla y deja palabras para interpretarlo', async () => {
    const { events, state } = await ok('/tracks/discovery', {
      trackId: escapeTrack,
      odds: 'fiftyFifty',
      manualRolls: [30, 6],
    });
    expect(kinds(events)).toEqual(['discoveryCheck', 'meaning']);
    const [check] = events;
    if (check?.kind !== 'discoveryCheck') throw new Error('tipo inesperado');
    expect(check.rollSource).toBe('manual');
    // 1d10 6 + 5 puntos = 11 → el marcador avanza 1.
    expect(check.value).toMatchObject({
      fate: { answer: 'yes' },
      discoveries: [{ roll: 6, total: 11, kind: 'track', points: 1 }],
      before: 5,
      threadId: escape,
    });
    expect(trackIn(state, escapeTrack)?.points).toBe(6);
  });

  it('descubrimiento: un No excepcional cierra la búsqueda en esta escena', async () => {
    const { events, state } = await ok('/tracks/discovery', {
      trackId: traitorTrack,
      odds: 'fiftyFifty',
      manualRolls: [95],
    });
    expect(kinds(events)).toEqual(['discoveryCheck']);
    expect(events[0]?.value).toMatchObject({ fate: { answer: 'exceptionalNo' }, discoveries: [] });
    expect(trackIn(state, traitorTrack)?.discoveryBlockedThisScene).toBe(true);
    const again = await playOn('/tracks/discovery', { trackId: traitorTrack, odds: 'likely' });
    expect(again.statusCode).toBe(422);
    expect(again.json()).toMatchObject({ error: { code: 'RULE_VIOLATION' } });
  });

  it('el progreso del cierre espera a la escena siguiente', async () => {
    // El marcador se llena con el primero: el avance que sobra no impide cerrar la escena.
    const { events, state } = await ok('/scenes/current/end', {
      pcInControl: true,
      trackProgress: [{ trackId: traitorTrack, points: 3 }, { trackId: traitorTrack }],
    });
    expect(kinds(events)).toEqual(['trackProgress', 'sceneEnd']);
    expect(events[0]?.input).toMatchObject({ atSceneEnd: true });
    expect(events[0]?.value).toMatchObject({ after: 10, concluded: true });
    expect(trackIn(state, traitorTrack)).toMatchObject({
      points: 10,
      status: 'concluded',
      pendingConclusion: true,
    });
    // La Conclusión todavía no ha ocurrido: el hilo sigue protegido.
    const remove = await playOn('/lists', { op: 'remove', list: 'threads', elementId: traitor });
    expect(remove.statusCode).toBe(422);
  });

  it('la Conclusión aplazada abre la escena esperada sin probarla', async () => {
    const withDice = await playOn('/scenes', { expectedScene: 'x', manualRolls: [1] });
    expect(withDice.statusCode).toBe(422);
    const { events, state } = await ok('/scenes', { expectedScene: 'El traidor, al descubierto' });
    expect(kinds(events)).toEqual(['sceneTest', 'randomEvent']);
    const [test, ending] = events;
    if (test?.kind !== 'sceneTest' || ending?.kind !== 'randomEvent')
      throw new Error('tipo inesperado');
    expect(test.value).toMatchObject({
      roll: null,
      type: 'expected',
      startsWithRandomEvent: false,
      conclusionTrackId: traitorTrack,
      sceneNumber: 2,
    });
    expect(test.rolls).toEqual([]);
    expect(ending.input).toMatchObject({
      cause: 'conclusion',
      causeEventId: test.id,
      focus: 'currentContext',
    });
    expect(state.currentScene).toMatchObject({ number: 2, type: 'expected', testRoll: null });
    expect(trackIn(state, traitorTrack)).toMatchObject({
      status: 'concluded',
      pendingConclusion: false,
      discoveryBlockedThisScene: false,
    });
    const done = await playOn('/tracks/progress', { trackId: traitorTrack });
    expect(done.statusCode).toBe(409);
    const late = await playOn('/scenes/current/end', {
      pcInControl: true,
      trackProgress: [{ trackId: traitorTrack }],
    });
    expect(late.statusCode).toBe(409);
    // Tras la Conclusión, el hilo ya puede cerrarse.
    await ok('/lists', { op: 'remove', list: 'threads', elementId: traitor });
  });

  it('un Punto crítico anotado en el cierre ocurre al empezar la escena siguiente', async () => {
    const closed = await ok('/scenes/current/end', {
      pcInControl: true,
      trackProgress: [{ trackId: escapeTrack, points: 3 }, { trackId: escapeTrack }],
    });
    expect(trackIn(closed.state, escapeTrack)).toMatchObject({
      points: 11,
      pendingFlashpoints: [1],
    });
    const { events, state } = await ok('/scenes', {
      expectedScene: 'Las puertas de la ciudad',
      manualRolls: [10],
    });
    expect(kinds(events)).toEqual(['sceneTest', 'randomEvent', 'trackProgress']);
    expect(events[1]?.input).toMatchObject({ cause: 'flashpoint', causeEventId: events[0]?.id });
    expect(trackIn(state, escapeTrack)).toMatchObject({ points: 13, pendingFlashpoints: [] });
  });

  it('quitar un marcador lo saca del estado', async () => {
    // El hilo ya salió de la lista: no admite un marcador nuevo.
    const gone = await playOn('/tracks', { op: 'create', threadId: traitor, length: 10 });
    expect(gone.statusCode).toBe(409);
    const { events, state } = await ok('/tracks', { op: 'remove', trackId: traitorTrack });
    expect(kinds(events)).toEqual(['trackUpdate']);
    expect(events[0]?.value).toMatchObject({ op: 'remove', threadId: traitor, length: 10 });
    expect(state.tracks.map((tr) => tr.id)).toEqual([escapeTrack]);
    const missing = await playOn('/tracks', { op: 'remove', trackId: traitorTrack });
    expect(missing.statusCode).toBe(404);
  });
});

describe('Nueva aventura de la campaña', () => {
  let nextAdventureId: string;

  it('arrastra los marcadores activos de hilos que siguen en la lista', async () => {
    const created = await client.post(api(`/campaigns/${campaignId}/adventures`), {});
    expect(created.statusCode).toBe(201);
    const state = created.json<State>();
    expect(state.tracks).toHaveLength(1);
    expect(state.tracks[0]).toMatchObject({ threadId: escape, points: 13, status: 'active' });
    expect(state.tracks[0]?.id).toBe(escapeTrack);
    nextAdventureId = state.adventure.id;
  });

  it('lo que se anota entre escenas espera a la siguiente y pasa de aventura', async () => {
    const filled = await client.post(api(`/adventures/${nextAdventureId}/tracks/progress`), {
      trackId: escapeTrack,
      points: 3,
    });
    expect(filled.statusCode).toBe(200);
    const { events, state } = filled.json<Play>();
    // Sin escena abierta no hay Conclusión todavía, y la tarjeta lo sabe.
    expect(kinds(events)).toEqual(['trackProgress']);
    expect(events[0]?.input).toMatchObject({ atSceneEnd: true });
    expect(events[0]?.value).toMatchObject({ concluded: true });
    expect(trackIn(state, escapeTrack)).toMatchObject({ pendingConclusion: true });

    const next = await client.post(api(`/campaigns/${campaignId}/adventures`), {});
    expect(next.json<State>().tracks).toMatchObject([
      { id: escapeTrack, status: 'concluded', pendingConclusion: true },
    ]);
  });
});
