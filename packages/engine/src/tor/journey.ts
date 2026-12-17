/**
 * La marcha de un viaje (reglas básicas p. 109-111; Strider Mode p. 16-17): el camino se cuenta en
 * hexágonos de 10 millas, cada Tirada de Marcha (VIAJAR) dice cuántos se avanzan hasta el próximo
 * suceso, y un viaje de más de 20 hexágonos se parte en etapas. Aquí solo hay cuentas: la ruta
 * sobre el mapa sale de @gme/content y el suceso de cada parada, de `journeyEvent` (strider.ts).
 * Con 3-4 héroes, además, cada uno ocupa un papel de viaje (p. 109).
 */
import type { TorSkill } from './data.ts';

/** Primavera y verano, u otoño e invierno: con mal tiempo una marcha fallida avanza menos. */
export const TOR_SEASONS = ['summer', 'winter'] as const;
export type TorSeason = (typeof TOR_SEASONS)[number];

/** Terreno de cada hexágono: el camino da (1d) al suceso; el difícil lo quita y alarga el día. */
export const TOR_HEX_TERRAINS = ['road', 'open', 'hard'] as const;
export type TorHexTerrain = (typeof TOR_HEX_TERRAINS)[number];

/** Una etapa no pasa de 20 hexágonos (p. 109). */
export const JOURNEY_LEG_HEXES = 20;
/** Un viaje no pasa de 200 hexágonos: cruzar Eriador entero son unos 80. */
export const JOURNEY_MAX_HEXES = 200;

/** Hexágonos que avanza una Tirada de Marcha: fallo 2 (1 en otoño o invierno); éxito 3 + iconos. */
export function marchAdvance(roll: { success: boolean; icons: number }, season: TorSeason): number {
  if (roll.success) return 3 + Math.max(0, roll.icons);
  return season === 'summer' ? 2 : 1;
}

/**
 * Dónde acaba cada etapa (hexágono acumulado; el último es el total). Si el viaje pasa de 20
 * hexágonos se reparte en etapas parecidas y, si puede, cada corte cae en un lugar del camino
 * (`places`: hexágono de cada lugar), a no más de 4 hexágonos del reparto justo.
 */
export function journeyLegs(hexes: number, places: readonly number[] = []): number[] {
  if (hexes <= 0) return [];
  const count = Math.ceil(hexes / JOURNEY_LEG_HEXES);
  const ends: number[] = [];
  let start = 0;
  for (let k = 1; k < count; k++) {
    const left = count - k;
    const ideal = start + (hexes - start) / (left + 1);
    const fits = (end: number) =>
      end > start && end - start <= JOURNEY_LEG_HEXES && hexes - end <= JOURNEY_LEG_HEXES * left;
    let end = Math.round(ideal);
    let best = Infinity;
    for (const place of places) {
      const gap = Math.abs(place - ideal);
      if (fits(place) && gap <= 4 && gap < best) {
        best = gap;
        end = place;
      }
    }
    if (!fits(end)) end = Math.min(start + JOURNEY_LEG_HEXES, Math.ceil(ideal));
    ends.push(end);
    start = end;
  }
  ends.push(hexes);
  return ends;
}

/**
 * Zona Peligrosa del camino (p. 111): bosque espeso, paso de montaña, pantano… La Compañía se para
 * al entrar y no sale hasta vivir tantos sucesos como su Peligro.
 */
export interface TorPerilousArea {
  name: string;
  /** Primer y último hexágono del camino que ocupa. */
  from: number;
  to: number;
  /** Peligro: cuántos sucesos hay que vivir antes de salir. */
  rating: number;
  /** Los que faltan. */
  left: number;
}

/** El Peligro de una zona; el mapa del libro usa valores bajos. */
export const TOR_MAX_PERIL = 6;

/** La Zona Peligrosa donde está la Compañía, si está en una. */
export function perilAt(
  perils: readonly TorPerilousArea[],
  hex: number,
): TorPerilousArea | undefined {
  return perils.find((p) => p.from <= hex && hex <= p.to);
}

/** La zona de la que aún no se puede salir: quedan sucesos por vivir. */
export function holdingPeril(
  perils: readonly TorPerilousArea[],
  hex: number,
): TorPerilousArea | undefined {
  const area = perilAt(perils, hex);
  return area && area.left > 0 ? area : undefined;
}

/** Cuenta un suceso vivido en la zona donde está la Compañía. */
export function countPerilEvent(
  perils: readonly TorPerilousArea[],
  hex: number,
): TorPerilousArea[] {
  const area = holdingPeril(perils, hex);
  return perils.map((p) => (p === area ? { ...p, left: p.left - 1 } : p));
}

/**
 * Días que cuesta recorrer los hexágonos `from`..`to`: uno por hexágono y otro más si es difícil. Si
 * toda la Compañía va a caballo, la mitad (p. 111), salvo en las Zonas Peligrosas: son bosque
 * espeso, pasos de montaña o pantano, terreno difícil por el que no se puede cabalgar. En marcha
 * forzada, medio día por hexágono (el día de más del terreno difícil no cambia). Puede salir medio
 * día.
 */
export function journeyDays(
  terrain: readonly TorHexTerrain[],
  from: number,
  to: number,
  {
    mounted = false,
    forced = false,
    perils = [],
  }: { mounted?: boolean; forced?: boolean; perils?: readonly TorPerilousArea[] } = {},
): number {
  let days = 0;
  for (let hex = from + 1; hex <= to; hex++) {
    const ground = terrain[hex - 1] ?? 'open';
    const inPeril = ground !== 'road' && perilAt(perils, hex) !== undefined;
    const extra = ground === 'hard' || inPeril ? 1 : 0;
    if (forced) days += 0.5 + extra;
    else days += mounted && !inPeril ? (1 + extra) / 2 : 1 + extra;
  }
  return days;
}

export interface MarchState {
  hexes: number;
  progress: number;
  legs: readonly number[];
  terrain: readonly TorHexTerrain[];
  season: TorSeason;
  /** Toda la Compañía va a caballo. */
  mounted?: boolean;
  /** Marcha forzada (p. 111): la mitad de días, a 1 de Fatiga por día. A pie. */
  forced?: boolean;
  /** Días de viaje hasta ahora (redondeados hacia arriba) y si el último fue solo medio. */
  days?: number;
  halfDay?: boolean;
  perils?: readonly TorPerilousArea[];
}

export interface MarchStep {
  /** Lo que da la tirada (aunque sobre camino). */
  advance: number;
  from: number;
  to: number;
  /** Fin de la etapa en curso. */
  legEnd: number;
  /** La tirada llega al final de la etapa: no hay suceso, toca la Fatiga de la llegada. */
  arrived: boolean;
  /** Y era la última etapa: el viaje termina. */
  finished: boolean;
  /** Días enteros que suma este tramo (a caballo, medio día puede quedar para el siguiente). */
  days: number;
  halfDay: boolean;
  /** Zona Peligrosa en la que se entra: ahí se para la Compañía. */
  peril: TorPerilousArea | null;
  /** Fatiga que gana cada héroe en este tramo: 1 por día de marcha forzada. */
  fatigue: number;
}

/**
 * Aplica una Tirada de Marcha: si el avance llega al final de la etapa, se llega (p. 111). Una Zona
 * Peligrosa por el camino detiene a la Compañía en su primer hexágono; al salir de ella, la marcha
 * se cuenta desde el primer hexágono de fuera.
 */
export function marchStep(state: MarchState, roll: { success: boolean; icons: number }): MarchStep {
  const perils = state.perils ?? [];
  const advance = marchAdvance(roll, state.season);
  const legEnd = state.legs.find((end) => end > state.progress) ?? state.hexes;
  const leaving = perilAt(perils, state.progress);
  const start = leaving ? Math.min(leaving.to + 1, legEnd) : state.progress;
  const reach = Math.min(start + advance, legEnd);
  const peril =
    perils
      .filter((p) => p.left > 0 && p.from > state.progress && p.from <= reach && p.from < legEnd)
      .sort((x, y) => x.from - y.from)[0] ?? null;
  const to = peril ? peril.from : reach;
  const arrived = to >= legEnd;
  const before = (state.days ?? 0) - (state.halfDay ? 0.5 : 0);
  const forced = state.forced ?? false;
  const mounted = (state.mounted ?? false) && !forced;
  const after =
    before + journeyDays(state.terrain, state.progress, to, { mounted, forced, perils });
  const days = Math.ceil(after) - Math.ceil(before);
  return {
    advance,
    from: state.progress,
    to,
    legEnd,
    arrived,
    finished: arrived && legEnd >= state.hexes,
    days,
    halfDay: !Number.isInteger(after),
    peril,
    fatigue: forced ? days : 0,
  };
}

/** Terreno del hexágono donde está la Compañía (el siguiente, si aún no ha salido). */
export function terrainAt(
  terrain: readonly TorHexTerrain[],
  progress: number,
  perils: readonly TorPerilousArea[] = [],
): TorHexTerrain {
  const here = terrain[Math.max(0, progress - 1)] ?? 'open';
  // Una Zona Peligrosa es terreno difícil de cruzar, salvo que el camino la atraviese.
  return here === 'open' && perilAt(perils, progress) ? 'hard' : here;
}

// ── Papeles de viaje (reglas básicas p. 109 y 112; Strider Mode p. 16 y 19-20) ──

/**
 * Guía, Cazador, Vigía y Explorador. Solo se usan con 3-4 héroes: en solitario o en pareja el
 * suceso va directo a una habilidad (Strider Mode p. 16 y 19).
 */
export const TOR_JOURNEY_ROLES = ['guide', 'hunter', 'lookout', 'scout'] as const;
export type TorJourneyRole = (typeof TOR_JOURNEY_ROLES)[number];
export type TorJourneyRoles = Record<TorJourneyRole, string[]>;

/** Habilidad de cada papel: el Guía tira la Marcha (VIAJAR); los demás, la de su suceso. */
export const JOURNEY_ROLE_SKILL: Readonly<Record<TorJourneyRole, TorSkill>> = {
  guide: 'travel',
  hunter: 'hunting',
  lookout: 'awareness',
  scout: 'explore',
};

/** A quién le toca el suceso según el dado de Éxito (p. 112): 1-2 Exploradores, 3-4 Vigías, 5-6 Cazadores. */
export function eventTargetRole(die: number): Exclude<TorJourneyRole, 'guide'> {
  return die <= 2 ? 'scout' : die <= 4 ? 'lookout' : 'hunter';
}

/**
 * Qué falla en un reparto de papeles: un héroe que no está en la Compañía, no haber un único Guía,
 * un papel sin nadie o un héroe sin papel. `null` si vale.
 */
export type JourneyRolesProblem = 'unknown' | 'guide' | 'uncovered' | 'idle';

export function journeyRolesProblem(
  roles: TorJourneyRoles,
  heroIds: readonly string[],
): JourneyRolesProblem | null {
  const held = TOR_JOURNEY_ROLES.flatMap((role) => roles[role]);
  if (held.some((id) => !heroIds.includes(id))) return 'unknown';
  if (roles.guide.length !== 1) return 'guide';
  if (TOR_JOURNEY_ROLES.some((role) => roles[role].length === 0)) return 'uncovered';
  if (heroIds.some((id) => !held.includes(id))) return 'idle';
  return null;
}

/**
 * Reparto propuesto: cada papel a un héroe, todos con al menos uno, y la mayor suma de rangos en
 * las habilidades de sus papeles. A igualdad se queda el primer reparto que encuentra, así que la
 * propuesta es siempre la misma para la misma Compañía.
 */
export function suggestJourneyRoles(
  heroes: readonly { id: string; skills: Partial<Record<TorSkill, number>> }[],
): TorJourneyRoles {
  const roles: TorJourneyRoles = { guide: [], hunter: [], lookout: [], scout: [] };
  const n = heroes.length;
  if (n === 0) return roles;
  const slots = TOR_JOURNEY_ROLES.length;
  let best: number[] = [];
  let bestScore = -1;
  // Cada reparto es un número en base n: la cifra i dice quién ocupa el papel i (como mucho 4⁴).
  for (let code = 0; code < n ** slots; code += 1) {
    const pick = TOR_JOURNEY_ROLES.map((_, i) => Math.floor(code / n ** i) % n);
    if (n <= slots && new Set(pick).size < n) continue;
    const score = pick.reduce(
      (sum, hero, i) =>
        sum + (heroes[hero]?.skills[JOURNEY_ROLE_SKILL[TOR_JOURNEY_ROLES[i] ?? 'guide']] ?? 0),
      0,
    );
    if (score > bestScore) {
      bestScore = score;
      best = pick;
    }
  }
  best.forEach((hero, i) => {
    const role = TOR_JOURNEY_ROLES[i];
    const id = heroes[hero]?.id;
    if (role && id) roles[role].push(id);
  });
  return roles;
}
