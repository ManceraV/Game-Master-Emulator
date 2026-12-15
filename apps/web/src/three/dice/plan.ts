/**
 * Qué dados físicos representan las tiradas de un evento (docs/09 §Dados). Puro y sin Three.js:
 * lo usa la capa que va en el paquete principal.
 *
 * El resultado lo decide siempre el servidor (registro firmado); aquí solo se traduce cada tirada
 * a la cara que tiene que quedar arriba.
 */

export interface RollLike {
  sides: number;
  result: number;
  purpose: string;
}

/**
 * Tipo de dado. `feat` y `success` son los de The One Ring; `tens` y `units` son el par de d10
 * de una tirada d100 (decenas 00-90 y unidades 0-9).
 */
export type DieKind =
  'd4' | 'd6' | 'd8' | 'd10' | 'd12' | 'd20' | 'feat' | 'success' | 'tens' | 'units';

/** Número de caras (o de vértices de lectura, en el d4) de cada tipo. */
export const DIE_FACES: Readonly<Record<DieKind, number>> = {
  d4: 4,
  d6: 6,
  d8: 8,
  d10: 10,
  d12: 12,
  d20: 20,
  feat: 12,
  success: 6,
  tens: 10,
  units: 10,
};

/** Etiqueta de cada valor. `eye`, `rune` y `icon` son glifos propios, no texto. */
export function dieLabels(kind: DieKind): readonly string[] {
  const n = DIE_FACES[kind];
  switch (kind) {
    case 'feat':
      return [...Array.from({ length: 10 }, (_, i) => String(i + 1)), 'eye', 'rune'];
    case 'success':
      return ['1', '2', '3', '4', '5', 'icon'];
    case 'tens':
      return Array.from({ length: 10 }, (_, i) => `${i}0`);
    case 'units':
      return Array.from({ length: 10 }, (_, i) => String(i));
    default:
      return Array.from({ length: n }, (_, i) => String(i + 1));
  }
}

export interface PlannedDie {
  kind: DieKind;
  /** Índice en `dieLabels(kind)` de la cara que debe quedar arriba. */
  value: number;
  /** Grupo de la tirada (mismo propósito): da el color del dado y su línea en el pie. */
  group: number;
}

export interface PlannedGroup {
  purpose: string;
  sides: number;
  results: number[];
  /** Si sus dados son los de The One Ring (paleta propia). */
  tor: 'feat' | 'success' | null;
}

export interface DicePlan {
  dice: PlannedDie[];
  groups: PlannedGroup[];
  /** Dados que no caben en la bandeja o sin forma física (p. ej. d3, d7): solo en el pie. */
  hidden: number;
}

/** Más dados no se leen bien en la bandeja (y el móvil lo agradece). */
export const MAX_DICE = 12;

const STANDARD: Readonly<Record<number, DieKind>> = {
  4: 'd4',
  6: 'd6',
  8: 'd8',
  10: 'd10',
  12: 'd12',
  20: 'd20',
};

/** Dados físicos de una tirada. `null` si no hay forma 3D para ese número de caras. */
export function diceFor(roll: RollLike): Omit<PlannedDie, 'group'>[] | null {
  const { sides, result, purpose } = roll;
  if (!Number.isInteger(result) || result < 1 || result > sides) return null;
  if (sides === 100) {
    // Convención de percentiles: 00 + 0 = 100; 00 + 5 = 5.
    return [
      { kind: 'tens', value: Math.floor((result % 100) / 10) },
      { kind: 'units', value: result % 10 },
    ];
  }
  const tor = purpose.startsWith('tor.');
  if (tor && sides === 12) return [{ kind: 'feat', value: result - 1 }];
  if (purpose === 'tor.success' && sides === 6) return [{ kind: 'success', value: result - 1 }];
  const kind = STANDARD[sides];
  return kind ? [{ kind, value: result - 1 }] : null;
}

/** Agrupa las tiradas por propósito, en orden de aparición, y decide qué dados se ven. */
export function planDice(rolls: readonly RollLike[]): DicePlan {
  const groups: PlannedGroup[] = [];
  const groupIndex = new Map<string, number>();
  const dice: PlannedDie[] = [];
  let hidden = 0;
  for (const roll of rolls) {
    const key = `${roll.purpose}|${roll.sides}`;
    let group = groupIndex.get(key);
    if (group === undefined) {
      group = groups.length;
      groupIndex.set(key, group);
      const tor = roll.purpose.startsWith('tor.')
        ? roll.sides === 12
          ? 'feat'
          : roll.purpose === 'tor.success' && roll.sides === 6
            ? 'success'
            : null
        : null;
      groups.push({ purpose: roll.purpose, sides: roll.sides, results: [], tor });
    }
    groups[group]?.results.push(roll.result);
    const physical = diceFor(roll);
    if (!physical) {
      hidden += 1;
      continue;
    }
    for (const die of physical) {
      if (dice.length < MAX_DICE) dice.push({ ...die, group });
      else hidden += 1;
    }
  }
  return { dice, groups, hidden };
}

/** Clave i18n del propósito (`fate.chart` → `fate_chart`); sin traducción se muestra «d100». */
export const purposeKey = (purpose: string): string => purpose.replace(/\./g, '_');
