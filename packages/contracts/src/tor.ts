/**
 * Contrato de The One Ring 2e + Strider Mode (docs/07-the-one-ring.md): héroes, Compañía y las
 * tiradas propias del sistema. Las tiradas se guardan en el registro firmado como eventos
 * `systemRoll` (ver `SystemRollEvent` en api.ts).
 */
import {
  HUNT_MODIFIERS,
  JOURNEY_EVENTS,
  LORE_COLUMNS,
  TELLING_CHANCES,
  TOR_ARMOURS,
  TOR_ATTRIBUTES,
  TOR_CALLINGS,
  TOR_CULTURES,
  TOR_ENEMY_TYPES,
  TOR_FEATURES,
  TOR_GENERAL_VIRTUES,
  TOR_PATRONS,
  TOR_PROFICIENCIES,
  TOR_REGIONS,
  TOR_REWARDS,
  TOR_SHIELDS,
  TOR_SKILLS,
  TOR_STANDARDS,
  TOR_WEAPONS,
} from '@gme/engine';
import { z } from 'zod';
import { Id, OptionalText, Text } from './schemas.ts';

export const RULESETS = ['generic', 'tor-strider'] as const;
export const Ruleset = z.enum(RULESETS);
export type Ruleset = z.infer<typeof Ruleset>;

export const TorAttribute = z.enum(TOR_ATTRIBUTES);
export const TorSkill = z.enum(TOR_SKILLS);
export const TorProficiency = z.enum(TOR_PROFICIENCIES);
export const TorCulture = z.enum(TOR_CULTURES);
export const TorCalling = z.enum(TOR_CALLINGS);
export const TorFeature = z.enum(TOR_FEATURES);
export const TorEnemyType = z.enum(TOR_ENEMY_TYPES);
export const TorWeapon = z.enum(TOR_WEAPONS);
export const TorArmour = z.enum(TOR_ARMOURS);
export const TorShield = z.enum(TOR_SHIELDS);
export const TorStandard = z.enum(TOR_STANDARDS);
export const TorGeneralVirtue = z.enum(TOR_GENERAL_VIRTUES);
export const TorReward = z.enum(TOR_REWARDS);
export const TorRewardTarget = z.union([z.enum(['armour', 'helm', 'shield']), TorWeapon]);
export const TorPatron = z.enum(TOR_PATRONS);
export const TorRegion = z.enum(TOR_REGIONS);
export const HuntModifier = z.enum(HUNT_MODIFIERS);
export const TellingChance = z.enum(TELLING_CHANCES);
export const LoreColumn = z.enum(LORE_COLUMNS);
export const JourneyEvent = z.enum(JOURNEY_EVENTS);
export const TorRulesMode = z.enum(['solo', 'pair', 'company']);
export const TorPhase = z.enum(['adventuring', 'fellowship']);
export const TorTerrain = z.enum(['hard', 'road']);
/** Cara del dado de Proeza: 1-10, `eye` (Ojo de Sauron) o `rune` (runa de Gandalf). */
export const FeatFace = z.union([z.literal('eye'), z.literal('rune'), z.int().min(1).max(10)]);
export const FeatMode = z.enum(['normal', 'favoured', 'illFavoured']);

/** Dados físicos: d12 de Proeza (11 = Ojo, 12 = runa) y d6 de Éxito, en el orden en que se tiran. */
export const TorManualRolls = z.array(z.int().min(1).max(12)).min(1).max(30);

// ── Héroe ──────────────────────────────────────────────────────────────────

const Steps = z.int().min(0).max(4);

/** Lo que elige el jugador en el creador de héroes (reglas básicas p. 28-51). */
export const TorHeroBuild = z.object({
  name: Text(80),
  age: z.int().min(10).max(500).nullable().optional(),
  culture: TorCulture,
  /** Fila 1-6 de atributos de la cultura (elegida o tirada con un d6). */
  attributeRow: z.int().min(1).max(6),
  /** Montaraces del Norte (Reyes de los Hombres): +1 a este atributo. */
  kingsOfMen: TorAttribute.nullable().optional(),
  cultureFavoured: TorSkill,
  combatPrimary: TorProficiency,
  combatSecondary: TorProficiency,
  features: z.array(TorFeature).length(2),
  calling: TorCalling,
  callingFavoured: z.array(TorSkill).length(2),
  enemyLore: TorEnemyType.nullable().optional(),
  experienceSkills: z.partialRecord(TorSkill, Steps).default({}),
  experienceProficiencies: z.partialRecord(TorProficiency, Steps).default({}),
  weapons: z.array(TorWeapon).max(5),
  armour: TorArmour.nullable(),
  helm: z.boolean(),
  shield: TorShield.nullable(),
  virtue: TorGeneralVirtue,
  prowess: TorAttribute.nullable().optional(),
  mastery: z.array(TorSkill).max(2).nullable().optional(),
  reward: TorReward,
  rewardTarget: TorRewardTarget,
  usefulItems: z
    .array(z.object({ name: Text(80), skill: TorSkill }))
    .max(4)
    .optional(),
});
export type TorHeroBuild = z.infer<typeof TorHeroBuild>;

export const TorBuildProblem = z.object({
  field: z.string(),
  code: z.string(),
  params: z.record(z.string(), z.union([z.string(), z.number()])).optional(),
});

const AttributeNumbers = z.object({ strength: z.int(), heart: z.int(), wits: z.int() });

/** Hoja calculada a partir de la construcción (`computeTorSheet` del motor). */
export const TorSheet = z.object({
  mode: TorRulesMode,
  attributes: AttributeNumbers,
  tn: AttributeNumbers,
  maxEndurance: z.int(),
  maxHope: z.int(),
  parry: z.int(),
  shieldParry: z.int(),
  protection: z.int(),
  load: z.int(),
  skills: z.record(TorSkill, z.object({ rank: z.int(), favoured: z.boolean() })),
  proficiencies: z.record(TorProficiency, z.int()),
  features: z.array(TorFeature),
  standard: TorStandard,
  treasure: z.int(),
  usefulItemSlots: z.int(),
  mountVigour: z.int().nullable(),
  valour: z.int(),
  wisdom: z.int(),
  favouredRolls: z.array(z.enum(['valour', 'wisdom'])),
  strider: z.boolean(),
  blessing: z.string(),
  shadowPath: z.string(),
  experienceSpent: z.int(),
  experienceBudget: z.int(),
  eyeAwarenessBase: z.int(),
});
export type TorSheet = z.infer<typeof TorSheet>;

/** Estado variable del héroe (Aguante, Esperanza, Sombra…). */
export const TorHeroState = z.object({
  endurance: z.int().min(0),
  hope: z.int().min(0),
  shadow: z.int().min(0),
  shadowScars: z.int().min(0),
  fatigue: z.int().min(0),
  wounded: z.boolean(),
  injuryDays: z.int().min(0).max(30).nullable(),
  treasure: z.int().min(0),
  valour: z.int().min(0).max(6),
  wisdom: z.int().min(0).max(6),
  skillPoints: z.int().min(0),
  adventurePoints: z.int().min(0),
  flaws: z.array(Text(80)).max(8),
  extraVirtues: z.array(Text(80)).max(12),
  extraRewards: z.array(Text(80)).max(12),
  famousItems: z.int().min(0).max(10),
  fellowshipFocus: Id.nullable(),
  notes: OptionalText(4000),
});
export type TorHeroState = z.infer<typeof TorHeroState>;

export const TorConditions = z.object({
  weary: z.boolean(),
  miserable: z.boolean(),
  wounded: z.boolean(),
  illFavouredAll: z.boolean(),
});

export const TorHero = z.object({
  id: Id,
  campaignId: Id,
  name: z.string(),
  /** Quién lleva al héroe en la mesa compartida. */
  playerName: z.string(),
  sortOrder: z.int(),
  build: TorHeroBuild,
  sheet: TorSheet,
  state: TorHeroState,
  conditions: TorConditions,
  /** Avisos si la construcción ya no encaja (p. ej. la Compañía creció y bajó el presupuesto). */
  problems: z.array(TorBuildProblem),
});
export type TorHero = z.infer<typeof TorHero>;

// ── Compañía ───────────────────────────────────────────────────────────────

export const TorJourney = z.object({
  from: OptionalText(120),
  to: OptionalText(120),
  days: z.int().min(0).max(365),
  /** Pareja: a quién le toca el siguiente suceso (Strider Mode p. 19). */
  nextTargetIndex: z.int().min(0).max(3),
});

/** Lo que se guarda en `campaigns.system_state` para una campaña `tor-strider`. */
export const TorCompanyState = z.object({
  name: OptionalText(120).default(''),
  patron: TorPatron.nullable().default(null),
  safeHaven: OptionalText(120).default(''),
  /** Puntos de Comunidad disponibles; `null` = llenos. */
  fellowship: z.int().min(0).max(30).nullable().default(null),
  /** Conciencia del Ojo actual; `null` = valor inicial. */
  eyeAwareness: z.int().min(0).max(99).nullable().default(null),
  region: TorRegion.default('border'),
  huntModifiers: z.array(HuntModifier).max(4).default([]),
  phase: TorPhase.default('adventuring'),
  journey: TorJourney.nullable().default(null),
  /** Tirar en las tablas de Fortuna / Mala Fortuna con runa o Ojo (Strider Mode p. 8). */
  useFortuneTables: z.boolean().default(true),
  notes: OptionalText(4000).default(''),
});
export type TorCompanyState = z.infer<typeof TorCompanyState>;

export const TorCompany = z.object({
  campaignId: Id,
  /** solo (1 héroe) o pareja (2): Strider Mode; compañía (3-4): reglas básicas. */
  mode: TorRulesMode,
  name: z.string(),
  patron: TorPatron.nullable(),
  safeHaven: z.string(),
  region: TorRegion,
  huntModifiers: z.array(HuntModifier),
  phase: TorPhase,
  journey: TorJourney.nullable(),
  useFortuneTables: z.boolean(),
  notes: z.string(),
  fellowship: z.object({ current: z.int(), max: z.int() }),
  eye: z.object({ current: z.int(), starting: z.int(), threshold: z.int() }),
  /** Puntos de Experiencia previa para crear un héroe nuevo con la Compañía actual. */
  experienceBudget: z.int(),
  heroes: z.array(TorHero),
});
export type TorCompany = z.infer<typeof TorCompany>;

export const UpdateTorCompanyRequest = z.object({
  name: OptionalText(120).optional(),
  patron: TorPatron.nullable().optional(),
  safeHaven: OptionalText(120).optional(),
  fellowship: z.int().min(0).max(30).optional(),
  eyeAwareness: z.int().min(0).max(99).optional(),
  region: TorRegion.optional(),
  huntModifiers: z.array(HuntModifier).max(4).optional(),
  /** Pasar a Fase de Comunidad recupera la Comunidad; volver a la aventura reinicia el Ojo. */
  phase: TorPhase.optional(),
  journey: TorJourney.nullable().optional(),
  useFortuneTables: z.boolean().optional(),
  notes: OptionalText(4000).optional(),
});

export const CreateTorHeroRequest = z.object({
  playerName: OptionalText(60).default(''),
  build: TorHeroBuild,
});
export const UpdateTorHeroRequest = z.object({
  playerName: OptionalText(60).optional(),
  build: TorHeroBuild.optional(),
  state: TorHeroState.partial().optional(),
  sortOrder: z.int().min(0).max(10).optional(),
});
export const PreviewTorHeroRequest = z.object({
  build: TorHeroBuild,
  /** Héroes que tendrá la Compañía contando este (decide las reglas). */
  heroCount: z.int().min(1).max(4).default(1),
});
export const PreviewTorHeroResponse = z.object({
  sheet: TorSheet,
  problems: z.array(TorBuildProblem),
});

// ── Tiradas (eventos `systemRoll`) ─────────────────────────────────────────

export const TorRollKind = z.enum(['skill', 'combat', 'valour', 'wisdom', 'protection', 'shadow']);
export const ShadowSource = z.enum(['dread', 'greed', 'sorcery']);

export const TorRollRequest = z.object({
  heroId: Id,
  kind: TorRollKind,
  /** `skill`: la habilidad. */
  skill: TorSkill.optional(),
  /** `combat`: la competencia y la Parada del enemigo (NO = NO de FUERZA + Parada). */
  proficiency: TorProficiency.optional(),
  targetParry: z.int().min(0).max(20).optional(),
  /** `protection`: Herida del arma enemiga (es el NO). */
  injury: z.int().min(0).max(30).optional(),
  /** `shadow`: fuente y puntos de Sombra en juego (el éxito quita 1 + 1 por icono). */
  shadowSource: ShadowSource.optional(),
  shadowPoints: z.int().min(0).max(10).optional(),
  /** Qué intenta el héroe (para el registro). */
  intent: OptionalText(300).optional(),
  spendHope: z.boolean().default(false),
  /** Inspirado: la Esperanza da 2 dados. En viaje con «Andariego» se aplica solo. */
  inspired: z.boolean().default(false),
  journey: z.boolean().default(false),
  inCombat: z.boolean().default(false),
  /** Dados extra netos (apoyo, objeto útil, terreno…). */
  modifierDice: z.int().min(-6).max(6).default(0),
  favoured: z.boolean().default(false),
  illFavoured: z.boolean().default(false),
  magical: z.boolean().default(false),
  /** NO forzado (p. ej. reglas opcionales); si no, sale de la hoja. */
  tn: z.int().min(0).max(40).optional(),
  manualRolls: TorManualRolls.optional(),
});
export const TorTellingRequest = z.object({
  question: OptionalText(300).optional(),
  chance: TellingChance.default('middling'),
  manualRolls: TorManualRolls.optional(),
});
export const TorLoreRequest = z.object({
  context: OptionalText(300).optional(),
  columns: z.array(LoreColumn).min(1).max(3).default(['action', 'aspect', 'focus']),
  manualRolls: TorManualRolls.optional(),
});
export const TorFortuneRequest = z.object({
  table: z.enum(['fortune', 'illFortune']),
  heroId: Id.optional(),
  manualRolls: TorManualRolls.optional(),
});
export const TorJourneyEventRequest = z.object({
  /** Por defecto, la región de la Compañía. */
  region: TorRegion.optional(),
  terrain: TorTerrain.nullable().default(null),
  /** Héroe al que le pasa el suceso; en pareja, por defecto alterna. */
  heroId: Id.optional(),
  manualRolls: TorManualRolls.optional(),
});
export const TorEyeRequest = z.object({
  /** Cambio manual (+ Sombra ganada fuera de combate, magia, criterio de la mesa…). */
  delta: z.int().min(-20).max(20).default(0),
  /** Vuelve al valor inicial (inicio de la Fase de Aventuras). */
  reset: z.boolean().default(false),
  reason: OptionalText(200).optional(),
});
export const TorRevelationRequest = z.object({ manualRolls: TorManualRolls.optional() });

const FeatRoll = z.object({ mode: FeatMode, rolled: z.array(FeatFace), kept: FeatFace });
const EyeChange = z.object({
  from: z.int(),
  to: z.int(),
  threshold: z.int(),
  hunt: z.boolean(),
});

export const TorRollValue = z.object({
  action: z.literal('roll'),
  heroId: Id,
  heroName: z.string(),
  kind: TorRollKind,
  feat: FeatRoll.nullable(),
  dice: z.int(),
  successDice: z.array(z.int()),
  counted: z.array(z.int()),
  icons: z.int(),
  total: z.int(),
  tn: z.int(),
  success: z.boolean(),
  automatic: z.enum(['rune', 'eyeMiserable', 'magical']).nullable(),
  degree: z.enum(['success', 'great', 'extraordinary']).nullable(),
  hopeSpent: z.int(),
  favoured: FeatMode,
  weary: z.boolean(),
  miserable: z.boolean(),
  /** `shadow`: Sombra que gana el héroe tras la tirada. */
  shadowGained: z.int().nullable(),
  /** Cambio del Ojo que provocó la tirada (Ojo fuera de combate, Sombra ganada). */
  eye: EyeChange.nullable(),
});
export const TorTellingValue = z.object({
  action: z.literal('telling'),
  chance: TellingChance,
  threshold: z.int(),
  face: FeatFace,
  answer: z.enum(['yes', 'no']),
  extreme: z.boolean(),
});
export const TorLoreValue = z.object({
  action: z.literal('lore'),
  entries: z.array(
    z.object({
      column: LoreColumn,
      face: FeatFace,
      section: z.int().min(0).max(11),
      row: z.int().min(1).max(6),
    }),
  ),
});
export const TorFortuneValue = z.object({
  action: z.literal('fortune'),
  table: z.enum(['fortune', 'illFortune']),
  face: FeatFace,
  /** Índice 0-11 de la entrada (Ojo, 1-10, runa). */
  entry: z.int().min(0).max(11),
  heroId: Id.nullable(),
  eye: EyeChange.nullable(),
});
export const TorJourneyEventValue = z.object({
  action: z.literal('journeyEvent'),
  region: TorRegion,
  terrain: TorTerrain.nullable(),
  face: FeatFace,
  event: JourneyEvent,
  row: z.int().min(1).max(6),
  skill: TorSkill.nullable(),
  noteworthyEncounter: z.boolean(),
  fatigue: z.int(),
  skillDiceModifier: z.int(),
  heroId: Id.nullable(),
});
export const TorEyeValue = z.object({
  action: z.literal('eye'),
  eye: EyeChange,
  reset: z.boolean(),
});
export const TorRevelationValue = z.object({
  action: z.literal('revelation'),
  face: FeatFace,
  entry: z.int().min(0).max(11),
  /** Conciencia del Ojo tras el episodio (vuelve al valor inicial). */
  eyeAfter: z.int(),
});

export const SystemRollInput = z.discriminatedUnion('action', [
  TorRollRequest.extend({ action: z.literal('roll') }),
  TorTellingRequest.extend({ action: z.literal('telling') }),
  TorLoreRequest.extend({ action: z.literal('lore') }),
  TorFortuneRequest.extend({
    action: z.literal('fortune'),
    /** Se tiró sola tras una runa o un Ojo en otra tirada. */
    automatic: z.boolean().default(false),
  }),
  TorJourneyEventRequest.extend({ action: z.literal('journeyEvent') }),
  TorEyeRequest.extend({ action: z.literal('eye') }),
  TorRevelationRequest.extend({ action: z.literal('revelation') }),
]);
export const SystemRollValue = z.discriminatedUnion('action', [
  TorRollValue,
  TorTellingValue,
  TorLoreValue,
  TorFortuneValue,
  TorJourneyEventValue,
  TorEyeValue,
  TorRevelationValue,
]);
export type SystemRollInput = z.infer<typeof SystemRollInput>;
export type SystemRollValue = z.infer<typeof SystemRollValue>;
