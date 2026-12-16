/**
 * Foco de Comunidad, apoyo y papeles de viaje por la API: Foco desde 2 héroes, apoyo con
 * Esperanza (2 dados a tu Foco), Sombra por el Foco (combate, locura y daño serio) y papeles con
 * 3-4 héroes (docs/07-the-one-ring.md §14).
 */
import type { OracleEvent, TorCompany } from '@gme/contracts';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { api, Client, createTestApp, type TestApp } from './helpers.ts';
import { hobbitBuild } from './tor-fixtures.ts';

type Play = { events: OracleEvent[]; company: TorCompany };
type SystemRoll = Extract<OracleEvent, { kind: 'systemRoll' }>;
type Value = SystemRoll['value'];

let t: TestApp;
let client: Client;
let campaignId: string;
let adventureId: string;
let ana: string;
let tom: string;
let rosa: string;

beforeAll(async () => {
  t = await createTestApp();
  client = new Client(t.app);
  await client.devLogin('Narradora');
  const created = await client.post(api('/campaigns'), {
    kind: 'campaign',
    title: 'Los que se cuidan',
    rpgSystem: 'The One Ring 2e',
    ruleset: 'tor-strider',
  });
  expect(created.statusCode, created.body).toBe(201);
  const body = created.json<{ campaign: { id: string }; adventureId: string }>();
  campaignId = body.campaign.id;
  adventureId = body.adventureId;
  const made = await client.post(api(`/campaigns/${campaignId}/tor/heroes`), {
    playerName: 'Ana',
    build: hobbitBuild('Pía'),
  });
  expect(made.statusCode, made.body).toBe(201);
  ana = made.json<TorCompany>().heroes[0]?.id ?? '';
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

const valuesOf = (play: Play): Value[] => play.events.map((e) => (e as SystemRoll).value);
const company = () => client.json<TorCompany>(client.get(api(`/campaigns/${campaignId}/tor`)));
const heroIn = (c: TorCompany, id: string) => {
  const hero = c.heroes.find((h) => h.id === id);
  if (!hero) throw new Error(`no hero ${id}`);
  return hero;
};
const patchHero = (id: string, state: Record<string, unknown>) =>
  client.patch(api(`/campaigns/${campaignId}/tor/heroes/${id}`), { state });
const patchCompany = (body: unknown) => client.patch(api(`/campaigns/${campaignId}/tor`), body);
const addHero = async (name: string, build: Record<string, unknown>) => {
  const made = await client.post(api(`/campaigns/${campaignId}/tor/heroes`), {
    playerName: name,
    build,
  });
  expect(made.statusCode, made.body).toBe(201);
  const heroes = made.json<TorCompany>().heroes;
  return heroes[heroes.length - 1]?.id ?? '';
};

describe('Foco de Comunidad', () => {
  it('en solitario no hay Foco', async () => {
    const response = await patchHero(ana, { fellowshipFocus: ana });
    expect(response.statusCode).toBe(422);
    expect(response.json<{ error: { message: string } }>().error.message).toMatch(/solitario/);
  });

  it('en pareja, cada uno puede elegir al otro (nunca a sí mismo)', async () => {
    tom = await addHero('Luis', hobbitBuild('Tom'));
    expect((await patchHero(ana, { fellowshipFocus: ana })).statusCode).toBe(422);
    const response = await patchHero(ana, { fellowshipFocus: tom });
    expect(response.statusCode, response.body).toBe(200);
    expect(heroIn(response.json<TorCompany>(), ana).state.fellowshipFocus).toBe(tom);
  });
});

describe('Apoyo', () => {
  it('apoyar a tu Foco da 2 dados y cuesta 1 de Esperanza', async () => {
    await patchHero(ana, { hope: 5 });
    const before = await company();
    const rank = heroIn(before, tom).sheet.skills.explore.rank;
    const play = await ok('/roll', {
      heroId: tom,
      kind: 'skill',
      skill: 'explore',
      supportBy: ana,
    });
    const [v] = valuesOf(play);
    expect(v).toMatchObject({
      action: 'roll',
      heroId: tom,
      support: { heroId: ana, heroName: 'Pía', dice: 2, focus: true },
    });
    expect(v?.action === 'roll' && v.successDice.length).toBe(rank + 2);
    expect(play.events[0]?.trace.map((s) => s.rule)).toContain('TOR.SUPPORT');
    expect(heroIn(play.company, ana).state.hope).toBe(4);
  });

  it('apoyar a otro da 1 dado; ni a uno mismo, ni sin Esperanza, ni fuera de habilidad', async () => {
    await patchHero(tom, { hope: 3 });
    const play = await ok('/roll', { heroId: ana, kind: 'skill', skill: 'lore', supportBy: tom });
    expect(valuesOf(play)[0]).toMatchObject({ support: { heroId: tom, dice: 1, focus: false } });
    await fails(
      '/roll',
      { heroId: ana, kind: 'skill', skill: 'lore', supportBy: ana },
      422,
      /propia tirada/,
    );
    await fails('/roll', { heroId: ana, kind: 'valour', supportBy: tom }, 422, /habilidad/);
    await patchHero(tom, { hope: 0 });
    await fails(
      '/roll',
      { heroId: ana, kind: 'skill', skill: 'lore', supportBy: tom },
      422,
      /no tiene Esperanza/,
    );
  });
});

describe('Sombra por el Foco', () => {
  it('el ataque de locura de tu Foco te da 1 de Sombra y sube el Ojo', async () => {
    const before = await company();
    const maxHope = heroIn(before, tom).sheet.maxHope;
    await patchHero(ana, { shadow: 0 });
    await patchHero(tom, { shadow: maxHope });
    const play = await ok('/madness', { heroId: tom });
    const values = valuesOf(play);
    expect(values.map((v) => v.action)).toEqual(['madness', 'focusShadow']);
    expect(values[1]).toMatchObject({
      action: 'focusShadow',
      heroId: tom,
      reason: 'madness',
      heroes: [{ heroId: ana, heroName: 'Pía', shadow: { from: 0, to: 1 } }],
      eye: { from: before.eye.current, to: before.eye.current + 1 },
    });
    expect(heroIn(play.company, ana).state.shadow).toBe(1);
  });

  it('otro daño serio: a mano, y solo si alguien lo tiene como Foco', async () => {
    const play = await ok('/focus-harm', { heroId: tom, note: 'Cayó por el barranco' });
    expect(valuesOf(play)[0]).toMatchObject({ action: 'focusShadow', reason: 'harm' });
    expect(play.events[0]?.input).toMatchObject({ automatic: false, note: 'Cayó por el barranco' });
    expect(heroIn(play.company, ana).state.shadow).toBe(2);
    await fails('/focus-harm', { heroId: ana }, 409, /Nadie tiene a Pía/);
  });

  it('quien queda Herido en combate da 1 de Sombra a quien lo tiene como Foco', async () => {
    await patchHero(tom, { fellowshipFocus: ana, shadow: 0, wounded: false, endurance: 99 });
    await patchHero(ana, { shadow: 0, wounded: false, endurance: 99 });
    await ok('/combat/start', {
      foes: [{ adversary: 'orc-soldier', count: 3 }],
      stances: { [ana]: 'forward', [tom]: 'forward' },
    });
    let found: Value | undefined;
    for (let i = 0; i < 40 && !found; i += 1) {
      const play = await ok('/combat/foes');
      found = valuesOf(play).find((v) => v.action === 'focusShadow');
    }
    expect(found).toBeDefined();
    if (found?.action !== 'focusShadow') return;
    expect(found.reason).toBe('wounded');
    expect(found.eye).toBeNull();
    const other = found.heroId === ana ? tom : ana;
    expect(found.heroes).toEqual([
      { heroId: other, heroName: other === ana ? 'Pía' : 'Tom', shadow: { from: 0, to: 1 } },
    ]);
    await ok('/combat/end', { outcome: 'escape' });
  });
});

describe('Papeles de viaje', () => {
  it('en pareja no hay papeles', async () => {
    const response = await patchCompany({
      journeyRoles: { guide: [ana], hunter: [tom], lookout: [ana], scout: [tom] },
    });
    expect(response.statusCode).toBe(422);
  });

  it('con 3 héroes, el suceso pide los papeles y se validan', async () => {
    rosa = await addHero('Eva', { ...hobbitBuild('Rosa'), experienceSkills: { lore: 1 } });
    await fails('/journey-event', {}, 422, /papeles de viaje/);
    const twoGuides = await patchCompany({
      journeyRoles: { guide: [ana, tom], hunter: [rosa], lookout: [ana], scout: [tom] },
    });
    expect(twoGuides.statusCode).toBe(422);
    const idle = await patchCompany({
      journeyRoles: { guide: [ana], hunter: [tom], lookout: [ana], scout: [tom] },
    });
    expect(idle.json<{ error: { message: string } }>().error.message).toMatch(/al menos un papel/);
    const response = await patchCompany({
      journeyRoles: { guide: [ana], hunter: [tom], lookout: [rosa], scout: [tom] },
    });
    expect(response.statusCode, response.body).toBe(200);
    expect(response.json<TorCompany>().journeyRoles).toEqual({
      guide: [ana],
      hunter: [tom],
      lookout: [rosa],
      scout: [tom],
    });
  });

  it('el dado elige el papel y la tabla básica afecta a todos', async () => {
    // Dado de objetivo 5 → Cazador (Tom); Proeza 1 → Desesperanza; fila 2.
    const play = await ok('/journey-event', { region: 'wild', manualRolls: [5, 1, 2] });
    expect(valuesOf(play)[0]).toMatchObject({
      action: 'journeyEvent',
      group: true,
      role: 'hunter',
      targetDie: 5,
      targets: [tom],
      heroId: tom,
      event: 'despair',
      skill: 'hunting',
    });
    const scout = await ok('/journey-event', { region: 'wild', manualRolls: [1, 5, 2] });
    expect(valuesOf(scout)[0]).toMatchObject({ role: 'scout', heroId: tom, skill: 'explore' });
  });

  it('la Tirada de Marcha la hace el Guía', async () => {
    await patchCompany({ journey: { from: 'Bree', to: 'Weathertop' } });
    await fails(
      '/roll',
      { heroId: tom, kind: 'skill', skill: 'travel', march: true },
      422,
      /Guía de la Compañía: Pía/,
    );
    const play = await ok('/roll', { heroId: ana, kind: 'skill', skill: 'travel', march: true });
    expect(valuesOf(play)[0]).toMatchObject({ action: 'roll', heroId: ana });
  });

  it('al irse un héroe, deja libre su papel y nadie lo tiene ya como Foco', async () => {
    await patchHero(ana, { fellowshipFocus: rosa });
    const response = await client.delete(api(`/campaigns/${campaignId}/tor/heroes/${rosa}`));
    expect(response.statusCode, response.body).toBe(200);
    const after = response.json<TorCompany>();
    expect(heroIn(after, ana).state.fellowshipFocus).toBeNull();
    expect(after.journeyRoles?.lookout).toEqual([]);
  });
});
