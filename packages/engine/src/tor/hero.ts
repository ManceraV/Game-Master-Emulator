/**
 * Creación de héroes de The One Ring 2e (reglas básicas p. 28-51): validación de las elecciones del
 * jugador y cálculo de la hoja (NO, Aguante, Esperanza, Parada, Carga, habilidades…).
 * Funciones puras: las usan la API (que valida) y la web (que muestra el resultado mientras se elige).
 */
import {
  TOR_ARMOUR_DATA,
  TOR_CALLING_DATA,
  TOR_CULTURE_DATA,
  TOR_GENERAL_VIRTUES,
  TOR_HELM,
  TOR_PROFICIENCIES,
  TOR_REWARD_TARGETS,
  TOR_SHIELD_DATA,
  TOR_SKILL_ATTRIBUTE,
  TOR_SKILLS,
  TOR_STANDARD_DATA,
  TOR_WEAPON_DATA,
  type TorArmour,
  type TorAttribute,
  type TorCalling,
  type TorCulture,
  type TorEnemyType,
  type TorFeature,
  type TorGeneralVirtue,
  type TorProficiency,
  type TorReward,
  type TorShield,
  type TorSkill,
  type TorStandard,
  type TorVirtue,
  type TorWeapon,
} from './data.ts';

/** Coste de cada paso de habilidad con Experiencia previa (p. 46): 0→1 … 3→4. */
export const SKILL_STEP_COST = [1, 2, 3, 5] as const;
/** Coste de cada paso de competencia de combate (p. 46): 0→1 … 2→3. */
export const PROFICIENCY_STEP_COST = [2, 4, 6] as const;
export const MAX_CREATION_SKILL = 4;
export const MAX_CREATION_PROFICIENCY = 3;

/**
 * Reglas según el tamaño de la Compañía (content-private/tor/spec/company-gmless-proposal.md §1):
 * en solitario o en pareja se usa Strider Mode (NO 18 − atributo, 15 puntos de Experiencia previa,
 * Comunidad 3 + bonos, rasgo «Andariego»); con 3-4 héroes, las reglas básicas.
 */
export type TorRulesMode = 'solo' | 'pair' | 'company';

export interface TorModeRules {
  tnBase: number;
  experience: number;
  /** Comunidad base fija (3) o `null` = un punto por héroe. */
  fellowshipBase: number | null;
  /** Rasgo «Andariego»: Inspirado en las tiradas de habilidad mientras viaja. */
  strider: boolean;
  /** Cada héroe elige un Foco de Comunidad (otro héroe): desde 2 héroes; en solitario no hay (Strider p. 5). */
  fellowshipFocus: boolean;
}

export const TOR_MODE_RULES: Readonly<Record<TorRulesMode, TorModeRules>> = {
  solo: { tnBase: 18, experience: 15, fellowshipBase: 3, strider: true, fellowshipFocus: false },
  pair: { tnBase: 18, experience: 15, fellowshipBase: 3, strider: true, fellowshipFocus: true },
  company: {
    tnBase: 20,
    experience: 10,
    fellowshipBase: null,
    strider: false,
    fellowshipFocus: true,
  },
};

export const MAX_COMPANY_HEROES = 4;

export const torModeFor = (heroes: number): TorRulesMode =>
  heroes <= 1 ? 'solo' : heroes === 2 ? 'pair' : 'company';

/** Experiencia previa: 15 puntos en solitario o pareja (Strider Mode p. 4); 10 en Compañía. */
export const previousExperienceBudget = (heroesInCompany: number): number =>
  TOR_MODE_RULES[torModeFor(heroesInCompany)].experience;

export type TorRewardTarget = 'armour' | 'helm' | 'shield' | TorWeapon;

/** Lo que elige el jugador. El resto de la hoja se calcula. */
export interface TorHeroBuild {
  name: string;
  age?: number | null | undefined;
  culture: TorCulture;
  /** Fila 1-6 de la tabla de atributos de la cultura (elegida o tirada con un dado de Éxito). */
  attributeRow: number;
  /** Solo Montaraces (Reyes de los Hombres): +1 a este atributo. */
  kingsOfMen?: TorAttribute | null | undefined;
  /** Una de las dos habilidades subrayadas de la cultura. */
  cultureFavoured: TorSkill;
  /** Competencia a rango 2 (de las dos de la cultura) y otra distinta a rango 1. */
  combatPrimary: TorProficiency;
  combatSecondary: TorProficiency;
  /** Dos de los ocho rasgos de la cultura. */
  features: readonly TorFeature[];
  calling: TorCalling;
  /** Dos de las tres habilidades de la vocación. */
  callingFavoured: readonly TorSkill[];
  /** Campeón: tipo de enemigo de su «Conocimiento del enemigo». */
  enemyLore?: TorEnemyType | null | undefined;
  /** Rangos comprados con Experiencia previa (incrementos sobre la base). */
  experienceSkills: Partial<Record<TorSkill, number>>;
  experienceProficiencies: Partial<Record<TorProficiency, number>>;
  weapons: readonly TorWeapon[];
  armour: TorArmour | null;
  helm: boolean;
  shield: TorShield | null;
  virtue: TorGeneralVirtue;
  /** Destreza: atributo cuyo NO baja 1. Maestría: dos habilidades más Favorecidas. */
  prowess?: TorAttribute | null | undefined;
  mastery?: readonly TorSkill[] | null | undefined;
  reward: TorReward;
  rewardTarget: TorRewardTarget;
  /** Objetos útiles (tantos como permita el nivel de vida), cada uno ligado a una habilidad. */
  usefulItems?: readonly { name: string; skill: TorSkill }[] | undefined;
  /** Solo si es el heredero de un héroe retirado (reglas básicas p. 57). */
  heir?: TorHeirOrigin | null | undefined;
  /** Solo los héroes pregenerados de un libro: lo que trae su hoja y la creación no permite. */
  fromBook?: TorBookSheet | null | undefined;
}

/**
 * Lo que la hoja de un héroe pregenerado trae de más (D35): el libro a veces lo construye con más
 * Experiencia previa o con otra habilidad Favorecida. Solo lo pone la biblioteca.
 */
export interface TorBookSheet {
  /** Experiencia previa que gastó el libro, si pasa de la del modo de juego. */
  experience?: number | undefined;
  /** Habilidades Favorecidas que marca su hoja, además de las de cultura y vocación. */
  favoured?: readonly TorSkill[] | undefined;
}

/** De dónde viene un heredero: cambia el presupuesto, el nivel de vida y una habilidad Favorecida. */
export interface TorHeirOrigin {
  /** Nombre del héroe al que sucede. */
  parentName: string;
  /** Habilidad Favorecida del héroe retirado que el heredero recibe como Favorecida extra. */
  heritage: TorSkill;
  /** Nivel de vida del héroe retirado (en lugar del de la cultura). */
  standard: TorStandard;
  /** Reserva de Experiencia previa que juntó el héroe retirado (en lugar de 10 o 15 puntos). */
  budget: number;
}

// ── Avance (Fase de Comunidad, reglas básicas p. 118-123) ─────────────────

/** Virtud elegida: la de creación o una ganada al subir SABIDURÍA. */
export interface TorVirtueChoice {
  virtue: TorVirtue;
  /** Destreza: atributo cuyo NO baja 1. */
  prowess?: TorAttribute | null | undefined;
  /** Maestría: dos habilidades que pasan a ser Favorecidas. */
  mastery?: readonly TorSkill[] | null | undefined;
}

/** Recompensa sobre una pieza de equipo: la de creación o una ganada al subir VALOR. */
export interface TorRewardChoice {
  reward: TorReward;
  target: TorRewardTarget;
}

/** Heredero designado con la empresa «Criar un heredero» y su reserva de Experiencia previa. */
export interface TorHeir {
  name: string;
  reserve: number;
}

/** Lo que el héroe ha ganado después de crearlo. Se suma a la construcción al calcular la hoja. */
export interface TorAdvancement {
  /** Rangos de habilidad comprados con puntos de Habilidad. */
  skills: Partial<Record<TorSkill, number>>;
  /** Rangos de competencia comprados con puntos de Aventura. */
  proficiencies: Partial<Record<TorProficiency, number>>;
  virtues: readonly TorVirtueChoice[];
  rewards: readonly TorRewardChoice[];
  /** Rasgos distintivos cambiados con «Contar una historia», en orden. */
  featureSwaps: readonly { from: TorFeature; to: TorFeature }[];
  heir: TorHeir | null;
  /** «Alto destino» cumplido: sobrevivió a la Herida que lo mataba (+2 a la Esperanza máxima). */
  highDestiny?: boolean | undefined;
}

export const EMPTY_ADVANCEMENT: TorAdvancement = {
  skills: {},
  proficiencies: {},
  virtues: [],
  rewards: [],
  featureSwaps: [],
  heir: null,
};

/** Todas las Virtudes del héroe: la de creación y las ganadas. */
export function heroVirtues(
  build: TorHeroBuild,
  advancement: TorAdvancement = EMPTY_ADVANCEMENT,
): TorVirtueChoice[] {
  return [
    { virtue: build.virtue, prowess: build.prowess ?? null, mastery: build.mastery ?? null },
    ...advancement.virtues,
  ];
}

/** Todas las Recompensas del héroe: la de creación y las ganadas. */
export function heroRewards(
  build: TorHeroBuild,
  advancement: TorAdvancement = EMPTY_ADVANCEMENT,
): TorRewardChoice[] {
  return [{ reward: build.reward, target: build.rewardTarget }, ...advancement.rewards];
}

/** Tipo de pieza a la que se aplica una Recompensa. */
export const rewardTargetKind = (
  target: TorRewardTarget,
): 'weapon' | 'armour' | 'helm' | 'shield' =>
  target === 'armour' || target === 'helm' || target === 'shield' ? target : 'weapon';

/** Si el héroe lleva la pieza de equipo. */
export function ownsGear(build: TorHeroBuild, target: TorRewardTarget): boolean {
  if (target === 'armour') return build.armour !== null;
  if (target === 'helm') return build.helm;
  if (target === 'shield') return build.shield !== null;
  return build.weapons.includes(target);
}

/** Recompensas de una pieza que el héroe lleva (cada una, como mucho una vez por pieza). */
export function gearRewards(
  build: TorHeroBuild,
  advancement: TorAdvancement,
  target: TorRewardTarget,
): TorReward[] {
  if (!ownsGear(build, target)) return [];
  return [
    ...new Set(
      heroRewards(build, advancement)
        .filter((r) => r.target === target)
        .map((r) => r.reward),
    ),
  ];
}

/** Virtudes culturales que suben la Esperanza máxima en 1 (Espíritu indomable, ¡Elbereth!, Poni de Bree). */
const HOPE_VIRTUES: readonly TorVirtue[] = [
  'untameable-spirit',
  'elbereth-gilthoniel',
  'bree-pony',
];

export interface TorBuildProblem {
  /** Campo de la construcción al que se refiere (para resaltarlo en la web). */
  field: string;
  /** Código estable; @gme/content lo traduce. */
  code: string;
  params?: Record<string, string | number>;
}

export interface TorSkillLine {
  rank: number;
  favoured: boolean;
}

export interface TorSheet {
  mode: TorRulesMode;
  attributes: Record<TorAttribute, number>;
  /** Número Objetivo de cada atributo: 20 (o 18) − atributo; Destreza −1. */
  tn: Record<TorAttribute, number>;
  maxEndurance: number;
  maxHope: number;
  parry: number;
  shieldParry: number;
  /** Dados de Protección: armadura + 1 con yelmo. */
  protection: number;
  load: number;
  skills: Record<TorSkill, TorSkillLine>;
  proficiencies: Record<TorProficiency, number>;
  features: TorFeature[];
  standard: TorStandard;
  treasure: number;
  usefulItemSlots: number;
  mountVigour: number | null;
  valour: number;
  wisdom: number;
  /** Tiradas siempre Favorecidas por la Bendición cultural. */
  favouredRolls: ('valour' | 'wisdom')[];
  /** Rasgo «Andariego» de Strider Mode (solo y pareja). */
  strider: boolean;
  blessing: string;
  shadowPath: string;
  experienceSpent: number;
  experienceBudget: number;
  eyeAwarenessBase: number;
}

function stepsCost(from: number, increment: number, costs: readonly number[]): number | null {
  let total = 0;
  for (let rank = from; rank < from + increment; rank += 1) {
    const cost = costs[rank];
    if (cost === undefined) return null;
    total += cost;
  }
  return total;
}

const STANDARD_RANK = (s: TorStandard) => TOR_STANDARD_DATA[s].rank;

/** Rangos de competencia antes de la Experiencia previa. */
function baseProficiencies(build: TorHeroBuild): Record<TorProficiency, number> {
  const ranks = Object.fromEntries(TOR_PROFICIENCIES.map((p) => [p, 0])) as Record<
    TorProficiency,
    number
  >;
  ranks[build.combatSecondary] = 1;
  ranks[build.combatPrimary] = 2;
  return ranks;
}

/** Experiencia previa que puede gastar: la reserva del heredero, la del libro si es más, o la del modo. */
function experienceBudget(build: TorHeroBuild, mode: TorRulesMode): number {
  return (
    build.heir?.budget ?? Math.max(TOR_MODE_RULES[mode].experience, build.fromBook?.experience ?? 0)
  );
}

/** Todos los problemas de una construcción (vacío = válida). */
export function validateTorBuild(
  build: TorHeroBuild,
  mode: TorRulesMode = 'company',
): TorBuildProblem[] {
  const budget = experienceBudget(build, mode);
  const problems: TorBuildProblem[] = [];
  const add = (field: string, code: string, params?: Record<string, string | number>) => {
    problems.push(params ? { field, code, params } : { field, code });
  };
  const culture = TOR_CULTURE_DATA[build.culture];
  if (!build.name.trim()) add('name', 'nameRequired');
  if (!Number.isInteger(build.attributeRow) || build.attributeRow < 1 || build.attributeRow > 6) {
    add('attributeRow', 'attributeRowRange');
  }
  if (build.culture === 'rangers-of-the-north' && !build.kingsOfMen) {
    add('kingsOfMen', 'kingsOfMenRequired');
  }
  if (build.culture !== 'rangers-of-the-north' && build.kingsOfMen) {
    add('kingsOfMen', 'kingsOfMenNotAllowed');
  }
  if (!culture.favouredOptions.includes(build.cultureFavoured)) {
    add('cultureFavoured', 'cultureFavouredOption');
  }
  if (!culture.combatOptions.includes(build.combatPrimary)) {
    add('combatPrimary', 'combatPrimaryOption');
  }
  if (build.combatSecondary === build.combatPrimary) {
    add('combatSecondary', 'combatSecondaryDiffers');
  }
  const features = new Set(build.features);
  if (build.features.length !== 2 || features.size !== 2) add('features', 'featuresCount');
  for (const f of build.features) {
    if (!culture.features.includes(f)) add('features', 'featureNotInCulture', { feature: f });
  }

  const calling = TOR_CALLING_DATA[build.calling];
  const callingFavoured = new Set(build.callingFavoured);
  if (build.callingFavoured.length !== 2 || callingFavoured.size !== 2) {
    add('callingFavoured', 'callingFavouredCount');
  }
  for (const s of build.callingFavoured) {
    if (!calling.favouredOptions.includes(s)) {
      add('callingFavoured', 'callingFavouredOption', { skill: s });
    }
  }
  if (build.calling === 'champion' && !build.enemyLore) add('enemyLore', 'enemyLoreRequired');

  // Experiencia previa (p. 46).
  let spent = 0;
  for (const [skill, increment] of Object.entries(build.experienceSkills) as [TorSkill, number][]) {
    if (!Number.isInteger(increment) || increment < 0) {
      add('experienceSkills', 'experienceNegative', { skill });
      continue;
    }
    const from = culture.skills[skill];
    const cost = stepsCost(from, increment, SKILL_STEP_COST);
    if (cost === null || from + increment > MAX_CREATION_SKILL) {
      add('experienceSkills', 'experienceSkillMax', { skill, max: MAX_CREATION_SKILL });
    } else spent += cost;
  }
  const baseProf = baseProficiencies(build);
  for (const [prof, increment] of Object.entries(build.experienceProficiencies) as [
    TorProficiency,
    number,
  ][]) {
    if (!Number.isInteger(increment) || increment < 0) {
      add('experienceProficiencies', 'experienceNegative', { proficiency: prof });
      continue;
    }
    const cost = stepsCost(baseProf[prof], increment, PROFICIENCY_STEP_COST);
    if (cost === null || baseProf[prof] + increment > MAX_CREATION_PROFICIENCY) {
      add('experienceProficiencies', 'experienceProficiencyMax', {
        proficiency: prof,
        max: MAX_CREATION_PROFICIENCY,
      });
    } else spent += cost;
  }
  if (spent > budget) add('experience', 'experienceOverBudget', { spent, budget });

  // Equipo (p. 47-50).
  const proficiencies = { ...baseProf };
  for (const [prof, increment] of Object.entries(build.experienceProficiencies) as [
    TorProficiency,
    number,
  ][]) {
    proficiencies[prof] += Math.max(0, increment);
  }
  const standard = build.heir?.standard ?? culture.standard;
  const standardRank = STANDARD_RANK(standard);
  const perProficiency = new Map<string, number>();
  for (const weapon of build.weapons) {
    const data = TOR_WEAPON_DATA[weapon];
    perProficiency.set(data.proficiency, (perProficiency.get(data.proficiency) ?? 0) + 1);
    if (data.proficiency !== 'brawling' && proficiencies[data.proficiency] < 1) {
      add('weapons', 'weaponWithoutProficiency', { weapon });
    }
    if (culture.forbiddenGear.includes(weapon)) add('weapons', 'gearForbidden', { item: weapon });
    if (culture.allowedWeapons && !culture.allowedWeapons.includes(weapon)) {
      add('weapons', 'gearForbidden', { item: weapon });
    }
  }
  for (const [prof, count] of perProficiency) {
    if (count > 1) add('weapons', 'oneWeaponPerProficiency', { proficiency: prof });
  }
  if (build.armour) {
    const min = TOR_ARMOUR_DATA[build.armour].minimumStandard;
    if (min && STANDARD_RANK(min) > standardRank) {
      add('armour', 'standardTooLow', { item: build.armour, standard: min });
    }
  }
  if (build.shield) {
    const min = TOR_SHIELD_DATA[build.shield].minimumStandard;
    if (min && STANDARD_RANK(min) > standardRank) {
      add('shield', 'standardTooLow', { item: build.shield, standard: min });
    }
    if (culture.forbiddenGear.includes(build.shield)) {
      add('shield', 'gearForbidden', { item: build.shield });
    }
  }

  // Virtud y Recompensa (p. 51).
  if (!(TOR_GENERAL_VIRTUES as readonly string[]).includes(build.virtue)) {
    add('virtue', 'virtueNotAtCreation');
  }
  if (build.virtue === 'prowess' && !build.prowess) add('prowess', 'prowessRequired');
  if (build.virtue === 'mastery') {
    const mastery = new Set(build.mastery ?? []);
    if (mastery.size !== 2) add('mastery', 'masteryCount');
    const already = new Set([
      build.cultureFavoured,
      ...build.callingFavoured,
      ...(build.heir ? [build.heir.heritage] : []),
    ]);
    for (const s of mastery) {
      if (already.has(s)) add('mastery', 'masteryAlreadyFavoured', { skill: s });
    }
  }
  const targets = TOR_REWARD_TARGETS[build.reward];
  if (!targets.includes(rewardTargetKind(build.rewardTarget))) {
    add('rewardTarget', 'rewardTargetKind');
  }
  if (!ownsGear(build, build.rewardTarget)) add('rewardTarget', 'rewardTargetNotOwned');
  if (build.heir && !build.heir.parentName.trim()) add('heir', 'heirParentRequired');

  const usefulSlots = TOR_STANDARD_DATA[standard].usefulItems;
  if ((build.usefulItems?.length ?? 0) > usefulSlots) {
    add('usefulItems', 'tooManyUsefulItems', { max: usefulSlots });
  }
  return problems;
}

/**
 * Hoja calculada: la construcción más lo ganado en las Fases de Comunidad. Supone una construcción
 * válida (valídala antes).
 */
export function computeTorSheet(
  build: TorHeroBuild,
  mode: TorRulesMode = 'company',
  advancement: TorAdvancement = EMPTY_ADVANCEMENT,
): TorSheet {
  const rules = TOR_MODE_RULES[mode];
  const culture = TOR_CULTURE_DATA[build.culture];
  const row = culture.attributeSets[Math.min(5, Math.max(0, build.attributeRow - 1))] ?? {
    strength: 0,
    heart: 0,
    wits: 0,
  };
  const attributes: Record<TorAttribute, number> = { ...row };
  if (build.culture === 'rangers-of-the-north' && build.kingsOfMen)
    attributes[build.kingsOfMen] += 1;
  const tn: Record<TorAttribute, number> = {
    strength: rules.tnBase - attributes.strength,
    heart: rules.tnBase - attributes.heart,
    wits: rules.tnBase - attributes.wits,
  };
  const virtues = heroVirtues(build, advancement);
  const count = (virtue: TorVirtue) => virtues.filter((v) => v.virtue === virtue).length;
  for (const v of virtues) if (v.virtue === 'prowess' && v.prowess) tn[v.prowess] -= 1;

  const favoured = new Set<TorSkill>([build.cultureFavoured, ...build.callingFavoured]);
  if (build.heir) favoured.add(build.heir.heritage);
  for (const s of build.fromBook?.favoured ?? []) favoured.add(s);
  for (const v of virtues)
    if (v.virtue === 'mastery') for (const s of v.mastery ?? []) favoured.add(s);
  const skills = Object.fromEntries(
    TOR_SKILLS.map((s) => [
      s,
      {
        rank:
          culture.skills[s] +
          Math.max(0, build.experienceSkills[s] ?? 0) +
          Math.max(0, advancement.skills[s] ?? 0),
        favoured: favoured.has(s),
      },
    ]),
  ) as Record<TorSkill, TorSkillLine>;

  const proficiencies = baseProficiencies(build);
  let spent = 0;
  for (const [skill, increment] of Object.entries(build.experienceSkills) as [TorSkill, number][]) {
    spent += stepsCost(culture.skills[skill], Math.max(0, increment), SKILL_STEP_COST) ?? 0;
  }
  for (const [prof, increment] of Object.entries(build.experienceProficiencies) as [
    TorProficiency,
    number,
  ][]) {
    spent += stepsCost(proficiencies[prof], Math.max(0, increment), PROFICIENCY_STEP_COST) ?? 0;
    proficiencies[prof] += Math.max(0, increment);
  }
  for (const [prof, increment] of Object.entries(advancement.proficiencies) as [
    TorProficiency,
    number,
  ][]) {
    proficiencies[prof] += Math.max(0, increment);
  }

  // Carga (p. 49): Redoubtable (Enanos) reduce a la mitad, redondeando arriba, armadura y yelmo.
  const halve = build.culture === 'dwarves-of-durins-folk';
  const cunning = (slot: TorRewardTarget) =>
    gearRewards(build, advancement, slot).includes('cunning-make') ? 2 : 0;
  const armourLoad = (base: number, slot: TorRewardTarget) =>
    Math.max(0, (halve ? Math.ceil(base / 2) : base) - cunning(slot));
  let load = build.weapons.reduce((n, w) => n + TOR_WEAPON_DATA[w].load, 0);
  if (build.armour) load += armourLoad(TOR_ARMOUR_DATA[build.armour].load, 'armour');
  if (build.helm) load += armourLoad(TOR_HELM.load, 'helm');
  if (build.shield) load += Math.max(0, TOR_SHIELD_DATA[build.shield].load - cunning('shield'));

  const standard = build.heir?.standard ?? culture.standard;
  const features: TorFeature[] = [...build.features, TOR_CALLING_DATA[build.calling].feature];
  for (const swap of advancement.featureSwaps) {
    const at = features.indexOf(swap.from);
    if (at >= 0 && !features.includes(swap.to)) features[at] = swap.to;
  }
  const standardVigour = TOR_STANDARD_DATA[standard].mountVigour;
  const favouredRolls: ('valour' | 'wisdom')[] = [];
  if (culture.blessing === 'stout-hearted') favouredRolls.push('valour');
  if (culture.blessing === 'hobbit-sense') favouredRolls.push('wisdom');

  return {
    mode,
    attributes,
    tn,
    maxEndurance: culture.base.endurance + attributes.strength + 2 * count('hardiness'),
    maxHope:
      culture.base.hope +
      attributes.heart +
      2 * count('confidence') +
      HOPE_VIRTUES.filter((v) => count(v) > 0).length +
      (advancement.highDestiny ? 2 : 0),
    parry: culture.base.parry + attributes.wits + count('nimbleness'),
    shieldParry: build.shield
      ? TOR_SHIELD_DATA[build.shield].parry +
        (gearRewards(build, advancement, 'shield').includes('reinforced') ? 1 : 0)
      : 0,
    protection:
      (build.armour ? TOR_ARMOUR_DATA[build.armour].protection : 0) + (build.helm ? 1 : 0),
    load,
    skills,
    proficiencies,
    features,
    standard,
    treasure: TOR_STANDARD_DATA[standard].startingTreasure,
    usefulItemSlots: TOR_STANDARD_DATA[standard].usefulItems,
    // Poni de Bree: Vigor 4 sea cual sea el nivel de vida.
    mountVigour: count('bree-pony') > 0 ? Math.max(4, standardVigour ?? 0) : standardVigour,
    valour: 1,
    wisdom: 1,
    favouredRolls,
    strider: rules.strider,
    blessing: culture.blessing,
    shadowPath: TOR_CALLING_DATA[build.calling].shadowPath,
    experienceSpent: spent,
    experienceBudget: experienceBudget(build, mode),
    eyeAwarenessBase: culture.eyeAwarenessBase,
  };
}

/** Atributo y NO con que se tira una habilidad. */
export function skillRoll(
  sheet: TorSheet,
  skill: TorSkill,
): { attribute: TorAttribute; tn: number; dice: number; favoured: boolean } {
  const attribute = TOR_SKILL_ATTRIBUTE[skill];
  const line = sheet.skills[skill];
  return { attribute, tn: sheet.tn[attribute], dice: line.rank, favoured: line.favoured };
}

/** Estado variable del héroe durante el juego. */
export interface TorHeroState {
  endurance: number;
  hope: number;
  shadow: number;
  shadowScars: number;
  fatigue: number;
  wounded: boolean;
  /** Días que faltan para curar una herida grave (o `null`). */
  injuryDays: number | null;
  treasure: number;
  valour: number;
  wisdom: number;
  skillPoints: number;
  adventurePoints: number;
  flaws: string[];
  /** Virtudes y Recompensas ganadas después de crear el héroe. */
  extraVirtues: string[];
  extraRewards: string[];
  /** Armas y armaduras famosas que lleva (suben la Conciencia del Ojo inicial). */
  famousItems: number;
  /** Foco de Comunidad (id de otro héroe), solo con reglas de Compañía. */
  fellowshipFocus: string | null;
  /** Usos gastados de las Virtudes que se agotan (claves de `virtueUseKey`). */
  virtueUses: Record<string, number>;
  /** «Hechizos rotos»: habilidades marcadas, una por atributo. */
  brokenSpells: TorSkill[];
  notes: string;
}

export function initialTorState(sheet: TorSheet): TorHeroState {
  return {
    endurance: sheet.maxEndurance,
    hope: sheet.maxHope,
    shadow: 0,
    shadowScars: 0,
    fatigue: 0,
    wounded: false,
    injuryDays: null,
    treasure: sheet.treasure,
    valour: sheet.valour,
    wisdom: sheet.wisdom,
    skillPoints: 0,
    adventurePoints: 0,
    flaws: [],
    extraVirtues: [],
    extraRewards: [],
    famousItems: 0,
    fellowshipFocus: null,
    virtueUses: {},
    brokenSpells: [],
    notes: '',
  };
}

export interface TorConditions {
  /** Aguante ≤ Carga + Fatiga (p. 22, p. 71). */
  weary: boolean;
  /** Sombra (puntos + cicatrices) ≥ Esperanza actual. */
  miserable: boolean;
  wounded: boolean;
  /** Sombra ≥ Esperanza máxima: todas las tiradas Desfavorecidas hasta el ataque de locura. */
  illFavouredAll: boolean;
}

export function torConditions(sheet: TorSheet, state: TorHeroState): TorConditions {
  const shadow = state.shadow + state.shadowScars;
  return {
    weary: state.endurance <= sheet.load + state.fatigue,
    miserable: shadow >= state.hope,
    wounded: state.wounded,
    illFavouredAll: shadow >= sheet.maxHope,
  };
}

/** Recorta el estado a los máximos de la hoja (Aguante, Esperanza, Sombra ≤ Esperanza máxima). */
export function clampTorState(sheet: TorSheet, state: TorHeroState): TorHeroState {
  const clamp = (v: number, max: number) => Math.max(0, Math.min(max, Math.trunc(v)));
  return {
    ...state,
    endurance: clamp(state.endurance, sheet.maxEndurance),
    hope: clamp(state.hope, sheet.maxHope),
    shadow: clamp(state.shadow, sheet.maxHope),
    shadowScars: clamp(state.shadowScars, sheet.maxHope),
    fatigue: clamp(state.fatigue, 99),
    treasure: clamp(state.treasure, 100_000),
    valour: clamp(state.valour, 6),
    wisdom: clamp(state.wisdom, 6),
    skillPoints: clamp(state.skillPoints, 1000),
    adventurePoints: clamp(state.adventurePoints, 1000),
    famousItems: clamp(state.famousItems, 10),
  };
}

/** Mecenas de la Compañía (reglas básicas p. 52; Strider Mode p. 5-7) y su bono de Comunidad. */
export const TOR_PATRONS = [
  'balin',
  'bilbo',
  'cirdan',
  'gandalf',
  'gilraen',
  'tom-and-goldberry',
] as const;
export type TorPatron = (typeof TOR_PATRONS)[number];

export const TOR_PATRON_FELLOWSHIP: Readonly<Record<TorPatron, number>> = {
  balin: 1,
  bilbo: 2,
  cirdan: 1,
  gandalf: 2,
  gilraen: 0,
  'tom-and-goldberry': 2,
};

/**
 * Puntuación de Comunidad: 3 en solitario o pareja, un punto por héroe en Compañía; más 1 por cada
 * héroe con Sangre de Bree y el bono del Mecenas.
 */
export function fellowshipScore(cultures: readonly TorCulture[], patron: TorPatron | null): number {
  const rules = TOR_MODE_RULES[torModeFor(cultures.length)];
  const base = rules.fellowshipBase ?? cultures.length;
  const bree = cultures.filter((c) => TOR_CULTURE_DATA[c].blessing === 'bree-blood').length;
  return base + bree + (patron ? TOR_PATRON_FELLOWSHIP[patron] : 0);
}
