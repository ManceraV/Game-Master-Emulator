/**
 * Consejos de The One Ring por la API: Resistencia y actitud (o la Tabla de Respuestas),
 * Presentación, Interacción y los cuatro finales (docs/07-the-one-ring.md §Consejos).
 */
import type { OracleEvent, TorCompany } from '@gme/contracts';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { api, Client, createTestApp, type TestApp } from './helpers.ts';
import { hobbitBuild } from './tor-fixtures.ts';

type Play = { events: OracleEvent[]; company: TorCompany };
type SystemRoll = Extract<OracleEvent, { kind: 'systemRoll' }>;
type TorSkill = keyof TorCompany['heroes'][number]['sheet']['skills'];

let t: TestApp;
let client: Client;
let campaignId: string;
let adventureId: string;
let hero: TorCompany['heroes'][number];

beforeAll(async () => {
  t = await createTestApp();
  client = new Client(t.app);
  await client.devLogin('Narradora');
  const created = await client.post(api('/campaigns'), {
    kind: 'campaign',
    title: 'El puente de Fornost',
    rpgSystem: 'The One Ring 2e',
    ruleset: 'tor-strider',
  });
  expect(created.statusCode, created.body).toBe(201);
  const body = created.json<{ campaign: { id: string }; adventureId: string }>();
  campaignId = body.campaign.id;
  adventureId = body.adventureId;
  const made = await client.post(api(`/campaigns/${campaignId}/tor/heroes`), {
    playerName: 'Ana',
    build: hobbitBuild(),
  });
  expect(made.statusCode, made.body).toBe(201);
  const company = made.json<TorCompany>();
  hero = company.heroes[0] ?? (undefined as never);
  // Sin Fortuna: cada jugada deja solo sus propios eventos.
  const patched = await client.patch(api(`/campaigns/${campaignId}/tor`), {
    useFortuneTables: false,
  });
  expect(patched.statusCode, patched.body).toBe(200);
});
afterAll(() => t.close());

const playOn = (path: string, payload: unknown = {}) =>
  client.post(api(`/adventures/${adventureId}/tor${path}`), payload);

async function ok(path: string, payload: unknown = {}): Promise<Play> {
  const response = await playOn(path, payload);
  if (response.statusCode !== 200)
    throw new Error(`${path} → ${response.statusCode} ${response.body}`);
  return response.json<Play>();
}

async function fails(path: string, payload: unknown, status: number, message?: RegExp) {
  const response = await playOn(path, payload);
  expect(response.statusCode, response.body).toBe(status);
  if (message)
    expect(response.json<{ error: { message: string } }>().error.message).toMatch(message);
}

const values = (play: Play) => play.events.map((e) => (e as SystemRoll).value);

/** Dados físicos exactos: el de Proeza (dos si es Favorecida) y tantos d6 como toque. */
function rolls(skill: TorSkill, extraDice: number, feat: number, d6: number): number[] {
  const line = hero.sheet.skills[skill];
  const dice = Math.max(0, line.rank + extraDice);
  return [...Array<number>(line.favoured ? 2 : 1).fill(feat), ...Array<number>(dice).fill(d6)];
}

/** Una tirada del consejo; `attitude` son los dados que pone la audiencia en la Interacción. */
const speak = (skill: TorSkill, attitude: number, feat: number, d6: number, modifierDice = 0) =>
  ok('/roll', {
    heroId: hero.id,
    kind: 'skill',
    skill,
    council: true,
    modifierDice,
    manualRolls: rolls(skill, attitude + modifierDice, feat, d6),
  });

const RUNE = 12;

describe('Consejos', () => {
  it('sin consejo no hay tiradas ni final', async () => {
    await fails(
      '/roll',
      { heroId: hero.id, kind: 'skill', skill: 'courtesy', council: true },
      409,
      /ningún consejo/,
    );
    await fails('/council/end', {}, 409);
  });

  it('la Tabla decide la Resistencia; se acaba el tiempo y la mesa elige el pesar', async () => {
    const start = await ok('/council/start', {
      goal: 'Que el alcalde abra el puente',
      audience: 'El alcalde',
      resistance: { likely: 3, other: 6 },
      attitude: 'friendly',
      manualRolls: [10],
    });
    expect(values(start)[0]).toMatchObject({
      action: 'councilStart',
      resistance: 3,
      attitude: 'friendly',
      resistanceTelling: { answer: 'yes' },
      attitudeTelling: null,
    });
    expect(start.company.council).toMatchObject({ resistance: 3, timeLimit: null });

    // Mientras dura, ni otro consejo, ni combate, ni Fase de Comunidad.
    await fails('/council/start', { goal: 'Otro', resistance: 3 }, 409);
    await fails('/fellowship/start', { days: 7 }, 409, /consejo/);
    await fails(
      '/combat/start',
      { foes: [{ adversary: 'orc-soldier', count: 1 }], stances: {} },
      409,
      /consejo/,
    );
    // Las tiradas del consejo son de habilidad.
    await fails('/roll', { heroId: hero.id, kind: 'valour', council: true }, 422);

    // Presentación con la runa y sin iconos: 3 tiradas de Interacción.
    const intro = await speak('courtesy', 0, RUNE, 1);
    expect(values(intro)[0]).toMatchObject({
      action: 'roll',
      council: { stage: 'introduction', timeLimit: 3, attitudeDice: 0, result: null },
    });
    expect(intro.company.council).toMatchObject({ timeLimit: 3, spokespersonId: hero.id });

    // Interacción: la audiencia amistosa pone un dado. Un éxito y dos fallos.
    const first = await speak('persuade', 1, RUNE, 1);
    expect(values(first)[0]).toMatchObject({
      council: { stage: 'interaction', gained: 1, successes: 1, attitudeDice: 1, result: null },
    });
    await speak('persuade', 1, 1, 1);
    const last = await speak('persuade', 1, 1, 1);
    expect(values(last)[0]).toMatchObject({ council: { result: 'timeUp', successes: 1 } });
    expect(last.events).toHaveLength(1);
    expect(last.company.council).toMatchObject({ attempts: 3 });

    // Se acabó el tiempo: no se tira más y la mesa tiene que elegir.
    await fails(
      '/roll',
      { heroId: hero.id, kind: 'skill', skill: 'persuade', council: true },
      409,
      /tiempo/,
    );
    await fails('/council/end', {}, 422, /elijan/);

    const end = await ok('/council/end', { choice: 'woe' });
    expect(values(end)).toMatchObject([
      { action: 'councilEnd', outcome: 'woe', successes: 1, resistance: 3, withdrawn: false },
      { action: 'lore' },
    ]);
    expect(end.events[0]?.input).toMatchObject({
      action: 'councilEnd',
      choice: 'woe',
      automatic: false,
    });
    expect(end.company.council).toBeNull();
  });

  it('retirarse antes de tiempo es un fracaso; el pesar solo llega con el tiempo agotado', async () => {
    await ok('/council/start', { goal: 'Ver al rey', resistance: 9, attitude: 'reluctant' });
    await speak('awe', 0, RUNE, 1);
    await fails('/council/end', { choice: 'woe' }, 422);
    const end = await ok('/council/end', {});
    expect(values(end)).toMatchObject([
      { action: 'councilEnd', outcome: 'failure', withdrawn: true, timeLimit: 9 },
    ]);
  });

  it('llegar a la Resistencia termina el consejo con éxito', async () => {
    await ok('/council/start', { goal: 'Un guía', resistance: 3 });
    await speak('courtesy', 0, RUNE, 1);
    // Con dos dados más, todos seis: al menos 1 + 2 iconos.
    const win = await speak('persuade', 0, RUNE, 6, 2);
    expect(values(win)).toMatchObject([
      { action: 'roll', council: { result: 'success' } },
      { action: 'councilEnd', outcome: 'success', withdrawn: false },
    ]);
    expect(win.events[1]?.input).toMatchObject({ action: 'councilEnd', automatic: true });
    expect(win.company.council).toBeNull();
  });

  it('una mala Presentación y quedarse cortos es un desastre', async () => {
    await ok('/council/start', { goal: 'Perdón', resistance: 3 });
    const intro = await speak('riddle', 0, 1, 1);
    expect(intro.company.council).toMatchObject({ introductionFailed: true, timeLimit: 3 });
    await speak('persuade', 0, 1, 1);
    await speak('persuade', 0, 1, 1);
    const last = await speak('persuade', 0, 1, 1);
    expect(values(last)).toMatchObject([
      { council: { result: 'disaster' } },
      { action: 'councilEnd', outcome: 'disaster' },
    ]);
    expect(last.company.council).toBeNull();
  });
});
