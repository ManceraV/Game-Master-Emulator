import type { z } from 'zod';
import {
  AdventureLog,
  ledgerBodyOf,
  type OracleEvent,
  type TorCompany,
  verifyChain,
} from '@gme/contracts';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { api, Client, createTestApp, type TestApp } from './helpers.ts';
import { hobbitBuild } from './tor-fixtures.ts';

type Play = { events: OracleEvent[]; company: TorCompany };
type SystemRoll = Extract<OracleEvent, { kind: 'systemRoll' }>;

let t: TestApp;
let client: Client;
let campaignId: string;
let adventureId: string;
let heroId: string;

beforeAll(async () => {
  t = await createTestApp();
  client = new Client(t.app);
  await client.devLogin('Narradora');
  const created = await client.post(api('/campaigns'), {
    kind: 'campaign',
    title: 'Sombras sobre Bree',
    rpgSystem: 'The One Ring 2e',
    ruleset: 'tor-strider',
  });
  expect(created.statusCode, created.body).toBe(201);
  const body = created.json<{ campaign: { id: string; ruleset: string }; adventureId: string }>();
  expect(body.campaign.ruleset).toBe('tor-strider');
  campaignId = body.campaign.id;
  adventureId = body.adventureId;
});
afterAll(() => t.close());

const torPath = (path = '') => api(`/campaigns/${campaignId}/tor${path}`);
const playOn = (path: string, payload: unknown = {}, headers: Record<string, string> = {}) =>
  client.post(api(`/adventures/${adventureId}/tor${path}`), payload, headers);

async function ok(path: string, payload: unknown = {}): Promise<Play> {
  const response = await playOn(path, payload);
  if (response.statusCode !== 200)
    throw new Error(`${path} → ${response.statusCode} ${response.body}`);
  return response.json<Play>();
}

const rollOf = (play: Play, index = 0) => {
  const event = play.events[index] as SystemRoll;
  expect(event.kind).toBe('systemRoll');
  return event.value;
};

describe('Compañía y héroes', () => {
  it('una campaña nueva empieza sin héroes', async () => {
    const company = await client.json<TorCompany>(client.get(torPath()));
    expect(company.heroes).toEqual([]);
    expect(company.experienceBudget).toBe(15);
    expect(company.region).toBe('border');
  });

  it('la vista previa calcula la hoja sin guardar nada', async () => {
    const preview = await client.json<{ sheet: { tn: { wits: number } }; problems: unknown[] }>(
      client.post(api('/tor/heroes/preview'), { build: hobbitBuild(), heroCount: 1 }),
    );
    expect(preview.problems).toEqual([]);
    expect(preview.sheet.tn.wits).toBeLessThan(18);
  });

  it('rechaza una construcción inválida con los problemas', async () => {
    const response = await client.post(torPath('/heroes'), {
      build: { ...hobbitBuild(), features: ['tall', 'merry'] },
    });
    expect(response.statusCode).toBe(422);
    expect(response.json()).toMatchObject({
      error: { code: 'RULE_VIOLATION', details: { problems: [{ code: 'featureNotInCulture' }] } },
    });
  });

  it('crea un héroe en solitario (Strider Mode)', async () => {
    const response = await client.post(torPath('/heroes'), {
      playerName: 'Ana',
      build: hobbitBuild(),
    });
    expect(response.statusCode, response.body).toBe(201);
    const company = response.json<TorCompany>();
    expect(company.mode).toBe('solo');
    expect(company.fellowship).toEqual({ current: 3, max: 3 });
    const hero = company.heroes[0];
    expect(hero?.playerName).toBe('Ana');
    expect(hero?.sheet.strider).toBe(true);
    expect(hero?.state.hope).toBe(hero?.sheet.maxHope);
    expect(hero?.conditions.weary).toBe(false);
    heroId = hero?.id ?? '';
  });

  it('actualiza el estado del héroe recortándolo a la hoja', async () => {
    const company = await client.json<TorCompany>(
      client.patch(torPath(`/heroes/${heroId}`), { state: { endurance: 999, fatigue: 2 } }),
    );
    const hero = company.heroes[0];
    expect(hero?.state.endurance).toBe(hero?.sheet.maxEndurance);
    expect(hero?.state.fatigue).toBe(2);
  });

  it('actualiza la Compañía', async () => {
    const company = await client.json<TorCompany>(
      client.patch(torPath(), { region: 'wild', patron: 'bilbo', safeHaven: 'Bree' }),
    );
    expect(company.eye.threshold).toBe(16);
    expect(company.fellowship.max).toBe(5);
    expect(company.safeHaven).toBe('Bree');
  });

  it('una campaña genérica no admite héroes de TOR', async () => {
    const created = await client.json<{ campaign: { id: string } }>(
      client.post(api('/campaigns'), { kind: 'oneShot', title: 'Otra', rpgSystem: 'Fate' }),
    );
    const response = await client.get(api(`/campaigns/${created.campaign.id}/tor`));
    expect(response.statusCode).toBe(409);
  });
});

describe('Tiradas', () => {
  it('tirada de habilidad con dados físicos', async () => {
    // Proeza 8 + dados de Éxito según el rango de SABER (no Favorecida: un solo dado de Proeza).
    const company = await client.json<TorCompany>(client.get(torPath()));
    const rank = company.heroes[0]?.sheet.skills.lore.rank ?? 0;
    const play = await ok('/roll', {
      heroId,
      kind: 'skill',
      skill: 'lore',
      intent: 'Encontrar el vado',
      manualRolls: [8, ...Array.from({ length: rank }, () => 6)],
    });
    const value = rollOf(play);
    expect(value.action).toBe('roll');
    if (value.action !== 'roll') return;
    expect(value.successDice).toHaveLength(rank);
    expect(value.success).toBe(true);
    expect(value.icons).toBe(rank);
    expect(play.events[0]?.rollSource).toBe('manual');
  });

  it('gastar Esperanza resta 1 y añade un dado', async () => {
    const before = await client.json<TorCompany>(client.get(torPath()));
    const play = await ok('/roll', { heroId, kind: 'valour', spendHope: true });
    const value = rollOf(play);
    if (value.action !== 'roll') throw new Error('roll');
    expect(value.hopeSpent).toBe(1);
    expect(value.dice).toBe(2);
    expect(play.company.heroes[0]?.state.hope).toBe((before.heroes[0]?.state.hope ?? 0) - 1);
  });

  it('un Ojo fuera de combate sube el Ojo y dispara la Mala Fortuna', async () => {
    const before = await client.json<TorCompany>(client.get(torPath()));
    const play = await ok('/roll', {
      heroId,
      kind: 'wisdom',
      tn: 30,
      // Sabiduría Favorecida (Sentido hobbit): dos dados de Proeza.
      manualRolls: [11, 11, 1],
    });
    const value = rollOf(play);
    if (value.action !== 'roll') throw new Error('roll');
    expect(value.success).toBe(false);
    expect(value.eye?.to).toBe(before.eye.current + 1);
    const fortune = rollOf(play, 1);
    expect(fortune.action).toBe('fortune');
    if (fortune.action === 'fortune') expect(fortune.table).toBe('illFortune');
    expect(play.company.eye.current).toBeGreaterThan(before.eye.current);
  });

  it('en combate el Ojo no cuenta', async () => {
    const play = await ok('/roll', {
      heroId,
      kind: 'combat',
      proficiency: 'bows',
      targetParry: 2,
      inCombat: true,
      manualRolls: [11, 3, 3],
    });
    const value = rollOf(play);
    if (value.action !== 'roll') throw new Error('roll');
    expect(value.feat?.kept).toBe('eye');
    expect(value.eye).toBeNull();
  });

  it('prueba de Sombra: el éxito reduce la Sombra ganada', async () => {
    const play = await ok('/roll', {
      heroId,
      kind: 'shadow',
      shadowSource: 'dread',
      shadowPoints: 3,
      tn: 1,
      manualRolls: [10, 6],
    });
    const value = rollOf(play);
    if (value.action !== 'roll') throw new Error('roll');
    expect(value.shadowGained).toBe(1);
    expect(play.company.heroes[0]?.state.shadow).toBe(1);
  });

  it('Tabla de Respuestas', async () => {
    const play = await ok('/telling', {
      question: '¿Hay luz en la posada?',
      chance: 'likely',
      manualRolls: [4],
    });
    const value = rollOf(play);
    expect(value).toMatchObject({ action: 'telling', answer: 'yes', threshold: 4 });
  });

  it('Tabla del Saber', async () => {
    const play = await ok('/lore', { manualRolls: [12, 1, 11, 6, 5, 3] });
    const value = rollOf(play);
    if (value.action !== 'lore') throw new Error('lore');
    expect(value.entries.map((e) => [e.column, e.section, e.row])).toEqual([
      ['action', 11, 1],
      ['aspect', 0, 6],
      ['focus', 5, 3],
    ]);
  });

  it('suceso de viaje en tierra salvaje', async () => {
    const play = await ok('/journey-event', { manualRolls: [8, 2] });
    const value = rollOf(play);
    expect(value).toMatchObject({
      action: 'journeyEvent',
      region: 'wild',
      event: 'short-cut',
      skill: 'explore',
      heroId,
    });
  });

  it('Fortuna manual', async () => {
    const play = await ok('/fortune', { table: 'fortune', manualRolls: [3] });
    expect(rollOf(play)).toMatchObject({ action: 'fortune', entry: 3 });
  });

  it('el Umbral de Caza dispara la Revelación y reinicia el Ojo', async () => {
    const before = await client.json<TorCompany>(client.get(torPath()));
    const play = await ok('/eye', { delta: before.eye.threshold, reason: 'Gran hechizo' });
    expect(rollOf(play)).toMatchObject({ action: 'eye', eye: { hunt: true } });
    const revelation = rollOf(play, 1);
    expect(revelation.action).toBe('revelation');
    expect(play.company.eye.current).toBe(play.company.eye.starting);
  });

  it('Revelación manual', async () => {
    const play = await ok('/revelation', { manualRolls: [5] });
    expect(rollOf(play)).toMatchObject({ action: 'revelation', entry: 5 });
  });

  it('sin Esperanza no se puede gastar', async () => {
    await client.patch(torPath(`/heroes/${heroId}`), { state: { hope: 0 } });
    const response = await playOn('/roll', { heroId, kind: 'valour', spendHope: true });
    expect(response.statusCode).toBe(422);
  });

  it('un reintento con la misma Idempotency-Key no vuelve a tirar', async () => {
    const key = 'tor-reintento-0001';
    const payload = { chance: 'middling' };
    const first = await playOn('/telling', payload, { 'idempotency-key': key });
    const second = await playOn('/telling', payload, { 'idempotency-key': key });
    expect(second.headers['idempotent-replayed']).toBe('true');
    expect(second.json<Play>().events[0]?.id).toBe(first.json<Play>().events[0]?.id);
  });

  it('el registro firmado sigue siendo verificable', async () => {
    const log = await client.json<z.infer<typeof AdventureLog>>(
      client.get(api(`/adventures/${adventureId}/log`)),
    );
    const records = log.events.map((e) => ({
      body: ledgerBodyOf(e),
      prevHash: e.prevHash,
      hash: e.hash,
      signature: e.signature,
    }));
    const verification = await verifyChain(records, log.publicKey.spki);
    expect(verification.problems).toEqual([]);
    expect(log.events.some((e) => e.kind === 'systemRoll')).toBe(true);
  });
});

describe('Viaje', () => {
  const setJourney = (journey: unknown) =>
    client.json<TorCompany>(client.patch(torPath(), { journey }));
  /** Dados de una Tirada de VIAJAR: el de Proeza y tantos de Éxito como su nivel. */
  async function travelDice(feat: number, success: number): Promise<number[]> {
    const company = await client.json<TorCompany>(client.get(torPath()));
    const rank = company.heroes[0]?.sheet.skills.travel.rank ?? 0;
    return [feat, ...Array.from({ length: rank }, () => success)];
  }
  const march = async (feat: number, success: number) =>
    ok('/roll', {
      heroId,
      kind: 'skill',
      skill: 'travel',
      march: true,
      manualRolls: await travelDice(feat, success),
    });

  it('sin viaje no hay Tirada de Marcha', async () => {
    await setJourney(null);
    const response = await playOn('/roll', {
      heroId,
      kind: 'skill',
      skill: 'travel',
      march: true,
      manualRolls: await travelDice(1, 1),
    });
    expect(response.statusCode).toBe(422);
  });

  it('de Bree a Rivendel: la ruta del mapa, en dos etapas', async () => {
    const company = await setJourney({ from: 'Bree', to: 'Rivendel', season: 'winter' });
    const journey = company.journey;
    expect(journey).toMatchObject({ from: 'Bree', to: 'Rivendel', progress: 0, days: 0 });
    expect(journey?.waypoints[0]).toEqual({ place: 'bree', hex: 0 });
    expect(journey?.waypoints.at(-1)?.place).toBe('rivendell');
    expect(journey?.hexes).toBe(journey?.terrain.length);
    expect(journey?.legs).toHaveLength(2);
  });

  it('la Marcha es de VIAJAR', async () => {
    const response = await playOn('/roll', {
      heroId,
      kind: 'skill',
      skill: 'explore',
      march: true,
      manualRolls: [1, 1, 1, 1],
    });
    expect(response.statusCode).toBe(422);
  });

  it('un fallo en invierno avanza 1 hexágono; un éxito, 3 + iconos', async () => {
    const failed = rollOf(await march(1, 1));
    if (failed.action !== 'roll') throw new Error('roll');
    expect(failed.success).toBe(false);
    expect(failed.march).toMatchObject({ advance: 1, from: 0, to: 1, arrived: false, days: 1 });

    const play = await march(12, 6);
    const value = rollOf(play);
    if (value.action !== 'roll') throw new Error('roll');
    expect(value.success).toBe(true);
    expect(value.march?.advance).toBe(3 + value.icons);
    expect(play.company.journey?.progress).toBe(value.march?.to);
    expect(play.company.journey?.days).toBe(value.march?.totalDays);
  });

  it('el suceso ocurre donde va la Compañía, con el terreno de ese hexágono', async () => {
    const play = await ok('/journey-event', { manualRolls: [8, 2] });
    const value = rollOf(play);
    const progress = play.company.journey?.progress;
    expect(value).toMatchObject({ action: 'journeyEvent', hex: progress, terrain: 'road' });
    expect(play.company.journey?.stops).toEqual([
      { hex: progress, event: 'short-cut', eventId: play.events[0]?.id },
    ]);
  });

  /** La tirada que pide el suceso pendiente, con los dados de la ficha más los del terreno. */
  async function resolve(feat: number, success: number, skill: string, terrainDice: number) {
    const company = await client.json<TorCompany>(client.get(torPath()));
    const rank =
      company.heroes[0]?.sheet.skills[skill as 'explore' | 'hunting' | 'awareness'].rank ?? 0;
    return playOn('/roll', {
      heroId,
      kind: 'skill',
      skill,
      resolveEvent: true,
      manualRolls: [
        feat,
        ...Array.from({ length: Math.max(0, rank + terrainDice) }, () => success),
      ],
    });
  }

  it('el Atajo acorta el viaje un día al resolverlo con su habilidad', async () => {
    const before = await client.json<TorCompany>(client.get(torPath()));
    const days = before.journey?.days ?? 0;
    expect(before.journey?.pending).toMatchObject({
      event: 'short-cut',
      skill: 'explore',
      dice: 1,
    });

    const wrong = await playOn('/roll', {
      heroId,
      kind: 'skill',
      skill: 'awe',
      resolveEvent: true,
      manualRolls: [1, 1, 1, 1],
    });
    expect(wrong.statusCode).toBe(422);

    const response = await resolve(12, 6, 'explore', 1);
    expect(response.statusCode, response.body).toBe(200);
    const play = response.json<Play>();
    const value = rollOf(play);
    if (value.action !== 'roll') throw new Error('roll');
    expect(value.journeyEvent).toMatchObject({
      event: 'short-cut',
      applies: true,
      days: -1,
      totalDays: days - 1,
    });
    expect(play.company.journey).toMatchObject({ days: days - 1, pending: null });

    const again = await resolve(12, 6, 'explore', 1);
    expect(again.statusCode).toBe(422);
  });

  it('el Contratiempo lo alarga si la tirada falla; si sale bien, no pasa nada', async () => {
    const before = await client.json<TorCompany>(client.get(torPath()));
    const days = before.journey?.days ?? 0;
    // Cara 7: Contratiempo; fila 1: CAZA.
    await ok('/journey-event', { manualRolls: [7, 1] });
    const failed = (await resolve(1, 1, 'hunting', 1)).json<Play>();
    const value = rollOf(failed);
    if (value.action !== 'roll') throw new Error('roll');
    expect(value.journeyEvent).toMatchObject({
      event: 'mishap',
      applies: true,
      days: 1,
      effect: 'fatigue',
    });
    expect(failed.company.journey?.days).toBe(days + 1);

    await ok('/journey-event', { manualRolls: [7, 1] });
    const fine = (await resolve(12, 6, 'hunting', 1)).json<Play>();
    expect(fine.company.journey).toMatchObject({ days: days + 1, pending: null });
  });

  it('seguir la marcha deja atrás el suceso pendiente', async () => {
    const play = await ok('/journey-event', { manualRolls: [7, 1] });
    expect(play.company.journey?.pending).not.toBeNull();
    const marched = await march(1, 1);
    expect(marched.company.journey?.pending).toBeNull();
  });

  it('se llega al final de cada etapa y, en la última, el viaje termina', async () => {
    const before = await client.json<TorCompany>(client.get(torPath()));
    const legs = before.journey?.legs ?? [];
    const first = legs[0] ?? 0;
    await setJourney({ progress: first - 1 });
    const leg = rollOf(await march(12, 6));
    if (leg.action !== 'roll') throw new Error('roll');
    expect(leg.march).toMatchObject({ to: first, legEnd: first, arrived: true, finished: false });

    const hexes = before.journey?.hexes ?? 0;
    await setJourney({ progress: hexes - 1 });
    const end = rollOf(await march(1, 1));
    if (end.action !== 'roll') throw new Error('roll');
    expect(end.march).toMatchObject({ to: hexes, arrived: true, finished: true });

    const again = await playOn('/roll', {
      heroId,
      kind: 'skill',
      skill: 'travel',
      march: true,
      manualRolls: await travelDice(1, 1),
    });
    expect(again.statusCode).toBe(422);
  });

  it('fuera del mapa, los hexágonos se cuentan a mano', async () => {
    const company = await setJourney({
      from: 'La cueva del oso',
      to: 'El vado escondido',
      hexes: 6,
      hardHexes: 2,
    });
    expect(company.journey).toMatchObject({ waypoints: [], hexes: 6, legs: [6], progress: 0 });
    expect(company.journey?.terrain.filter((t) => t === 'hard')).toHaveLength(2);
    const recount = await setJourney({ hexes: 8 });
    expect(recount.journey?.hexes).toBe(8);
    expect(recount.journey?.terrain.filter((t) => t === 'hard')).toHaveLength(2);
  });

  it('a caballo, la mitad de días', async () => {
    const company = await setJourney({
      from: 'El claro',
      to: 'La torre',
      hexes: 12,
      mounted: true,
    });
    expect(company.journey).toMatchObject({ mounted: true, days: 0, halfDay: false });
    const play = await march(12, 1);
    const value = rollOf(play);
    if (value.action !== 'roll') throw new Error('roll');
    expect(value.march).toMatchObject({ advance: 3, to: 3, days: 2, mounted: true });
    expect(play.company.journey).toMatchObject({ days: 2, halfDay: true });
    // Con los 3 siguientes se completan 6 hexágonos: 3 días justos.
    const next = await march(12, 1);
    expect(next.company.journey).toMatchObject({ progress: 6, days: 3, halfDay: false });
    // Corregir los días a mano olvida el medio día.
    const fixed = await setJourney({ days: 5 });
    expect(fixed.journey).toMatchObject({ days: 5, halfDay: false });
  });

  it('una Zona Peligrosa detiene a la Compañía hasta vivir sus sucesos', async () => {
    const overlap = await client.patch(torPath(), {
      journey: {
        perils: [
          { name: 'A', from: 2, to: 5, rating: 1 },
          { name: 'B', from: 5, to: 6, rating: 1 },
        ],
      },
    });
    expect(overlap.statusCode).toBe(422);

    await setJourney({
      from: 'El vado',
      to: 'La ciudad',
      hexes: 15,
      mounted: false,
      perils: [{ name: 'Las Ciénagas', from: 2, to: 4, rating: 2 }],
    });
    const entered = await march(12, 1);
    const value = rollOf(entered);
    if (value.action !== 'roll') throw new Error('roll');
    expect(value.march).toMatchObject({
      advance: 3,
      to: 2,
      peril: { name: 'Las Ciénagas', left: 2 },
    });

    const stuck = await playOn('/roll', {
      heroId,
      kind: 'skill',
      skill: 'travel',
      march: true,
      manualRolls: await travelDice(12, 1),
    });
    expect(stuck.statusCode).toBe(422);
    expect(stuck.json<{ error: { message: string } }>().error.message).toContain('Las Ciénagas');

    // El terreno de la zona es difícil: −1 dado.
    const first = await ok('/journey-event', { manualRolls: [8, 2] });
    expect(rollOf(first)).toMatchObject({ terrain: 'hard', skillDiceModifier: -1 });
    expect(first.company.journey?.perils[0]?.left).toBe(1);
    // Volver a guardar la misma zona no borra lo vivido.
    const same = await setJourney({
      perils: [{ name: 'Las Ciénagas Muertas', from: 2, to: 4, rating: 2 }],
    });
    expect(same.journey?.perils).toEqual([
      { name: 'Las Ciénagas Muertas', from: 2, to: 4, rating: 2, left: 1 },
    ]);
    await ok('/journey-event', { manualRolls: [8, 2] });

    const out = await march(1, 1);
    // Al salir se cuenta desde el hexágono 5, el primero de fuera (en invierno, 1 por fallo).
    expect(out.company.journey?.progress).toBe(6);
  });

  it('terminar el viaje lo borra', async () => {
    const company = await setJourney(null);
    expect(company.journey).toBeNull();
  });
});

describe('Combate', () => {
  const combat = (path: string, payload: unknown = {}) => ok(`/combat/${path}`, payload);

  it('sin combate en curso, las acciones de combate fallan', async () => {
    const response = await playOn('/combat/foes', {});
    expect(response.statusCode).toBe(409);
  });

  it('empieza un combate contra dos soldados orcos', async () => {
    await client.patch(torPath(`/heroes/${heroId}`), { state: { hope: 3, endurance: 99 } });
    const play = await combat('start', {
      foes: [{ adversary: 'orc-soldier', count: 2 }],
      description: 'Emboscada en el vado',
      stances: { [heroId]: 'forward' },
    });
    expect(rollOf(play)).toMatchObject({ action: 'combatStart', round: 1 });
    expect(play.company.combat?.foes.map((f) => f.id)).toEqual(['f1', 'f2']);
    expect(play.company.combat?.heroes[0]).toMatchObject({ heroId, stance: 'forward' });
    const again = await playOn('/combat/start', { foes: [{ adversary: 'wild-wolf' }] });
    expect(again.statusCode).toBe(409);
  });

  it('Retaguardia sin cobertura falla salvo con «force»', async () => {
    const refused = await playOn('/combat/stance', { stances: { [heroId]: 'rearward' } });
    expect(refused.statusCode).toBe(422);
    expect(refused.json()).toMatchObject({ error: { details: { code: 'rearwardCover' } } });
    const forced = await combat('stance', { stances: { [heroId]: 'rearward' }, force: true });
    expect(rollOf(forced)).toMatchObject({
      action: 'combatStance',
      changes: [{ heroId, from: 'forward', to: 'rearward' }],
    });
    const back = await combat('stance', { stances: { [heroId]: 'forward' } });
    expect(back.company.combat?.heroes[0]?.stance).toBe('forward');
  });

  it('el héroe ataca y el resultado queda en el registro', async () => {
    const play = await combat('attack', { heroId, foeId: 'f1' });
    const value = rollOf(play);
    expect(value).toMatchObject({ action: 'combatAttack', heroId, stance: 'forward' });
    expect(value.action === 'combatAttack' && value.foe?.id).toBe('f1');
  });

  it('una tarea de combate desde Adelantada', async () => {
    const play = await combat('task', { heroId, task: 'intimidate-foe' });
    expect(rollOf(play)).toMatchObject({ action: 'combatTask', task: 'intimidate-foe' });
  });

  it('los adversarios actúan y empieza la ronda siguiente', async () => {
    const play = await combat('foes');
    const actions = play.events.map((e) => (e as SystemRoll).value.action);
    expect(actions.at(-1)).toBe('combatRound');
    expect(actions.filter((a) => a === 'combatFoeAttack').length).toBeGreaterThan(0);
    expect(play.company.combat?.round).toBe(2);
    const single = await combat('foes', { foeId: 'f2', heroId });
    expect(single.events.map((e) => (e as SystemRoll).value.action)).toEqual(['combatFoeAttack']);
    const round = await combat('round');
    expect(round.company.combat?.round).toBe(3);
  });

  it('terminar el combate lo borra de la Compañía', async () => {
    const play = await combat('end', { outcome: 'escape' });
    expect(rollOf(play)).toMatchObject({ action: 'combatEnd', outcome: 'escape', rounds: 3 });
    expect(play.company.combat).toBeNull();
    const log = await client.json<z.infer<typeof AdventureLog>>(
      client.get(api(`/adventures/${adventureId}/log`)),
    );
    const records = log.events.map((e) => ({
      body: ledgerBodyOf(e),
      prevHash: e.prevHash,
      hash: e.hash,
      signature: e.signature,
    }));
    expect((await verifyChain(records, log.publicKey.spki)).problems).toEqual([]);
  });
});

describe('Compañía de varios héroes', () => {
  it('con tres héroes pasa a reglas de Compañía', async () => {
    await client.post(torPath('/heroes'), { playerName: 'Luis', build: hobbitBuild('Tom') });
    const response = await client.post(torPath('/heroes'), {
      playerName: 'Eva',
      build: { ...hobbitBuild('Rosa'), experienceSkills: { lore: 1 } },
    });
    expect(response.statusCode, response.body).toBe(201);
    const company = response.json<TorCompany>();
    expect(company.mode).toBe('company');
    expect(company.heroes).toHaveLength(3);
    // Comunidad = héroes + Mecenas (Bilbo +2).
    expect(company.fellowship.max).toBe(5);
    // Reglas básicas: NO = 20 − atributo para todos.
    expect(company.heroes.map((h) => h.sheet.mode)).toEqual(['company', 'company', 'company']);
  });

  it('borrar un héroe', async () => {
    const company = await client.json<TorCompany>(client.get(torPath()));
    const last = company.heroes[2]?.id ?? '';
    const after = await client.json<TorCompany>(client.delete(torPath(`/heroes/${last}`)));
    expect(after.heroes).toHaveLength(2);
    expect(after.mode).toBe('pair');
  });
});
