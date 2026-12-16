/**
 * Borrador del creador de héroes de The One Ring: valores por defecto, cambios que arrastran otros
 * campos (cultura, vocación, recompensa) y qué campos valida cada paso. La hoja y los problemas los
 * calcula el motor (`computeTorSheet`, `validateTorBuild`), igual que el servidor.
 */
import {
  computeTorSheet,
  PROFICIENCY_STEP_COST,
  SKILL_STEP_COST,
  TOR_ARMOUR_DATA,
  TOR_CALLING_DATA,
  TOR_CULTURE_DATA,
  TOR_REWARD_TARGETS,
  TOR_SHIELD_DATA,
  TOR_STANDARD_DATA,
  TOR_WEAPON_DATA,
  TOR_WEAPONS,
  type TorCalling,
  type TorCulture,
  type TorReward,
  type TorRulesMode,
  type TorStandard,
  type TorWeapon,
  validateTorBuild,
} from '@gme/engine';
import type { TorBuildProblem, TorHeroBuild } from '../lib/types.ts';

export const CREATOR_STEPS = [
  'culture',
  'attributes',
  'favoured',
  'combat',
  'features',
  'calling',
  'experience',
  'gear',
  'virtue',
  'identity',
  'review',
] as const;
export type CreatorStep = (typeof CREATOR_STEPS)[number];

/** Campos de la construcción que se eligen en cada paso (para mostrar sus problemas allí). */
const STEP_FIELDS: Readonly<Record<CreatorStep, readonly string[]>> = {
  culture: [],
  attributes: ['attributeRow', 'kingsOfMen'],
  favoured: ['cultureFavoured'],
  combat: ['combatPrimary', 'combatSecondary'],
  features: ['features'],
  calling: ['calling', 'callingFavoured', 'enemyLore'],
  experience: ['experience', 'experienceSkills', 'experienceProficiencies'],
  gear: ['weapons', 'armour', 'shield', 'usefulItems'],
  virtue: ['virtue', 'prowess', 'mastery', 'reward', 'rewardTarget'],
  identity: ['name'],
  review: [],
};

export const problemsForStep = (
  step: CreatorStep,
  problems: readonly TorBuildProblem[],
): TorBuildProblem[] =>
  step === 'review' ? [...problems] : problems.filter((p) => STEP_FIELDS[step].includes(p.field));

export function defaultBuild(culture: TorCulture = 'bardings'): TorHeroBuild {
  const data = TOR_CULTURE_DATA[culture];
  const [primary, other] = data.combatOptions;
  return {
    name: '',
    age: null,
    culture,
    attributeRow: 1,
    kingsOfMen: culture === 'rangers-of-the-north' ? 'strength' : null,
    cultureFavoured: data.favouredOptions[0],
    combatPrimary: primary,
    // La otra competencia de la cultura: así sus armas típicas se pueden usar desde el principio.
    combatSecondary: other,
    features: [],
    calling: 'captain',
    callingFavoured: [],
    enemyLore: null,
    experienceSkills: {},
    experienceProficiencies: {},
    weapons: [],
    armour: null,
    helm: false,
    shield: null,
    virtue: 'confidence',
    prowess: null,
    mastery: null,
    reward: 'keen',
    rewardTarget: 'armour',
  };
}

/** Cambia de cultura: lo que depende de ella vuelve a sus valores por defecto. */
export function withCulture(build: TorHeroBuild, culture: TorCulture): TorHeroBuild {
  if (build.culture === culture) return build;
  const fresh = defaultBuild(culture);
  return {
    ...build,
    culture,
    kingsOfMen: fresh.kingsOfMen ?? null,
    cultureFavoured: fresh.cultureFavoured,
    combatPrimary: fresh.combatPrimary,
    combatSecondary: fresh.combatSecondary,
    features: [],
    experienceSkills: {},
    experienceProficiencies: {},
    weapons: build.weapons.filter((w) => weaponAllowed(culture, w)),
    armour: build.armour && armourAllowed(culture, build.armour) ? build.armour : null,
    helm: build.helm,
    shield: build.shield && shieldAllowed(culture, build.shield) ? build.shield : null,
  };
}

export function withCalling(build: TorHeroBuild, calling: TorCalling): TorHeroBuild {
  if (build.calling === calling) return build;
  return {
    ...build,
    calling,
    callingFavoured: [],
    enemyLore: calling === 'champion' ? (build.enemyLore ?? 'orcs') : null,
  };
}

export type RewardTarget = TorHeroBuild['rewardTarget'];

/** Objetos del héroe que admiten esa Recompensa. */
export function rewardTargets(build: TorHeroBuild, reward: TorReward): RewardTarget[] {
  const kinds = TOR_REWARD_TARGETS[reward];
  const targets: RewardTarget[] = [];
  if (kinds.includes('weapon')) targets.push(...build.weapons);
  if (kinds.includes('armour') && build.armour) targets.push('armour');
  if (kinds.includes('helm') && build.helm) targets.push('helm');
  if (kinds.includes('shield') && build.shield) targets.push('shield');
  return targets;
}

/** Elige la Recompensa y, si el objeto anterior no le vale, el primero que sí. */
export function withReward(build: TorHeroBuild, reward: TorReward): TorHeroBuild {
  const targets = rewardTargets(build, reward);
  const rewardTarget = targets.includes(build.rewardTarget)
    ? build.rewardTarget
    : (targets[0] ?? build.rewardTarget);
  return { ...build, reward, rewardTarget };
}

/** Si el objeto de la Recompensa ya no vale (cambió el equipo), pasa al primero que sí. */
export function withValidRewardTarget(build: TorHeroBuild): TorHeroBuild {
  const targets = rewardTargets(build, build.reward);
  if (targets.length === 0 || targets.includes(build.rewardTarget)) return build;
  return { ...build, rewardTarget: targets[0] ?? build.rewardTarget };
}

const standardRank = (s: TorStandard) => TOR_STANDARD_DATA[s].rank;

export function weaponAllowed(culture: TorCulture, weapon: TorWeapon): boolean {
  const data = TOR_CULTURE_DATA[culture];
  if (data.forbiddenGear.includes(weapon)) return false;
  return !data.allowedWeapons || data.allowedWeapons.includes(weapon);
}

/** `standard`: el nivel de vida del héroe (un heredero hereda el de quien sucede). */
export function armourAllowed(
  culture: TorCulture,
  armour: keyof typeof TOR_ARMOUR_DATA,
  standard: TorStandard = TOR_CULTURE_DATA[culture].standard,
): boolean {
  const min = TOR_ARMOUR_DATA[armour].minimumStandard;
  return !min || standardRank(min) <= standardRank(standard);
}

export function shieldAllowed(
  culture: TorCulture,
  shield: keyof typeof TOR_SHIELD_DATA,
  standard: TorStandard = TOR_CULTURE_DATA[culture].standard,
): boolean {
  const data = TOR_CULTURE_DATA[culture];
  if (data.forbiddenGear.includes(shield)) return false;
  const min = TOR_SHIELD_DATA[shield].minimumStandard;
  return !min || standardRank(min) <= standardRank(standard);
}

/** Armas que la cultura permite, en el orden del libro. */
export const weaponsFor = (culture: TorCulture): TorWeapon[] =>
  TOR_WEAPONS.filter((w) => weaponAllowed(culture, w));

export const weaponProficiency = (weapon: TorWeapon) => TOR_WEAPON_DATA[weapon].proficiency;

/** Coste del siguiente rango (o `null` si ya está en el máximo de creación). */
export function nextSkillCost(rank: number): number | null {
  return SKILL_STEP_COST[rank] ?? null;
}
export function nextProficiencyCost(rank: number): number | null {
  return PROFICIENCY_STEP_COST[rank] ?? null;
}

export function evaluate(build: TorHeroBuild, mode: TorRulesMode) {
  return { sheet: computeTorSheet(build, mode), problems: validateTorBuild(build, mode) };
}

export const callingData = (calling: TorCalling) => TOR_CALLING_DATA[calling];
