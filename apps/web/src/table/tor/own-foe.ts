/**
 * Adversario propio de The One Ring (docs/07 §9): el borrador del formulario, cómo copiar los números
 * de uno del libro y cómo pasarlos a las estadísticas que entiende el motor. Puro, sin React.
 */
import { type Locale, torName } from '@gme/content';
import {
  adversaryStats,
  TOR_FOE_ATTACKS,
  type TorAdversary,
  type TorCulture,
  type TorFellAbility,
  type TorFoeAttack,
  type TorFoeFamily,
  type TorFoePool,
  type TorFoeSpecial,
  type TorFoeStats,
} from '@gme/engine';

/** Ataques que admite un adversario (los mismos que la API). */
export const MAX_OWN_ATTACKS = 4;

/** Límites de cada número, los mismos que comprueba la API. */
export const FOE_LIMITS = {
  attributeLevel: [1, 20],
  endurance: [1, 200],
  might: [1, 5],
  poolMax: [0, 20],
  parry: [0, 10],
  armour: [0, 10],
  fearPoints: [0, 10],
  rating: [0, 10],
  damage: [0, 20],
  injury: [0, 30],
} as const satisfies Record<string, readonly [number, number]>;
export type FoeNumber = keyof typeof FOE_LIMITS;

export interface OwnAttackDraft {
  name: string;
  rating: string;
  damage: string;
  injury: string;
  ranged: boolean;
  specials: readonly TorFoeSpecial[];
}

/** Lo que hay en el formulario: los números, como texto, mientras se escriben. */
export interface OwnFoeDraft {
  name: string;
  count: number;
  family: TorFoeFamily | '';
  large: boolean;
  pool: TorFoePool;
  attributeLevel: string;
  endurance: string;
  might: string;
  poolMax: string;
  parry: string;
  armour: string;
  fearPoints: string;
  attacks: readonly OwnAttackDraft[];
  abilities: readonly TorFellAbility[];
  hatred: TorCulture | '';
  /** Guardarlo en la Compañía para otros combates. */
  keep: boolean;
}

export const newAttack = (): OwnAttackDraft => ({
  name: '',
  rating: '2',
  damage: '3',
  injury: '14',
  ranged: false,
  specials: [],
});

/** Un adversario corriente, para partir de algo que ya se pueda jugar. */
export const newOwnFoe = (): OwnFoeDraft => ({
  name: '',
  count: 1,
  family: '',
  large: false,
  pool: 'hate',
  attributeLevel: '3',
  endurance: '12',
  might: '1',
  poolMax: '3',
  parry: '0',
  armour: '1',
  fearPoints: '3',
  attacks: [newAttack()],
  abilities: [],
  hatred: '',
  keep: false,
});

/** Copia los números de un adversario del libro; el nombre y cuántos son no se tocan. */
export const copyAdversary = (
  draft: OwnFoeDraft,
  adversary: TorAdversary,
  locale: Locale,
): OwnFoeDraft => withStats(draft, adversaryStats(adversary), locale);

/** Uno guardado en la Compañía, listo para pelear o para retocarlo. */
export const savedFoeDraft = (
  saved: { name: string; stats: TorFoeStats },
  locale: Locale,
): OwnFoeDraft => withStats({ ...newOwnFoe(), name: saved.name }, saved.stats, locale);

function withStats(draft: OwnFoeDraft, s: TorFoeStats, locale: Locale): OwnFoeDraft {
  return {
    ...draft,
    family: s.family ?? '',
    large: s.size === 'large',
    pool: s.pool,
    attributeLevel: String(s.attributeLevel),
    endurance: String(s.endurance),
    might: String(s.might),
    poolMax: String(s.poolMax),
    parry: String(s.parry),
    armour: String(s.armour),
    fearPoints: String(s.fearPoints),
    attacks: s.attacks.map((a) => ({
      name: torName('foeAttacks', a.id, locale),
      rating: String(a.rating),
      damage: String(a.damage),
      injury: String(a.injury),
      ranged: a.ranged,
      specials: a.specials,
    })),
    // «Odio a un pueblo» se elige aparte, con su pueblo.
    abilities: s.abilities.filter((a) => a !== 'hatred'),
    hatred: s.hatred ?? '',
  };
}

/** Un número escrito a mano, dentro de sus límites (vacío o raro: el mínimo). */
export function foeNumber(field: FoeNumber, text: string): number {
  const [min, max] = FOE_LIMITS[field];
  return Math.min(max, Math.max(min, Math.round(Number(text) || 0)));
}

/** El id del libro si el ataque se llama como uno de los suyos (así se traduce); si no, su nombre. */
function attackId(name: string, locale: Locale): string {
  const text = name.trim();
  return (
    TOR_FOE_ATTACKS.find(
      (id) => torName('foeAttacks', id, locale).toLowerCase() === text.toLowerCase(),
    ) ?? text
  );
}

export type OwnFoeProblem = 'name' | 'attackName' | 'hatred';

/** Qué falta para poder usarlo, o `null`. */
export function ownFoeProblem(draft: OwnFoeDraft): OwnFoeProblem | null {
  if (draft.name.trim() === '') return 'name';
  if (draft.attacks.length === 0 || draft.attacks.some((a) => a.name.trim() === '')) {
    return 'attackName';
  }
  if (draft.abilities.includes('hatred-all') && draft.hatred === '') return 'hatred';
  return null;
}

/** Las estadísticas que se mandan a la API. */
export function ownFoeStats(draft: OwnFoeDraft, locale: Locale): TorFoeStats {
  return {
    attributeLevel: foeNumber('attributeLevel', draft.attributeLevel),
    endurance: foeNumber('endurance', draft.endurance),
    might: foeNumber('might', draft.might),
    pool: draft.pool,
    poolMax: foeNumber('poolMax', draft.poolMax),
    parry: foeNumber('parry', draft.parry),
    armour: foeNumber('armour', draft.armour),
    attacks: draft.attacks.map((a): TorFoeAttack => ({
      id: attackId(a.name, locale),
      rating: foeNumber('rating', a.rating),
      damage: foeNumber('damage', a.damage),
      injury: foeNumber('injury', a.injury),
      specials: [...a.specials],
      ranged: a.ranged,
    })),
    abilities: [...draft.abilities],
    family: draft.family === '' ? null : draft.family,
    size: draft.large ? 'large' : 'normal',
    fearPoints: draft.abilities.includes('strike-fear')
      ? foeNumber('fearPoints', draft.fearPoints)
      : 0,
    hatred: draft.hatred === '' ? null : draft.hatred,
  };
}
