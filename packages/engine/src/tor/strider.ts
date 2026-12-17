/**
 * Herramientas de Strider Mode (juego sin Maestro del Saber): Tabla de Respuestas, Tabla del Saber,
 * Fortuna e Infortunio, sucesos de viaje, Conciencia del Ojo, Umbral de Caza y Revelaciones.
 * Los textos de cada resultado viven en @gme/content (`tor/`), redactados por nosotros.
 */
import { EngineError } from '../errors.ts';
import { Resolver } from '../resolver.ts';
import type { Rng } from '../rng.ts';
import type { Odds, Outcome } from '../types.ts';
import type { TorCulture, TorSkill } from './data.ts';
import { type FeatFace, featIndex, featKey, type FeatMode, featRank, rollFeat } from './dice.ts';
import type { TorRulesMode } from './hero.ts';
import { eventTargetRole, JOURNEY_ROLE_SKILL, type TorJourneyRole } from './journey.ts';

// ── Tabla de Respuestas (Strider Mode p. 10) ────────────────────────────────

export const TELLING_CHANCES = [
  'certain',
  'likely',
  'middling',
  'doubtful',
  'unthinkable',
] as const;
export type TellingChance = (typeof TELLING_CHANCES)[number];

/** Sí con este resultado o más en el dado de Proeza. La runa siempre es sí; el Ojo, siempre no. */
export const TELLING_THRESHOLD: Readonly<Record<TellingChance, number>> = {
  certain: 1,
  likely: 4,
  middling: 6,
  doubtful: 8,
  unthinkable: 10,
};

/** Probabilidades de Mythic traducidas a la Tabla de Respuestas (company-gmless-proposal §4). */
export const TELLING_FOR_ODDS: Readonly<Record<Odds, TellingChance>> = {
  impossible: 'unthinkable',
  nearlyImpossible: 'unthinkable',
  veryUnlikely: 'doubtful',
  unlikely: 'doubtful',
  fiftyFifty: 'middling',
  likely: 'likely',
  veryLikely: 'likely',
  nearlyCertain: 'certain',
  certain: 'certain',
};

export interface TellingResult {
  chance: TellingChance;
  threshold: number;
  face: FeatFace;
  answer: 'yes' | 'no';
  /** Runa u Ojo: la respuesta llega con un resultado extremo o un giro. */
  extreme: boolean;
}

export function tellingTable(rng: Rng, chance: TellingChance): Outcome<TellingResult> {
  const r = new Resolver(rng);
  const threshold = TELLING_THRESHOLD[chance];
  const { kept: face } = rollFeat(r, 'normal', 'tor.telling');
  const extreme = face === 'eye' || face === 'rune';
  const answer = face === 'rune' || (face !== 'eye' && face >= threshold) ? 'yes' : 'no';
  r.step('TOR.TELLING', { chance, threshold, face: featKey(face), answer, extreme });
  return r.done({ chance, threshold, face, answer, extreme });
}

// ── Tabla del Saber (Strider Mode p. 11) ────────────────────────────────────

export const LORE_COLUMNS = ['action', 'aspect', 'focus'] as const;
export type LoreColumn = (typeof LORE_COLUMNS)[number];

export interface LoreEntry {
  column: LoreColumn;
  face: FeatFace;
  /** Sección 0-11 (Ojo, 1-10, runa) y fila 1-6 (dado de Éxito). */
  section: number;
  row: number;
}

/** Una tirada de dado de Proeza + dado de Éxito por columna pedida. */
export function loreTable(rng: Rng, columns: readonly LoreColumn[]): Outcome<LoreEntry[]> {
  if (columns.length === 0) {
    throw new EngineError('INVALID_INPUT', 'Elige al menos una columna de la Tabla del Saber.');
  }
  const r = new Resolver(rng);
  const entries: LoreEntry[] = [];
  for (const column of columns) {
    const { kept: face } = rollFeat(r, 'normal', 'tor.lore');
    const row = r.roll(6, 'tor.lore.row');
    const section = featIndex(face);
    r.step('TOR.LORE', { column, face: featKey(face), row });
    entries.push({ column, face, section, row });
  }
  return r.done(entries);
}

// ── Fortuna e Infortunio (Strider Mode p. 8) ────────────────────────────────

export type FortuneTable = 'fortune' | 'illFortune';

export interface FortuneResult {
  table: FortuneTable;
  face: FeatFace;
  /** Cambio de la Conciencia del Ojo que ordena el resultado (solo en la cara del Ojo). */
  eyeAwarenessDelta: number;
}

export function fortuneTable(rng: Rng, table: FortuneTable): Outcome<FortuneResult> {
  const r = new Resolver(rng);
  const { kept: face } = rollFeat(r, 'normal', `tor.${table}`);
  const eyeAwarenessDelta = face === 'eye' ? (table === 'fortune' ? -1 : 2) : 0;
  r.step('TOR.FORTUNE', { table, face: featKey(face), eyeAwarenessDelta });
  return r.done({ table, face, eyeAwarenessDelta });
}

// ── Sucesos de viaje (Strider Mode p. 17-19) ────────────────────────────────

export const TOR_REGIONS = ['border', 'wild', 'dark'] as const;
export type TorRegion = (typeof TOR_REGIONS)[number];

/** Tierra Fronteriza: Favorecida; Salvaje: normal; Oscura: Desfavorecida. */
export const REGION_FEAT_MODE: Readonly<Record<TorRegion, FeatMode>> = {
  border: 'favoured',
  wild: 'normal',
  dark: 'illFavoured',
};

export const JOURNEY_EVENTS = [
  'terrible-misfortune',
  'despair',
  'ill-choices',
  'mishap',
  'short-cut',
  'chance-meeting',
  'joyful-sight',
] as const;
export type JourneyEvent = (typeof JOURNEY_EVENTS)[number];

export interface JourneyEventData {
  /** Cuándo se aplica la consecuencia: si la tirada de habilidad falla o si tiene éxito. */
  trigger: 'failure' | 'success';
  fatigue: number;
  wounded?: boolean;
  shadow?: number;
  journeyDays?: number;
  extraFatigue?: number;
  hope?: number;
  cancelFatigue?: boolean;
  /** Habilidad de cada fila (dado de Éxito 1-6); `null` = Encuentro Notable. */
  details: readonly (TorSkill | null)[];
}

export const JOURNEY_EVENT_DATA: Readonly<Record<JourneyEvent, JourneyEventData>> = {
  'terrible-misfortune': {
    trigger: 'failure',
    fatigue: 3,
    wounded: true,
    details: [null, 'hunting', 'explore', 'awareness', 'explore', 'awareness'],
  },
  despair: {
    trigger: 'failure',
    fatigue: 2,
    shadow: 2,
    details: [null, 'explore', 'awareness', 'hunting', 'explore', 'awareness'],
  },
  'ill-choices': {
    trigger: 'failure',
    fatigue: 2,
    shadow: 1,
    details: ['hunting', 'explore', 'awareness', 'hunting', 'explore', 'awareness'],
  },
  mishap: {
    trigger: 'failure',
    fatigue: 2,
    journeyDays: 1,
    extraFatigue: 1,
    details: ['hunting', 'explore', 'awareness', 'hunting', 'explore', 'awareness'],
  },
  'short-cut': {
    trigger: 'success',
    fatigue: 1,
    journeyDays: -1,
    details: ['hunting', 'explore', 'awareness', 'hunting', 'explore', 'awareness'],
  },
  'chance-meeting': {
    trigger: 'success',
    fatigue: 1,
    cancelFatigue: true,
    details: ['hunting', 'explore', 'awareness', 'hunting', 'explore', null],
  },
  'joyful-sight': {
    trigger: 'success',
    fatigue: 0,
    hope: 1,
    details: ['hunting', 'explore', 'awareness', 'hunting', 'awareness', null],
  },
};

export function journeyEventFor(face: FeatFace): JourneyEvent {
  if (face === 'eye') return 'terrible-misfortune';
  if (face === 'rune') return 'joyful-sight';
  if (face === 1) return 'despair';
  if (face <= 3) return 'ill-choices';
  if (face <= 7) return 'mishap';
  if (face <= 9) return 'short-cut';
  return 'chance-meeting';
}

/** Lo que le pasa a quien hizo la tirada, además de los días. */
export type JourneyEventEffect = 'wound' | 'shadow' | 'fatigue' | 'noFatigue' | 'hope';

export interface JourneyEventResolution {
  /** Se cumple la consecuencia de la tabla (p. 112). */
  applies: boolean;
  /** Días que suma (Percance) o quita (Atajo) al viaje. */
  days: number;
  effect: JourneyEventEffect | null;
  /** Cantidad del efecto: Sombra, Fatiga o Esperanza. */
  amount: number;
}

/** Consecuencia de la tirada de habilidad que resuelve un suceso de viaje. */
export function resolveJourneyEvent(
  event: JourneyEvent,
  success: boolean,
  mode: TorRulesMode = 'solo',
): JourneyEventResolution {
  const data = JOURNEY_EVENT_DATA[event];
  const applies = success === (data.trigger === 'success');
  if (!applies) return { applies, days: 0, effect: null, amount: 0 };
  const days = data.journeyDays ?? 0;
  if (data.wounded) return { applies, days, effect: 'wound', amount: 1 };
  if (data.shadow) {
    // La Desesperanza da 2 de Sombra en solitario y 1 a cada uno en grupo (Strider Mode p. 17 y 20).
    const amount = mode !== 'solo' && event === 'despair' ? 1 : data.shadow;
    return { applies, days, effect: 'shadow', amount };
  }
  if (data.extraFatigue) return { applies, days, effect: 'fatigue', amount: data.extraFatigue };
  if (data.hope) return { applies, days, effect: 'hope', amount: data.hope };
  if (data.cancelFatigue) return { applies, days, effect: 'noFatigue', amount: 0 };
  return { applies, days, effect: null, amount: 0 };
}

export interface JourneyEventResult {
  /**
   * En grupo (2+ héroes) se usa la tabla básica: la Fatiga es para todos, la Desesperanza da 1 de
   * Sombra a todos y la Visión gozosa, 1 de Esperanza a todos (Strider Mode p. 20; básicas p. 112).
   */
  group: boolean;
  /** Con 3-4 héroes, el papel al que le toca (dado de Éxito, p. 112); si no, `null`. */
  role: Exclude<TorJourneyRole, 'guide'> | null;
  targetDie: number | null;
  region: TorRegion;
  terrain: 'hard' | 'road' | null;
  face: FeatFace;
  event: JourneyEvent;
  row: number;
  /** Habilidad a tirar (EXPLORAR, ALERTA o CAZA) o `null` si es un Encuentro Notable. */
  skill: TorSkill | null;
  noteworthyEncounter: boolean;
  fatigue: number;
  /** Dados que gana o pierde la tirada de habilidad por el terreno (camino +1, difícil −1). */
  skillDiceModifier: number;
  /** +1 al dado de Proeza por la empresa «Estudiar mapas» (el Ojo y la runa no cambian). */
  featBonus: number;
  /** «Memoria de los días antiguos»: se tiró como en Tierras Fronterizas. */
  remembered: boolean;
}

/**
 * Un suceso de viaje. En solitario, la tabla de Strider (p. 17) y la fila de detalle dice qué
 * habilidad se tira; en pareja, la tabla básica con la fila de detalle (p. 19-20); con 3-4 héroes,
 * primero el dado de Éxito elige el papel objetivo (p. 112) y su habilidad es la que se tira: el
 * detalle solo da color.
 *
 * `remembers`: si el suceso le toca a un Elfo con «Memoria de los días antiguos» (con 3-4 héroes, los
 * papeles que ocupa), el dado se tira como en Tierras Fronterizas.
 */
export function journeyEvent(
  rng: Rng,
  region: TorRegion,
  terrain: 'hard' | 'road' | null = null,
  featBonus = 0,
  mode: TorRulesMode = 'solo',
  remembers: boolean | readonly TorJourneyRole[] = false,
): Outcome<JourneyEventResult> {
  const r = new Resolver(rng);
  let role: Exclude<TorJourneyRole, 'guide'> | null = null;
  let targetDie: number | null = null;
  if (mode === 'company') {
    targetDie = r.roll(6, 'tor.journey.target');
    role = eventTargetRole(targetDie);
    r.step('TOR.JOURNEY.TARGET', { die: targetDie, role, skill: JOURNEY_ROLE_SKILL[role] });
  }
  const remembered =
    region !== 'border' &&
    (typeof remembers === 'boolean' ? remembers : role !== null && remembers.includes(role));
  if (remembered) r.step('TOR.VIRTUE', { virtue: 'memory-of-ancient-days', effect: 'border' });
  const { kept: rolled } = rollFeat(
    r,
    REGION_FEAT_MODE[remembered ? 'border' : region],
    'tor.journey',
  );
  const face: FeatFace =
    typeof rolled === 'number' ? (Math.min(10, rolled + featBonus) as FeatFace) : rolled;
  const event = journeyEventFor(face);
  const group = mode !== 'solo';
  r.step('TOR.JOURNEY.EVENT', {
    region,
    face: featKey(face),
    event,
    bonus: featBonus,
    ...(group ? { group: true } : {}),
  });
  const row = r.roll(6, 'tor.journey.detail');
  const data = JOURNEY_EVENT_DATA[event];
  // Con papeles, la habilidad es la del papel y la fila de detalle solo inspira (sin Encuentro Notable).
  const skill = role ? JOURNEY_ROLE_SKILL[role] : (data.details[row - 1] ?? null);
  const skillDiceModifier = terrain === 'road' ? 1 : terrain === 'hard' ? -1 : 0;
  r.step('TOR.JOURNEY.DETAIL', { event, row, skill, fatigue: data.fatigue, skillDiceModifier });
  return r.done({
    group,
    role,
    targetDie,
    region,
    terrain,
    face,
    event,
    row,
    skill,
    noteworthyEncounter: skill === null,
    fatigue: data.fatigue,
    skillDiceModifier,
    featBonus,
    remembered,
  });
}

// ── Ojo de Mordor y Caza (reglas básicas p. 169-172; Strider Mode p. 13-14) ──

/** Umbral de Caza según la región (p. 172). */
export const HUNT_THRESHOLD: Readonly<Record<TorRegion, number>> = {
  border: 18,
  wild: 16,
  dark: 14,
};

export const HUNT_MODIFIERS = [
  'wizard-blessing',
  'discreet',
  'great-renown',
  'enemy-searching',
] as const;
export type HuntModifier = (typeof HUNT_MODIFIERS)[number];

export const HUNT_MODIFIER_VALUE: Readonly<Record<HuntModifier, number>> = {
  'wizard-blessing': 4,
  discreet: 2,
  'great-renown': -2,
  'enemy-searching': -4,
};

export function huntThreshold(region: TorRegion, modifiers: readonly HuntModifier[]): number {
  return [...new Set(modifiers)].reduce(
    (t, m) => t + HUNT_MODIFIER_VALUE[m],
    HUNT_THRESHOLD[region],
  );
}

export interface EyeHero {
  culture: TorCulture;
  valour: number;
  famousItems?: number;
}

/**
 * Conciencia del Ojo inicial. En solitario (Strider p. 13): 0 + cultura (Enano 1, Elfo o Dúnadan
 * 2) + 1 con VALOR 4+ + 1 por objeto famoso. En Compañía (básicas p. 170): la cultura más alta + 1
 * por héroe con VALOR 4+ + 2 por objeto famoso.
 */
export function startingEyeAwareness(heroes: readonly EyeHero[]): number {
  const cultureBase = (c: TorCulture) =>
    c === 'dwarves-of-durins-folk'
      ? 1
      : c === 'elves-of-lindon' || c === 'rangers-of-the-north'
        ? 2
        : 0;
  const famousEach = heroes.length <= 1 ? 1 : 2;
  const base = Math.max(0, ...heroes.map((h) => cultureBase(h.culture)));
  const valour = heroes.filter((h) => h.valour >= 4).length;
  const famous = heroes.reduce((n, h) => n + (h.famousItems ?? 0), 0) * famousEach;
  return base + valour + famous;
}

export const REVELATION_FACES = 12;

export interface RevelationResult {
  face: FeatFace;
}

/** Episodio de Revelación (Strider Mode p. 14): un dado de Proeza. */
export function revelationEpisode(rng: Rng): Outcome<RevelationResult> {
  const r = new Resolver(rng);
  const { kept: face } = rollFeat(r, 'normal', 'tor.revelation');
  r.step('TOR.REVELATION', { face: featKey(face) });
  return r.done({ face });
}

export interface EyeChange {
  from: number;
  to: number;
  threshold: number;
  /** La Conciencia alcanzó el Umbral de Caza: toca un Episodio de Revelación. */
  hunt: boolean;
}

/** Sube o baja la Conciencia del Ojo (mínimo 0) y comprueba el Umbral de Caza. */
export function changeEyeAwareness(
  current: number,
  delta: number,
  threshold: number,
): Outcome<EyeChange> {
  const r = new Resolver({
    die() {
      throw new EngineError('NOT_ALLOWED', 'Cambiar la Conciencia del Ojo no tira dados.');
    },
  });
  const to = Math.max(0, current + delta);
  const hunt = to >= threshold;
  r.step('TOR.EYE', { from: current, to, delta, threshold, hunt });
  return r.done({ from: current, to, threshold, hunt });
}

/** Comparación de caras útil para tests y para la web. */
export const compareFeat = (a: FeatFace, b: FeatFace): number => featRank(a) - featRank(b);
