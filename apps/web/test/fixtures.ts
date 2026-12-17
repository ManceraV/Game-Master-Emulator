/** Datos de prueba que cumplen el contrato de @gme/contracts. */
import { presetSettings } from '@gme/engine';
import { vi } from 'vitest';
import type { AdventureState, CampaignElement, OracleEvent } from '../src/lib/types.ts';

export const ADVENTURE_ID = '11111111-1111-4111-8111-111111111111';
export const CAMPAIGN_ID = '22222222-2222-4222-8222-222222222222';
export const SCENE_ID = '33333333-3333-4333-8333-333333333333';
export const THREAD_A = '44444444-4444-4444-8444-444444444444';
export const THREAD_B = '55555555-5555-4555-8555-555555555555';
export const NOW = '2026-12-14T10:00:00.000Z';
const HASH = 'a'.repeat(64);

type Slot = AdventureState['lists']['threads']['slots'][number];
const emptySlots = (): Slot[] =>
  Array.from({ length: 25 }, () => ({ elementId: null, crossedOut: false }));

const element = (id: string, name: string): CampaignElement => ({
  id,
  campaignId: CAMPAIGN_ID,
  kind: 'thread',
  name,
  notes: '',
  status: 'active',
  createdAt: NOW,
});

/** Aventura en escena con dos hilos: A con una entrada y B con tres. */
export const LIST_IDS = {
  threads: '77777777-7777-4777-8777-777777777771',
  characters: '77777777-7777-4777-8777-777777777772',
  features: '77777777-7777-4777-8777-777777777773',
} as const;
const MAIN_LIST = { label: null, main: true, inUse: true } as const;

export function makeState(overrides: Partial<AdventureState> = {}): AdventureState {
  const threads = emptySlots();
  threads[0] = { elementId: THREAD_A, crossedOut: false };
  threads[1] = { elementId: THREAD_B, crossedOut: false };
  threads[2] = { elementId: THREAD_B, crossedOut: false };
  threads[3] = { elementId: THREAD_B, crossedOut: false };
  const scene = {
    id: SCENE_ID,
    adventureId: ADVENTURE_ID,
    number: 1,
    type: 'first' as const,
    expectedText: null,
    testRoll: null,
    summary: null,
    pcInControl: null,
    chaosBefore: 5 as const,
    chaosAfter: null,
    startedAt: NOW,
    endedAt: null,
  };
  return {
    adventure: {
      id: ADVENTURE_ID,
      campaignId: CAMPAIGN_ID,
      number: 1,
      title: 'La torre',
      status: 'active',
      chaosFactor: 5,
      sceneCount: 1,
      createdAt: NOW,
      updatedAt: NOW,
      version: 3,
    },
    campaign: {
      id: CAMPAIGN_ID,
      title: 'Campaña',
      kind: 'adventure',
      rpgSystem: 'Fate',
      genres: [],
      playMode: 'solo',
      suggestedMeaningTables: [],
    },
    ruleSettings: presetSettings('classic'),
    phase: 'inScene',
    currentScene: scene,
    scenes: [scene],
    lists: {
      threads: { kind: 'threads', slots: threads },
      characters: { kind: 'characters', slots: emptySlots() },
      features: { kind: 'features', slots: emptySlots() },
    },
    allLists: [
      { kind: 'threads', slots: threads, id: LIST_IDS.threads, ...MAIN_LIST },
      { kind: 'characters', slots: emptySlots(), id: LIST_IDS.characters, ...MAIN_LIST },
      { kind: 'features', slots: emptySlots(), id: LIST_IDS.features, ...MAIN_LIST },
    ],
    elements: [element(THREAD_A, 'Encontrar al traidor'), element(THREAD_B, 'Salir de la ciudad')],
    characters: [],
    canChooseFocus: false,
    tracks: [],
    keyedScenes: [],
    perilPoints: null,
    session: { number: 0, active: false, startedAt: null, endedAt: null },
    corrections: [],
    ...overrides,
  };
}

type FateEvent = Extract<OracleEvent, { kind: 'fateQuestion' }>;

export function fateEvent(overrides: Partial<FateEvent> = {}): FateEvent {
  return {
    id: '66666666-6666-4666-8666-666666666666',
    adventureId: ADVENTURE_ID,
    sceneId: SCENE_ID,
    seq: 7,
    actorType: 'user',
    actorId: 'user-1',
    rollSource: 'server',
    engineVersion: '1.0.0',
    contentVersions: {},
    rolls: [{ sides: 100, result: 23, purpose: 'fate' }],
    trace: [],
    createdAt: NOW,
    prevHash: null,
    hash: HASH,
    signature: 'sig',
    retconnedBy: null,
    kind: 'fateQuestion',
    input: { question: '¿Está abierta la puerta?', odds: 'likely' },
    value: {
      answer: 'yes',
      rawAnswer: 'yes',
      method: 'chart',
      odds: 'likely',
      chaosFactor: 5,
      effectiveChaosFactor: 5,
      chart: { roll: 23, cell: { exceptionalYes: 13, yes: 65, exceptionalNo: 86 } },
      check: null,
      randomEvent: { triggered: false, suppressed: false },
    },
    ...overrides,
  };
}

/** Respuesta JSON para un `fetch` simulado. */
export const json = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

/** Sustituye `fetch` por un mock con respuestas en orden (la última se repite). */
export function mockFetch(...responses: (() => Response)[]) {
  let call = 0;
  const fn = vi.fn<typeof fetch>(() => {
    const next = responses[Math.min(call, responses.length - 1)];
    call += 1;
    return Promise.resolve(next ? next() : json(200, {}));
  });
  vi.stubGlobal('fetch', fn);
  return fn;
}

/**
 * Sustituye `fetch` por un mock que responde según «MÉTODO ruta»: gana la primera clave cuya ruta
 * esté en la URL. Lo que no esté es un 404.
 */
export function mockApi(routes: Record<string, () => unknown>) {
  const fn = vi.fn<typeof fetch>((input, init) => {
    const url = urlOf(input) ?? '';
    const found = Object.entries(routes).find(([key]) => {
      const [method, path = ''] = key.split(' ');
      return method === (init?.method ?? 'GET') && url.includes(path);
    });
    return Promise.resolve(found ? json(200, found[1]()) : json(404, {}));
  });
  vi.stubGlobal('fetch', fn);
  return fn;
}

/** Lo que se mandó a la primera ruta que contenga `path` con ese método. */
export function sentTo(fn: ReturnType<typeof mockFetch>, method: string, path: string) {
  const index = fn.mock.calls.findIndex(
    ([input, init]) => init?.method === method && urlOf(input)?.includes(path),
  );
  return index < 0 ? null : requestOf(fn, index);
}

const urlOf = (input: RequestInfo | URL | undefined): string | undefined =>
  typeof input === 'string' ? input : input instanceof URL ? input.href : input?.url;

/** URL, método, cabeceras y cuerpo de la llamada `index` al `fetch` simulado. */
export function requestOf(fn: ReturnType<typeof mockFetch>, index = 0) {
  const [input, init] = fn.mock.calls[index] ?? [];
  const headers = new Headers(init?.headers);
  const body = typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : init?.body;
  return { url: urlOf(input), method: init?.method, headers, body, init };
}

type BacktrackEvent = Extract<OracleEvent, { kind: 'backtrack' }>;

/** Vuelta atrás a la escena 1, abierta, con el Caos como estaba. */
export function backtrackEvent(at: {
  seq: number;
  fromSeq: number;
  reason?: string;
}): BacktrackEvent {
  return {
    ...fateEvent(),
    id: `back-${at.seq}`,
    seq: at.seq,
    rolls: [],
    kind: 'backtrack',
    input: {
      to: 'event',
      targetEventId: `e${at.fromSeq}`,
      ...(at.reason ? { reason: at.reason } : {}),
    },
    value: {
      fromSeq: at.fromSeq,
      undone: at.seq - at.fromSeq,
      scene: { number: 1, open: true },
      chaos: { before: 6, after: 5 },
      restores: true,
    },
  };
}
