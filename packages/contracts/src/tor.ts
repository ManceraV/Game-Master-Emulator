/**
 * Contrato de The One Ring 2e + Strider Mode (docs/07-the-one-ring.md): héroes, Compañía y las
 * tiradas propias del sistema. Las tiradas se guardan en el registro firmado como eventos
 * `systemRoll` (ver `SystemRollEvent` en api.ts).
 */
import {
  HUNT_MODIFIERS,
  JOURNEY_EVENTS,
  JOURNEY_MAX_HEXES,
  LORE_COLUMNS,
  TELLING_CHANCES,
  TOR_ADVERSARIES,
  TOR_ARMOURS,
  TOR_ATTITUDES,
  TOR_ATTRIBUTES,
  TOR_CALLINGS,
  TOR_COMBAT_OUTCOMES,
  TOR_COMBAT_TASKS,
  TOR_COUNCIL_OUTCOMES,
  TOR_BOUTS,
  TOR_MADNESS_SOURCES,
  TOR_QUEST_COUNT,
  TOR_QUEST_HOWS,
  TOR_QUEST_OUTCOMES,
  TOR_CULTURES,
  TOR_ENEMY_TYPES,
  TOR_FEATURES,
  TOR_FELL_ABILITIES,
  TOR_FOCUS_HARMS,
  TOR_FELLOWSHIP_MAX_DAYS,
  TOR_FELLOWSHIP_MIN_DAYS,
  TOR_FOE_FAMILIES,
  TOR_FOE_SPECIALS,
  TOR_FOE_STATUSES,
  TOR_HEX_TERRAINS,
  TOR_GENERAL_VIRTUES,
  TOR_HARM_LEVELS,
  TOR_HARM_SOURCES,
  TOR_HERO_SPECIALS,
  TOR_HEIR_MAX,
  TOR_HEIR_STEP,
  TOR_JOURNEY_ROLES,
  TOR_MAX_FOES,
  TOR_MAX_PERIL,
  TOR_MILESTONES,
  TOR_PATRONS,
  TOR_PROFICIENCIES,
  TOR_REGIONS,
  TOR_RESISTANCES,
  TOR_RESTS,
  TOR_REWARDS,
  TOR_ROLL_VIRTUES,
  TOR_ROUND_CHANGES,
  TOR_SEASONS,
  TOR_SHIELDS,
  TOR_SKILLS,
  TOR_SONG_KINDS,
  TOR_STANCES,
  TOR_STANDARDS,
  TOR_UNDERTAKINGS,
  TOR_VIRTUES,
  TOR_WEAPONS,
  TOR_WOUNDS,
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
/** Virtudes generales y culturales (las culturales se ganan al subir SABIDURÍA). */
export const TorVirtue = z.enum(TOR_VIRTUES);
/** Virtudes que el jugador elige usar en una tirada (las demás se aplican solas). */
export const TorRollVirtue = z.enum(TOR_ROLL_VIRTUES);
export const TorMilestone = z.enum(TOR_MILESTONES);
export const TorUndertaking = z.enum(TOR_UNDERTAKINGS);
export const TorSongKind = z.enum(TOR_SONG_KINDS);
export const TorRegion = z.enum(TOR_REGIONS);
export const HuntModifier = z.enum(HUNT_MODIFIERS);
export const TellingChance = z.enum(TELLING_CHANCES);
export const LoreColumn = z.enum(LORE_COLUMNS);
export const JourneyEvent = z.enum(JOURNEY_EVENTS);
export const TorRulesMode = z.enum(['solo', 'pair', 'company']);
export const TorPhase = z.enum(['adventuring', 'fellowship']);
export const TorTerrain = z.enum(['hard', 'road']);
/** Primavera y verano (`summer`) u otoño e invierno (`winter`). */
export const TorSeason = z.enum(TOR_SEASONS);
export const TorHexTerrain = z.enum(TOR_HEX_TERRAINS);
/** Cara del dado de Proeza: 1-10, `eye` (Ojo de Sauron) o `rune` (runa de Gandalf). */
export const FeatFace = z.union([z.literal('eye'), z.literal('rune'), z.int().min(1).max(10)]);
export const FeatMode = z.enum(['normal', 'favoured', 'illFavoured']);

/** Dados físicos: d12 de Proeza (11 = Ojo, 12 = runa) y d6 de Éxito, en el orden en que se tiran. */
export const TorManualRolls = z.array(z.int().min(1).max(12)).min(1).max(30);

// ── Héroe ──────────────────────────────────────────────────────────────────

const Steps = z.int().min(0).max(4);

/** Heredero de un héroe retirado (reglas básicas p. 57). */
/**
 * Lo que la hoja de un héroe pregenerado de un libro trae de más (D35, docs/13): más Experiencia
 * previa o otra habilidad Favorecida. Al crear o editar un héroe se ignora; solo lo pone la biblioteca.
 */
export const TorBookSheet = z.object({
  experience: z.int().min(0).max(40).optional(),
  favoured: z.array(TorSkill).max(2).optional(),
});

export const TorHeirOrigin = z.object({
  parentName: Text(80),
  /** Habilidad Favorecida del héroe retirado que recibe como Favorecida extra. */
  heritage: TorSkill,
  /** Nivel de vida del héroe retirado. */
  standard: TorStandard,
  /** Reserva de Experiencia previa (10-20). */
  budget: z.int().min(0).max(TOR_HEIR_MAX),
});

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
  experienceSkills: z
    .partialRecord(TorSkill, Steps)
    .default({})
    .describe(
      'Ranks ADDED to the culture’s own with Previous Experience (15 points; an heir, their budget), not the final rank: {"lore": 1}. Reaching rank 1-4 costs 1, 2, 3 and 5 points.',
    ),
  experienceProficiencies: z
    .partialRecord(TorProficiency, Steps)
    .default({})
    .describe(
      'Ranks ADDED with the same points, up to rank 3. Reaching rank 1-3 costs 2, 4 and 6 points.',
    ),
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
  heir: TorHeirOrigin.nullable().optional(),
  fromBook: TorBookSheet.nullable()
    .optional()
    .describe(
      'Set only by the library for a book’s pregenerated hero; ignored when creating or editing one.',
    ),
});
export type TorHeroBuild = z.infer<typeof TorHeroBuild>;

const Rank = z.int().min(0).max(6);

export const TorVirtueChoice = z.object({
  virtue: TorVirtue,
  prowess: TorAttribute.nullable().optional(),
  mastery: z.array(TorSkill).max(2).nullable().optional(),
});
export const TorRewardChoice = z.object({ reward: TorReward, target: TorRewardTarget });

/**
 * Lo que el héroe ganó después de crearlo (Fases de Comunidad): rangos, Virtudes, Recompensas,
 * rasgos cambiados y su heredero. Se suma a la construcción al calcular la hoja.
 */
export const TorAdvancement = z.object({
  skills: z.partialRecord(TorSkill, Rank).default({}),
  proficiencies: z.partialRecord(TorProficiency, Rank).default({}),
  virtues: z.array(TorVirtueChoice).max(6).default([]),
  rewards: z.array(TorRewardChoice).max(8).default([]),
  featureSwaps: z
    .array(z.object({ from: TorFeature, to: TorFeature }))
    .max(12)
    .default([]),
  heir: z
    .object({ name: Text(80), reserve: z.int().min(0).max(TOR_HEIR_MAX) })
    .nullable()
    .default(null),
  /** «Alto destino» cumplido: +2 a la Esperanza máxima. */
  highDestiny: z.boolean().default(false),
});
export type TorAdvancement = z.infer<typeof TorAdvancement>;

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
  /** Usos gastados de las Virtudes que se agotan, por clave (`elbereth-gilthoniel`…). */
  virtueUses: z.record(z.string().max(60), z.int().min(0).max(999)),
  /** «Hechizos rotos»: habilidades marcadas, una por atributo. */
  brokenSpells: z.array(TorSkill).max(3),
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
  /** Lo ganado en las Fases de Comunidad (ya sumado en `sheet`). */
  advancement: TorAdvancement,
  conditions: TorConditions,
  /** Avisos si la construcción ya no encaja (p. ej. la Compañía creció y bajó el presupuesto). */
  problems: z.array(TorBuildProblem),
});
export type TorHero = z.infer<typeof TorHero>;

// ── Combate (docs/07-the-one-ring.md §Combate) ─────────────────────────────

export const TorStance = z.enum(TOR_STANCES);
export const TorCombatTask = z.enum(TOR_COMBAT_TASKS);
export const TorAdversary = z.enum(TOR_ADVERSARIES);
export const TorFellAbility = z.enum(TOR_FELL_ABILITIES);
export const TorFoeStatus = z.enum(TOR_FOE_STATUSES);
export const TorHeroSpecial = z.enum(TOR_HERO_SPECIALS);
export const TorCombatOutcome = z.enum(TOR_COMBAT_OUTCOMES);
export const TorFoePool = z.enum(['hate', 'resolve']);
/** Id de un adversario dentro del combate (`f1`, `f2`…). */
export const TorFoeId = z.string().regex(/^f\d{1,2}$/);
export const TorAttackWeapon = z.union([TorWeapon, z.literal('unarmed')]);

export const TorFoeAttack = z.object({
  /** Id de ataque del libro o un nombre corto propio. */
  id: Text(40),
  rating: z.int().min(0).max(10),
  damage: z.int().min(0).max(20),
  injury: z.int().min(0).max(30),
  specials: z.array(z.enum(TOR_FOE_SPECIALS)).max(3),
  ranged: z.boolean(),
});

/** Estadísticas de un adversario (las del libro o unas propias). */
export const TorFoeStats = z.object({
  attributeLevel: z.int().min(1).max(20),
  endurance: z.int().min(1).max(200),
  might: z.int().min(1).max(5),
  pool: TorFoePool,
  poolMax: z.int().min(0).max(20),
  parry: z.int().min(0).max(10),
  armour: z.int().min(0).max(10),
  attacks: z.array(TorFoeAttack).min(1).max(4),
  abilities: z.array(TorFellAbility).max(12),
  family: z.enum(TOR_FOE_FAMILIES).nullable(),
  size: z.enum(['normal', 'large']),
  fearPoints: z.int().min(0).max(10),
  hatred: TorCulture.nullable(),
});

export const TorCombatFoe = z.object({
  id: TorFoeId,
  adversary: TorAdversary.nullable(),
  name: z.string().max(60),
  ordinal: z.int().min(0),
  stats: TorFoeStats,
  endurance: z.int().min(0),
  pool: z.int().min(0),
  wounds: z.int().min(0),
  status: TorFoeStatus,
  engagedWith: z.string().nullable(),
  weary: z.boolean(),
  intimidated: z.boolean(),
  shieldThrust: z.boolean(),
  usedStrikeFear: z.boolean(),
});

export const TorCombatHeroStatus = z.object({
  heroId: z.string(),
  stance: TorStance,
  fendOff: z.int().min(0),
  knockbackUsed: z.boolean(),
  recoveringRound: z.int().nullable(),
  protectDice: z.int().min(0),
  shotDice: z.int().min(0),
  shieldBroken: z.boolean(),
  seizedBy: z.string().nullable(),
  daunted: z.boolean(),
  asleep: z.boolean(),
  dying: z.boolean(),
  left: z.boolean(),
  moderateWound: z.boolean(),
});

/** Combate de una aventura pre-hecha reducido a una mesa pequeña (D35): lo que se le quitó. */
export const TorCombatAdjustment = z.object({
  heroes: z.int(),
  /** Héroes que pide el libro como mínimo. */
  table: z.int(),
  missing: z
    .array(
      z.object({
        adversary: TorAdversary.optional(),
        stats: TorFoeStats.optional(),
        name: z.string().optional(),
        count: z.int().optional(),
        hatred: TorCulture.nullable().optional(),
      }),
    )
    .max(TOR_MAX_FOES),
  weakened: z.array(z.object({ foeId: TorFoeId, stats: TorFoeStats })).max(TOR_MAX_FOES),
});

/** Combate en curso: vive en el estado de la Compañía (`campaigns.system_state.combat`). */
export const TorCombat = z.object({
  round: z.int().min(1),
  description: z.string().max(300),
  darkness: z.boolean(),
  sunlight: z.boolean(),
  fire: z.boolean(),
  /** Bajo tierra o en un sitio estrecho. */
  cramped: z.boolean().default(false),
  foes: z.array(TorCombatFoe).max(TOR_MAX_FOES),
  heroes: z.array(TorCombatHeroStatus).max(4),
  rally: z.object({ round: z.int(), stances: z.array(TorStance) }).nullable(),
  rallyUsedRound: z.int().nullable(),
  /** «Realeza revelada»: ronda en la que toda la Compañía está Inspirada. */
  inspiredRound: z.int().nullable().default(null),
  adjusted: TorCombatAdjustment.nullable().optional().catch(null),
});
export type TorCombat = z.infer<typeof TorCombat>;
/** El combate como lo ve la mesa: del ajuste solo cuántos faltan, no quiénes. */
export const TorCombatView = TorCombat.omit({ adjusted: true }).extend({
  fit: z
    .object({ heroes: z.int(), table: z.int(), missing: z.int(), weakened: z.int() })
    .nullable()
    .optional(),
});

/** Adversario propio guardado para otros combates. */
export const TorOwnFoe = z.object({ name: Text(60), stats: TorFoeStats });
export type TorOwnFoe = z.infer<typeof TorOwnFoe>;
export const TOR_MAX_OWN_FOES = 30;

// ── Compañía ───────────────────────────────────────────────────────────────

const Hex = z.int().min(0).max(JOURNEY_MAX_HEXES);

/** Suceso de viaje en un hexágono del camino (para marcarlo en el mapa). */
export const TorJourneyStop = z.object({ hex: Hex, event: JourneyEvent, eventId: Id });

/** Zona Peligrosa del camino (p. 111): se entra y no se sale hasta vivir sus sucesos. */
export const TorPerilousArea = z.object({
  name: OptionalText(80),
  from: Hex.min(1),
  to: Hex.min(1),
  rating: z.int().min(1).max(TOR_MAX_PERIL),
  /** Sucesos que faltan por vivir. */
  left: z.int().min(0).max(TOR_MAX_PERIL),
});

/** Suceso de viaje cuya tirada de habilidad está por hacer. */
export const TorPendingJourneyEvent = z.object({
  eventId: Id,
  event: JourneyEvent,
  skill: TorSkill,
  /** Dados por el terreno (+1 camino, −1 difícil): la tirada ya los suma. */
  dice: z.int(),
  heroId: Id.nullable(),
  /** Con 3-4 héroes, quienes ocupan el papel al que le toca. */
  targets: z.array(Id).max(4),
});

/**
 * Viaje en curso (reglas básicas p. 109-111): de dónde a dónde, el camino contado en hexágonos y
 * por dónde va la Compañía. Con dos lugares del mapa de Eriador la ruta se calcula sola; si no, los
 * hexágonos se cuentan a mano. Los campos nuevos tienen valor por defecto: un viaje guardado antes
 * de la Tirada de Marcha sigue leyéndose (sin ruta).
 */
export const TorJourney = z.object({
  from: OptionalText(120),
  to: OptionalText(120),
  /** Días de camino hasta ahora. */
  days: z.int().min(0).max(365),
  /** Pareja: a quién le toca el siguiente suceso (Strider Mode p. 19). */
  nextTargetIndex: z.int().min(0).max(3),
  /** Lugares del mapa por los que pasa y su hexágono; vacío si el viaje no está en el mapa. */
  waypoints: z
    .array(z.object({ place: z.string().min(1).max(40), hex: Hex }))
    .max(60)
    .default([]),
  /** Hexágonos del camino (la salida no cuenta); 0 = aún sin contar. */
  hexes: Hex.default(0),
  /** Terreno de cada hexágono, del 1 al último. */
  terrain: z.array(TorHexTerrain).max(JOURNEY_MAX_HEXES).default([]),
  /** Hexágono donde acaba cada etapa (20 como mucho); el último es `hexes`. */
  legs: z.array(Hex).max(12).default([]),
  /** Hexágono al que ha llegado la Compañía. */
  progress: Hex.default(0),
  season: TorSeason.default('summer'),
  stops: z.array(TorJourneyStop).max(60).default([]),
  /** Toda la Compañía va a caballo: la mitad de días donde se puede cabalgar (p. 111). */
  mounted: z.boolean().default(false),
  /** Marcha forzada: la mitad de días y 1 de Fatiga por día (p. 111). No a caballo. */
  forced: z.boolean().default(false),
  /** A caballo o en marcha forzada, el último de los `days` fue solo medio día. */
  halfDay: z.boolean().default(false),
  perils: z.array(TorPerilousArea).max(20).default([]),
  /** Región de cada hexágono, si el viaje pasa por varias; vacío: la de la Compañía. */
  regions: z.array(TorRegion).max(JOURNEY_MAX_HEXES).optional(),
  pending: TorPendingJourneyEvent.nullable().default(null).catch(null),
});

/** Preparar o corregir el viaje: cambiar el origen o el destino lo vuelve a empezar. */
export const TorJourneyUpdate = z.object({
  from: OptionalText(120).optional(),
  to: OptionalText(120).optional(),
  /** Si los lugares no están en el mapa: hexágonos contados a mano, y cuántos son difíciles. */
  hexes: Hex.optional(),
  hardHexes: Hex.optional(),
  /**
   * El camino hexágono a hexágono, si se conoce (p. ej. el de una aventura pre-hecha): manda sobre
   * el mapa y sobre los contados a mano. Con `regions`, la región cambia al avanzar.
   */
  terrain: z.array(TorHexTerrain).min(1).max(JOURNEY_MAX_HEXES).optional(),
  regions: z.array(TorRegion).max(JOURNEY_MAX_HEXES).optional(),
  season: TorSeason.optional(),
  days: z.int().min(0).max(365).optional(),
  /** Corrige dónde está la Compañía (se ajusta al camino). */
  progress: Hex.optional(),
  /** A caballo y en marcha forzada a la vez, no: activar una quita la otra. */
  mounted: z.boolean().optional(),
  forced: z.boolean().optional(),
  /** Todas las Zonas Peligrosas del camino (sustituyen a las que hubiera). */
  perils: z
    .array(TorPerilousArea.omit({ left: true }))
    .max(20)
    .optional(),
});

/** Canción de la Compañía (empresa «Escribir una canción»): se puede cantar una vez por aventura. */
export const TorSong = z.object({
  kind: TorSongKind,
  title: Text(80),
  used: z.boolean().default(false),
});

const TorTrait = z.enum(['valour', 'wisdom']);

/** Lo ya subido por un héroe en la Fase en curso (+1 por habilidad y competencia; VALOR o SABIDURÍA). */
export const TorPhaseRaised = z.object({
  skills: z.array(TorSkill).max(18).default([]),
  proficiencies: z.array(TorProficiency).max(6).default([]),
  trait: TorTrait.nullable().default(null),
});

export const TorUndertakingPick = z.object({
  undertaking: TorUndertaking,
  heroId: Id.nullable(),
  free: z.boolean(),
});

/** Fase de Comunidad en curso (reglas básicas p. 118-123). */
export const TorFellowshipPhase = z.object({
  yule: z.boolean(),
  days: z.int().min(1).max(TOR_FELLOWSHIP_MAX_DAYS),
  /** Ya se hizo la recuperación espiritual (quitar Sombra). */
  shadowDone: z.boolean().default(false),
  raised: z.record(Id, TorPhaseRaised).default({}),
  undertakings: z.array(TorUndertakingPick).max(8).default([]),
});

// ── Consejo (reglas básicas pp. 104-108) ───────────────────────────────────

export const TorResistance = z.literal(TOR_RESISTANCES);
export const TorAttitude = z.enum(TOR_ATTITUDES);
export const TorCouncilOutcome = z.enum(TOR_COUNCIL_OUTCOMES);

/** Consejo en curso: la Presentación fija `timeLimit`; la Interacción suma éxitos. */
export const TorCouncil = z.object({
  goal: Text(300),
  audience: OptionalText(120).default(''),
  resistance: TorResistance,
  attitude: TorAttitude,
  timeLimit: z.int().min(1).max(30).nullable(),
  attempts: z.int().min(0).max(30),
  successes: z.int().min(0).max(99),
  introductionFailed: z.boolean(),
  spokespersonId: Id.nullable(),
});

// ── Misiones de Mecenas (Strider Mode pp. 5-7) ─────────────────────────────

export const TorQuestNumber = z.int().min(1).max(TOR_QUEST_COUNT);
export const TorQuestHow = z.enum(TOR_QUEST_HOWS);
export const TorQuestOutcome = z.enum(TOR_QUEST_OUTCOMES);

/** Misión en curso: de qué Mecenas, cuál de sus seis y lo que la mesa fue apuntando. */
export const TorQuest = z.object({
  patron: TorPatron,
  number: TorQuestNumber,
  /** Destino, respuestas del Mecenas, pistas… */
  notes: OptionalText(2000).default(''),
});
export const TorQuestDone = z.object({ patron: TorPatron, number: TorQuestNumber });

/** Papeles de viaje con 3-4 héroes (reglas básicas p. 109): quién ocupa cada uno. */
export const TorJourneyRole = z.enum(TOR_JOURNEY_ROLES);
export const TorJourneyRoles = z.object({
  guide: z.array(Id).max(4),
  hunter: z.array(Id).max(4),
  lookout: z.array(Id).max(4),
  scout: z.array(Id).max(4),
});
export type TorJourneyRoles = z.infer<typeof TorJourneyRoles>;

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
  /** Combate en curso; si lo guardado no encaja con el contrato, se pierde el combate y no la Compañía. */
  combat: TorCombat.nullable().default(null).catch(null),
  /** Fase de Comunidad en curso (`null` en la aventura). */
  fellowshipPhase: TorFellowshipPhase.nullable().default(null).catch(null),
  /** Consejo en curso (`null` si no hay ninguno). */
  council: TorCouncil.nullable().default(null).catch(null),
  /** Misión de Mecenas en curso y las que ya cumplieron. */
  quest: TorQuest.nullable().default(null).catch(null),
  questsDone: z.array(TorQuestDone).max(60).default([]).catch([]),
  /** Papeles de viaje (3-4 héroes): se recuerdan de un viaje al siguiente. */
  journeyRoles: TorJourneyRoles.nullable().default(null).catch(null),
  /** «Reforzar la comunidad»: +1 a la Comunidad hasta la próxima Fase. */
  strengthened: z.boolean().default(false),
  /** «Estudiar mapas»: +1 al dado de Proeza de los sucesos de viaje hasta la próxima Fase. */
  ponderedMaps: z.boolean().default(false),
  songs: z.array(TorSong).max(30).default([]),
  /** Adversarios propios guardados. */
  ownFoes: z.array(TorOwnFoe).max(TOR_MAX_OWN_FOES).default([]).catch([]),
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
  /** Combate en curso (`null` si no hay ninguno). */
  combat: TorCombatView.nullable(),
  fellowshipPhase: TorFellowshipPhase.nullable(),
  council: TorCouncil.nullable(),
  quest: TorQuest.nullable(),
  questsDone: z.array(TorQuestDone),
  /** Papeles de viaje guardados (`null` si aún no se asignaron). */
  journeyRoles: TorJourneyRoles.nullable(),
  strengthened: z.boolean(),
  ponderedMaps: z.boolean(),
  songs: z.array(TorSong),
  ownFoes: z.array(TorOwnFoe),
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
  /** `null` termina el viaje. */
  journey: TorJourneyUpdate.nullable().optional(),
  useFortuneTables: z.boolean().optional(),
  notes: OptionalText(4000).optional(),
  /** Canciones de la Compañía (marcar cantada, renombrar o borrar). */
  songs: z.array(TorSong).max(30).optional(),
  /** Adversarios propios guardados: la lista entera (para renombrar o borrar). */
  ownFoes: z.array(TorOwnFoe).max(TOR_MAX_OWN_FOES).optional(),
  /** Notas de la misión en curso (solo si hay una). */
  questNotes: OptionalText(2000).optional(),
  /** Papeles de viaje (3-4 héroes): un único Guía, todos cubiertos y nadie sin papel. */
  journeyRoles: TorJourneyRoles.nullable().optional(),
});

export const CreateTorHeroRequest = z.object({
  playerName: OptionalText(60).default(''),
  build: TorHeroBuild,
  /**
   * Heredero de un héroe con la reserva lista (10+): ocupa su lugar en la Compañía y recibe sus
   * reliquias (piezas con Recompensas: 1 desde 15 de reserva, 2 con 20).
   */
  heirOf: z
    .object({ parentId: Id, heirlooms: z.array(TorRewardTarget).max(2).default([]) })
    .optional(),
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
/** Nivel de riesgo de una tirada de habilidad: qué pasa si falla (reglas básicas, p. 130). */
export const TorRisk = z.enum(['standard', 'hazardous', 'foolish']);
export type TorRisk = z.infer<typeof TorRisk>;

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
  /** `shadow`: la causa un espíritu o un fantasma («Contra lo invisible»). */
  spirit: z.boolean().default(false),
  /** Es de noche o están bajo tierra («Oscuridad para oscuros asuntos»). */
  dark: z.boolean().default(false),
  /**
   * Virtud que el jugador elige usar en esta tirada. Las que inspiran o dan un éxito mágico ya gastan
   * la Esperanza; las que siempre valen no se eligen: se aplican solas.
   */
  virtue: TorRollVirtue.optional(),
  /** Qué intenta el héroe (para el registro). */
  intent: OptionalText(300).optional(),
  /** `skill`: qué pasa si falla. Sin él se juzga como riesgo normal. */
  risk: TorRisk.optional(),
  spendHope: z.boolean().default(false),
  /** Inspirado: la Esperanza da 2 dados. En viaje con «Andariego» se aplica solo. */
  inspired: z.boolean().default(false),
  journey: z.boolean().default(false),
  /** Tirada de Marcha (VIAJAR): hace avanzar el viaje en curso hasta el próximo suceso. */
  march: z.boolean().default(false),
  /**
   * La tirada de habilidad que pide el suceso de viaje pendiente: suma sus dados por el terreno y,
   * si es un Percance o un Atajo, cambia los días de viaje.
   */
  resolveEvent: z.boolean().default(false),
  inCombat: z.boolean().default(false),
  /** Tirada del consejo en curso: Presentación o Interacción (la actitud ya suma sus dados). */
  council: z.boolean().default(false),
  /** Un Defecto del héroe que empeora la tirada: la hace Desfavorecida (p. 141). */
  flaw: Text(80).optional(),
  /** Dados extra netos (objeto útil, terreno…). El apoyo de otro héroe va en `supportBy`. */
  modifierDice: z.int().min(-6).max(6).default(0),
  /**
   * `skill`: otro héroe apoya gastando 1 de Esperanza: (1d), o (2d) si quien tira es su Foco de
   * Comunidad (p. 20-21 y 55). Solo uno por tirada.
   */
  supportBy: Id.optional(),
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
  /** Sin él: el del hexágono donde va la Compañía si el viaje tiene ruta; si no, normal (`null`). */
  terrain: TorTerrain.nullable().optional(),
  /**
   * Héroe al que le pasa el suceso; en pareja, por defecto alterna. Con 3-4 héroes, el dado elige el
   * papel y este héroe solo cuenta si lo ocupa (si no, el primero que lo ocupa).
   */
  heroId: Id.optional(),
  manualRolls: TorManualRolls.optional(),
});

/** Otro daño serio a un héroe (p. 55): quienes lo tienen como Foco ganan 1 de Sombra. */
export const TorFocusHarm = z.enum(TOR_FOCUS_HARMS);
export const TorFocusHarmRequest = z.object({
  heroId: Id,
  note: OptionalText(300).optional(),
});
export const TorEyeRequest = z.object({
  /** Cambio manual (+ Sombra ganada fuera de combate, magia, criterio de la mesa…). */
  delta: z.int().min(-20).max(20).default(0),
  /** Vuelve al valor inicial (inicio de la Fase de Aventuras). */
  reset: z.boolean().default(false),
  reason: OptionalText(200).optional(),
});
export const TorRevelationRequest = z.object({ manualRolls: TorManualRolls.optional() });

// ── Descansos y daño fuera de combate (reglas básicas p. 71 y 134) ─────────

export const TorRest = z.enum(TOR_RESTS);
export const TorRestRequest = z.object({
  /** Corto: una hora a mediodía. Prolongado: dormir una noche. */
  kind: TorRest,
  /** Un lugar seguro y resguardado, no al borde del camino: además baja 1 la Fatiga. */
  refuge: z.boolean().default(false),
  /** Puntos de Comunidad que se gastan en la Esperanza de cada héroe. */
  fellowship: z.record(Id, z.int().min(0).max(30)).default({}),
});

export const TorHarmSource = z.enum(TOR_HARM_SOURCES);
export const TorHarmLevel = z.enum(TOR_HARM_LEVELS);
export const TorHarmRequest = z.object({
  heroId: Id,
  /** Frío, caída, fuego, asfixia o veneno. */
  source: TorHarmSource,
  /** Moderado, severo o atroz. */
  level: TorHarmLevel,
  note: OptionalText(300).optional(),
  manualRolls: TorManualRolls.optional(),
});

// ── Experiencia y Fase de Comunidad: peticiones ────────────────────────────

export const TorMilestoneRequest = z.object({
  milestone: TorMilestone,
  /** Héroes que lo ganan (por defecto, todos). «Objetivo personal»: exactamente uno. */
  heroIds: z.array(Id).min(1).max(4).optional(),
  note: OptionalText(200).optional(),
  /** Tarjeta que lo sugirió (para no ofrecerlo dos veces). */
  sourceEventId: Id.optional(),
});
export const TorFellowshipStartRequest = z.object({
  yule: z.boolean().default(false),
  /** Días de descanso (de una semana a una estación); Yule dura el invierno. */
  days: z.int().min(TOR_FELLOWSHIP_MIN_DAYS).max(TOR_FELLOWSHIP_MAX_DAYS).default(7),
  /** Refugio donde la pasan. */
  haven: OptionalText(120).optional(),
});
export const TorFellowshipShadowRequest = z.object({
  /** Cuánto estorbó a la Sombra la aventura: 0 (nada), 1, 2 o 3. */
  amount: z.int().min(0).max(3),
});
export const TorAdvanceRequest = z.object({
  heroId: Id,
  skills: z.array(TorSkill).max(18).default([]),
  proficiencies: z.array(TorProficiency).max(6).default([]),
  valour: TorRewardChoice.nullable().optional(),
  wisdom: TorVirtueChoice.nullable().optional(),
});
export const TorUndertakingRequest = z.object({
  undertaking: TorUndertaking,
  /** Quién la hace (obligatorio en Yule y en las que cambian la hoja). */
  heroId: Id.optional(),
  /** La gratuita que da una vocación de la Compañía. */
  free: z.boolean().default(false),
  patron: TorPatron.optional(),
  heirName: Text(80).optional(),
  /** Criar un heredero: Tesoro y puntos de Aventura que se invierten (1-5). */
  amount: z.int().min(1).max(TOR_HEIR_STEP).optional(),
  featureFrom: TorFeature.optional(),
  featureTo: TorFeature.optional(),
  songKind: TorSongKind.optional(),
  songTitle: Text(80).optional(),
});
export const TorFellowshipEndRequest = z.object({});

// ── Sombra y locura (reglas básicas pp. 137-141) ──────────────────────────

export const TorMadnessSource = z.enum(TOR_MADNESS_SOURCES);
export const TorBout = z.enum(TOR_BOUTS);

export const TorMadnessRequest = z.object({
  heroId: Id,
  /** De dónde vino la última Sombra; orienta las ideas de la tarjeta. */
  source: TorMadnessSource.optional(),
  /** Qué hizo el héroe al perder el control (para el registro). */
  description: OptionalText(500).optional(),
});
export const TorHardenWillRequest = z.object({ heroId: Id });

export const TorQuestStartRequest = z.object({
  /** Por defecto, el Mecenas de la Compañía; si no tiene, este pasa a serlo. */
  patron: TorPatron.optional(),
  how: TorQuestHow.default('roll'),
  /** Con `how: 'pick'`: la misión elegida (1-6). */
  number: TorQuestNumber.optional(),
  manualRolls: TorManualRolls.optional(),
});
export const TorQuestEndRequest = z.object({
  outcome: TorQuestOutcome,
  /** Cómo terminó (para el registro). */
  note: OptionalText(500).optional(),
});

/** Una opción fija o, si la mesa duda, dos opciones y la Tabla de Respuestas (Strider Mode p. 15). */
const tellingChoice = <T extends z.ZodType>(option: T) =>
  z.object({ likely: option, other: option });

export const TorCouncilStartRequest = z.object({
  goal: Text(300),
  audience: OptionalText(120).default(''),
  resistance: z.union([TorResistance, tellingChoice(TorResistance)]),
  attitude: z.union([TorAttitude, tellingChoice(TorAttitude)]).default('open'),
  manualRolls: TorManualRolls.optional(),
});
/** Solo hace falta elegir cuando se acabó el tiempo con algún éxito; antes, es retirarse. */
export const TorCouncilEndRequest = z.object({
  choice: z.enum(['failure', 'woe']).optional(),
});

// ── Combate: peticiones ────────────────────────────────────────────────────

export const TorFoeSpec = z
  .object({
    adversary: TorAdversary.optional(),
    /** Estadísticas propias (obligatorias si no es un adversario del libro). */
    stats: TorFoeStats.optional(),
    /** Nombre de un adversario propio guardado en la Compañía. */
    saved: Text(60).optional(),
    /** Guardar estas estadísticas propias, con su nombre, para otros combates. */
    keep: z.boolean().optional(),
    name: OptionalText(60).optional(),
    count: z.int().min(1).max(TOR_MAX_FOES).default(1),
    /** «Odio» opcional de algunos adversarios (pueblo odiado). */
    hatred: TorCulture.nullable().optional(),
  })
  .refine((f) => f.adversary !== undefined || f.stats !== undefined || f.saved !== undefined, {
    error: 'Indica un adversario del libro, uno guardado o sus estadísticas.',
  });

export const TorCombatStartRequest = z.object({
  foes: z.array(TorFoeSpec).min(1).max(10),
  description: OptionalText(300).optional(),
  darkness: z.boolean().default(false),
  sunlight: z.boolean().default(false),
  /** Los héroes llevan antorchas u otro fuego. */
  fire: z.boolean().default(false),
  /** Bajo tierra o en un sitio estrecho, como dentro de un edificio. */
  cramped: z.boolean().default(false),
  /** Postura inicial por héroe (por defecto, Abierta). */
  stances: z.record(Id, TorStance).default({}),
  /** Refuerzos: se suman al combate en curso. Sin combate, empiezan uno. */
  join: z.boolean().default(false),
});
export const TorCombatStanceRequest = z.object({
  stances: z.record(Id, TorStance),
  /** Permite Retaguardia aunque falte cobertura (el terreno lo justifica). */
  force: z.boolean().default(false),
});
export const TorCombatAttackRequest = z.object({
  heroId: Id,
  /** Por defecto, el adversario trabado con el héroe o el primero en pie. */
  foeId: TorFoeId.optional(),
  /** Por defecto, el arma con más dados que encaje con la postura. */
  weapon: TorAttackWeapon.optional(),
  twoHanded: z.boolean().optional(),
  spendHope: z.boolean().default(false),
  inspired: z.boolean().default(false),
  modifierDice: z.int().min(-6).max(6).default(0),
  favoured: z.boolean().default(false),
  illFavoured: z.boolean().default(false),
  /** Orden preferido para gastar iconos (si no, el que más daño hace). */
  specials: z.array(TorHeroSpecial).max(6).optional(),
  /** Huir (Defensiva o Escaramuza con tirada; Retaguardia sin ella). */
  escape: z.boolean().default(false),
  /** Andanada inicial a distancia, antes del cuerpo a cuerpo. */
  volley: z.boolean().default(false),
  /** Virtud que el jugador elige usar en este ataque. */
  virtue: TorRollVirtue.optional(),
  manualRolls: TorManualRolls.optional(),
});
export const TorCombatFoesRequest = z.object({
  /** Solo este adversario; sin él, actúan todos y empieza la ronda siguiente. */
  foeId: TorFoeId.optional(),
  /** Con `foeId`: un único ataque contra este héroe (o con este ataque). */
  heroId: Id.optional(),
  attack: Text(40).optional(),
  volley: z.boolean().default(false),
  modifierDice: z.int().min(-6).max(6).default(0),
  /** Héroes que aceptan retroceder para perder la mitad de Aguante. */
  knockback: z.array(Id).max(4).default([]),
  /** Héroes que gastan Esperanza en su tirada de Protección. */
  protectionHope: z.array(Id).max(4).default([]),
  /** Pasar de ronda al terminar (por defecto, si actúan todos). */
  advance: z.boolean().optional(),
});
export const TorCombatTaskRequest = z.object({
  heroId: Id,
  task: TorCombatTask,
  skill: TorSkill.optional(),
  /** «Proteger a un compañero»: a quién. */
  targetHeroId: Id.optional(),
  /** «Corto de entendederas»: qué troll. */
  foeId: TorFoeId.optional(),
  /** Virtud que el jugador elige usar en esta tirada. */
  virtue: TorRollVirtue.optional(),
  /** Como acción secundaria, además de atacar: solo si una Virtud lo permite. */
  secondary: z.boolean().default(false),
  spendHope: z.boolean().default(false),
  inspired: z.boolean().default(false),
  modifierDice: z.int().min(-6).max(6).default(0),
  favoured: z.boolean().default(false),
  illFavoured: z.boolean().default(false),
  manualRolls: TorManualRolls.optional(),
});
export const TorCombatRoundRequest = z.object({});
export const TorCombatEndRequest = z.object({
  /** Por defecto: victoria si no queda nadie en pie, huida o derrota si no quedan héroes. */
  outcome: TorCombatOutcome.optional(),
});

const FeatRoll = z.object({ mode: FeatMode, rolled: z.array(FeatFace), kept: FeatFace });
const EyeChange = z.object({
  from: z.int(),
  to: z.int(),
  threshold: z.int(),
  hunt: z.boolean(),
});
/** Virtudes del héroe que contaron en la tirada. */
const VirtuesUsed = z.array(TorVirtue).default([]);
/** Héroes que ganan menos Fatiga que los demás, y por qué Virtud. */
const FatigueReliefs = z
  .array(z.object({ heroId: Id, heroName: z.string(), fatigue: z.int(), virtue: TorVirtue }))
  .default([]);

/** Cómo va el consejo tras una tirada (Presentación o Interacción). */
export const TorCouncilProgress = z.object({
  stage: z.enum(['introduction', 'interaction']),
  gained: z.int(),
  successes: z.int(),
  resistance: z.int(),
  attempts: z.int(),
  timeLimit: z.int(),
  attitudeDice: z.int(),
  result: z.enum(['success', 'timeUp', 'disaster']).nullable(),
});
/** Lo que avanzó una Tirada de Marcha. */
export const TorMarch = z.object({
  advance: z.int(),
  from: z.int(),
  to: z.int(),
  hexes: z.int(),
  legEnd: z.int(),
  /** Llegó al final de la etapa (no hay suceso: toca la Fatiga de la llegada). */
  arrived: z.boolean(),
  /** Y era la última: el viaje termina. */
  finished: z.boolean(),
  /** Días de este tramo y días de viaje tras él. */
  days: z.int(),
  totalDays: z.int(),
  /** Zona Peligrosa en la que entra la Compañía. */
  peril: TorPerilousArea.nullable().default(null),
  mounted: z.boolean().default(false),
  /** Marcha forzada: Fatiga que gana cada héroe, y quién gana menos. */
  forced: z.boolean().default(false),
  fatigue: z.int().default(0),
  reliefs: FatigueReliefs,
});

/** Cómo se resolvió un suceso de viaje. */
export const TorJourneyEventOutcome = z.object({
  eventId: Id,
  event: JourneyEvent,
  applies: z.boolean(),
  days: z.int(),
  totalDays: z.int(),
  effect: z.enum(['wound', 'shadow', 'fatigue', 'noFatigue', 'hope']).nullable(),
  amount: z.int(),
  /** Para toda la Compañía (Desesperanza y Visión gozosa en grupo). */
  everyone: z.boolean(),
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
  /** Tirada de Marcha: cuánto avanzó el viaje. */
  march: TorMarch.nullable().default(null),
  /** Tirada que resuelve un suceso de viaje. */
  journeyEvent: TorJourneyEventOutcome.nullable().default(null),
  /** Tirada del consejo: cómo va. */
  council: TorCouncilProgress.nullable().default(null),
  /** Apoyo de otro héroe: quién, cuántos dados y si era porque quien tira es su Foco. */
  support: z
    .object({ heroId: Id, heroName: z.string(), dice: z.int(), focus: z.boolean() })
    .nullable()
    .default(null),
  virtues: VirtuesUsed,
  /** Sombra que costó la Virtud elegida («Valor desesperado»). */
  virtueShadow: z.int().default(0),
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
  /** Hexágono del viaje donde ocurre (si hay un viaje contado). */
  hex: z.int().nullable().default(null),
  /** +1 al dado de Proeza por «Estudiar mapas». */
  featBonus: z.int().default(0),
  /** Tabla básica (2+ héroes): Fatiga para todos; Desesperanza y Visión gozosa, para todos. */
  group: z.boolean().default(false),
  /** Con 3-4 héroes: el papel objetivo, el dado que lo eligió y quiénes lo ocupan. */
  role: TorJourneyRole.nullable().default(null),
  targetDie: z.int().nullable().default(null),
  targets: z.array(Id).default([]),
  /** «Memoria de los días antiguos»: se tiró como en Tierras Fronterizas. */
  remembered: z.boolean().default(false),
  reliefs: FatigueReliefs,
});
export const TorEyeValue = z.object({
  action: z.literal('eye'),
  eye: EyeChange,
  reset: z.boolean(),
});
const PointsChange = z.object({ from: z.int(), to: z.int() });

export const TorRestValue = z.object({
  action: z.literal('rest'),
  kind: TorRest,
  refuge: z.boolean(),
  /** Puntos de Comunidad gastados y los que quedan. */
  fellowship: z.int(),
  fellowshipLeft: z.int(),
  heroes: z.array(
    z.object({
      heroId: Id,
      heroName: z.string(),
      endurance: PointsChange,
      hope: PointsChange,
      fatigue: PointsChange,
      virtues: VirtuesUsed,
    }),
  ),
});
export const TorHarmValue = z.object({
  action: z.literal('harm'),
  heroId: Id,
  heroName: z.string(),
  source: TorHarmSource,
  level: TorHarmLevel,
  feat: FeatRoll,
  endurance: PointsChange,
  unharmed: z.boolean(),
  wound: z.enum(TOR_WOUNDS).nullable(),
  wounded: z.boolean(),
  injuryDays: z.int().nullable(),
  /** Hay que atenderlo antes de una hora o muere (p. 101). */
  dying: z.boolean(),
  virtues: VirtuesUsed,
});

export const TorMilestoneValue = z.object({
  action: z.literal('milestone'),
  milestone: TorMilestone,
  skillPoints: z.int(),
  adventurePoints: z.int(),
  heroes: z.array(
    z.object({
      heroId: Id,
      heroName: z.string(),
      skillPoints: PointsChange,
      adventurePoints: PointsChange,
    }),
  ),
  sourceEventId: Id.nullable(),
});
export const TorFellowshipStartValue = z.object({
  action: z.literal('fellowshipStart'),
  yule: z.boolean(),
  days: z.int(),
  haven: z.string(),
  heroes: z.array(
    z.object({
      heroId: Id,
      heroName: z.string(),
      hope: PointsChange,
      endurance: PointsChange,
      fatigue: PointsChange,
      wounded: z.boolean(),
      injuryDays: z.int().nullable(),
      skillPoints: PointsChange,
      age: PointsChange.nullable(),
    }),
  ),
  /** Comunidad al empezar (se recupera entera). */
  fellowship: z.int(),
});
export const TorFellowshipShadowValue = z.object({
  action: z.literal('fellowshipShadow'),
  amount: z.int(),
  heroes: z.array(
    z.object({ heroId: Id, heroName: z.string(), removed: z.int(), shadow: PointsChange }),
  ),
});
export const TorAdvanceValue = z.object({
  action: z.literal('advance'),
  heroId: Id,
  heroName: z.string(),
  skills: z.array(z.object({ skill: TorSkill, from: z.int(), to: z.int(), cost: z.int() })),
  proficiencies: z.array(
    z.object({ proficiency: TorProficiency, from: z.int(), to: z.int(), cost: z.int() }),
  ),
  valour: z
    .object({ from: z.int(), to: z.int(), cost: z.int(), reward: TorRewardChoice })
    .nullable(),
  wisdom: z
    .object({ from: z.int(), to: z.int(), cost: z.int(), virtue: TorVirtueChoice })
    .nullable(),
  skillPoints: PointsChange,
  adventurePoints: PointsChange,
});
export const TorUndertakingValue = z.object({
  action: z.literal('undertaking'),
  undertaking: TorUndertaking,
  free: z.boolean(),
  heroId: Id.nullable(),
  heroName: z.string().nullable(),
  patron: TorPatron.nullable(),
  heir: z.object({ name: z.string(), amount: z.int(), reserve: PointsChange }).nullable(),
  feature: z.object({ from: TorFeature, to: TorFeature }).nullable(),
  song: z.object({ kind: TorSongKind, title: z.string() }).nullable(),
  shadowScars: PointsChange.nullable(),
  adventurePoints: PointsChange.nullable(),
  treasure: PointsChange.nullable(),
});
export const TorFellowshipEndValue = z.object({
  action: z.literal('fellowshipEnd'),
  eyeAfter: z.int(),
  songs: z.int(),
});

const TellingInfo = z.object({
  face: FeatFace,
  answer: z.enum(['yes', 'no']),
  extreme: z.boolean(),
});
export const TorCouncilStartValue = z.object({
  action: z.literal('councilStart'),
  goal: z.string(),
  audience: z.string(),
  resistance: TorResistance,
  attitude: TorAttitude,
  /** Tirada de la Tabla si la mesa dudaba: ¿la opción probable? */
  resistanceTelling: TellingInfo.nullable(),
  attitudeTelling: TellingInfo.nullable(),
});
export const TorCouncilEndValue = z.object({
  action: z.literal('councilEnd'),
  outcome: TorCouncilOutcome,
  goal: z.string(),
  audience: z.string(),
  resistance: z.int(),
  successes: z.int(),
  attempts: z.int(),
  timeLimit: z.int().nullable(),
  withdrawn: z.boolean(),
});

export const TorMadnessValue = z.object({
  action: z.literal('madness'),
  heroId: Id,
  heroName: z.string(),
  shadowPath: z.string(),
  flaw: z.string(),
  step: z.int(),
  removed: z.int(),
  source: TorMadnessSource.nullable(),
  bout: TorBout,
  lastStep: z.boolean(),
});
export const TorHardenWillValue = z.object({
  action: z.literal('hardenWill'),
  heroId: Id,
  heroName: z.string(),
  removed: z.int(),
  scars: z.int(),
});
export const TorQuestStartValue = z.object({
  action: z.literal('questStart'),
  patron: TorPatron,
  number: TorQuestNumber,
  how: TorQuestHow,
  /** El dado de Éxito, si se tiró. */
  die: z.int().nullable(),
  /** La Compañía no tenía Mecenas y este pasó a serlo. */
  adopted: z.boolean(),
});
export const TorQuestEndValue = z.object({
  action: z.literal('questEnd'),
  patron: TorPatron,
  number: TorQuestNumber,
  outcome: TorQuestOutcome,
});

/** Sombra por el Foco (p. 55): el héroe dañado y quienes lo tienen como Foco. */
export const TorFocusShadowValue = z.object({
  action: z.literal('focusShadow'),
  heroId: Id,
  heroName: z.string(),
  reason: TorFocusHarm,
  heroes: z.array(z.object({ heroId: Id, heroName: z.string(), shadow: PointsChange })),
  /** Fuera de combate, la Sombra ganada sube el Ojo (Strider Mode p. 13). */
  eye: EyeChange.nullable(),
});

export const TorRevelationValue = z.object({
  action: z.literal('revelation'),
  face: FeatFace,
  entry: z.int().min(0).max(11),
  /** Conciencia del Ojo tras el episodio (vuelve al valor inicial). */
  eyeAfter: z.int(),
});

// ── Combate: valores ───────────────────────────────────────────────────────

const TorFoeRef = z.object({
  id: TorFoeId,
  adversary: TorAdversary.nullable(),
  name: z.string(),
  ordinal: z.int(),
});
const TorRollResult = z.object({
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
  hopeBonus: z.int(),
});
const TorFoeRoll = z.object({
  feat: FeatRoll,
  dice: z.int(),
  successDice: z.array(z.int()),
  counted: z.array(z.int()),
  icons: z.int(),
  total: z.int(),
  tn: z.int(),
  success: z.boolean(),
  automatic: z.literal('eye').nullable(),
});
const FromTo = z.object({ from: z.int(), to: z.int() });

export const TorCombatStartValue = z.object({
  action: z.literal('combatStart'),
  round: z.int(),
  description: z.string(),
  foes: z.array(TorFoeRef),
  /** Llegaron a un combate en marcha. */
  joined: z.boolean().optional(),
  /** Reducido a una mesa pequeña (D35): cuántos héroes hay y cuántos pide el libro. */
  adjusted: z.object({ heroes: z.int(), table: z.int(), missing: z.int() }).optional(),
});
export const TorCombatStanceValue = z.object({
  action: z.literal('combatStance'),
  round: z.int(),
  changes: z.array(z.object({ heroId: Id, heroName: z.string(), from: TorStance, to: TorStance })),
});
export const TorCombatAttackValue = z.object({
  action: z.literal('combatAttack'),
  heroId: Id,
  heroName: z.string(),
  foe: TorFoeRef.nullable(),
  weapon: TorAttackWeapon.nullable(),
  stance: TorStance,
  escape: z.boolean(),
  escaped: z.boolean(),
  roll: TorRollResult.nullable(),
  hopeSpent: z.int(),
  snakeSpeed: z.boolean(),
  specials: z.array(z.union([TorHeroSpecial, z.literal('free')])),
  piercing: z.boolean(),
  damage: z.int(),
  toughness: z.boolean(),
  protection: z.object({ roll: TorFoeRoll, extraDice: z.int() }).nullable(),
  change: z
    .object({ endurance: FromTo, pool: FromTo, wounds: z.int(), status: TorFoeStatus })
    .nullable(),
  virtues: VirtuesUsed,
});
export const TorCombatFoeAttackValue = z.object({
  action: z.literal('combatFoeAttack'),
  foe: TorFoeRef,
  heroId: Id,
  heroName: z.string(),
  attack: z.string(),
  ranged: z.boolean(),
  roll: TorFoeRoll,
  fell: z.array(TorFellAbility),
  poolSpent: z.int(),
  specials: z.array(z.union([z.enum(TOR_FOE_SPECIALS), z.literal('heavy-blow')])),
  piercing: z.boolean(),
  damage: z.int(),
  knockback: z.boolean(),
  endurance: FromTo,
  protection: TorRollResult.nullable(),
  wound: z.enum(TOR_WOUNDS).nullable(),
  injuryDays: z.int().nullable(),
  poisoned: z.boolean(),
  seized: z.boolean(),
  shieldBroken: z.boolean(),
  virtues: VirtuesUsed,
});
export const TorCombatFellValue = z.object({
  action: z.literal('combatFell'),
  foe: TorFoeRef,
  ability: TorFellAbility,
  pool: FromTo,
  heroes: z.array(
    z.object({
      heroId: Id,
      heroName: z.string(),
      roll: TorRollResult,
      shadowGained: z.int(),
      daunted: z.boolean(),
      asleep: z.boolean(),
      virtues: VirtuesUsed,
    }),
  ),
  restored: z.array(TorFoeRef),
});
export const TorCombatRoundValue = z.object({
  action: z.literal('combatRound'),
  round: z.int(),
  changes: z.array(z.object({ foe: TorFoeRef, change: z.enum(TOR_ROUND_CHANGES), pool: z.int() })),
  morale: z.array(
    z.object({
      pool: TorFoePool,
      chance: TellingChance,
      face: FeatFace,
      answer: z.enum(['yes', 'no']),
      result: z.enum(['fled', 'surrendered', 'hold']),
      foes: z.array(TorFoeRef),
    }),
  ),
});
export const TorCombatTaskValue = z.object({
  action: z.literal('combatTask'),
  heroId: Id,
  heroName: z.string(),
  task: TorCombatTask,
  skill: TorSkill,
  roll: TorRollResult,
  hopeSpent: z.int(),
  foes: z.array(TorFoeRef),
  targetHeroId: Id.nullable(),
  stances: z.array(TorStance),
  dice: z.int(),
  /** Fue una acción secundaria: aún puede atacar esta ronda. */
  secondary: z.boolean().default(false),
  virtues: VirtuesUsed,
});
export const TorCombatEndValue = z.object({
  action: z.literal('combatEnd'),
  outcome: TorCombatOutcome,
  rounds: z.int(),
  foes: z.array(TorFoeRef.extend({ status: TorFoeStatus })),
  healed: z.array(Id),
  dying: z.array(Id),
  /** «Desafío»: Aguante que recuperan al acabar. */
  recovered: z.array(z.object({ heroId: Id, heroName: z.string(), endurance: FromTo })).default([]),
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
  TorRestRequest.extend({ action: z.literal('rest') }),
  TorHarmRequest.extend({ action: z.literal('harm') }),
  TorCombatStartRequest.extend({ action: z.literal('combatStart') }),
  TorCombatStanceRequest.extend({ action: z.literal('combatStance') }),
  TorCombatAttackRequest.extend({ action: z.literal('combatAttack') }),
  TorCombatFoesRequest.extend({ action: z.literal('combatFoeAttack') }),
  TorCombatFoesRequest.extend({ action: z.literal('combatFell') }),
  TorCombatFoesRequest.extend({ action: z.literal('combatRound') }),
  TorCombatTaskRequest.extend({ action: z.literal('combatTask') }),
  TorCombatEndRequest.extend({ action: z.literal('combatEnd') }),
  TorMilestoneRequest.extend({ action: z.literal('milestone') }),
  TorFellowshipStartRequest.extend({ action: z.literal('fellowshipStart') }),
  TorFellowshipShadowRequest.extend({ action: z.literal('fellowshipShadow') }),
  TorAdvanceRequest.extend({ action: z.literal('advance') }),
  TorUndertakingRequest.extend({ action: z.literal('undertaking') }),
  TorFellowshipEndRequest.extend({ action: z.literal('fellowshipEnd') }),
  TorCouncilStartRequest.extend({ action: z.literal('councilStart') }),
  TorMadnessRequest.extend({ action: z.literal('madness') }),
  TorHardenWillRequest.extend({ action: z.literal('hardenWill') }),
  TorQuestStartRequest.extend({ action: z.literal('questStart') }),
  TorQuestEndRequest.extend({ action: z.literal('questEnd') }),
  TorFocusHarmRequest.extend({
    action: z.literal('focusShadow'),
    reason: TorFocusHarm.default('harm'),
    /** Saltó sola: el Foco quedó Herido en combate o sufrió un ataque de locura. */
    automatic: z.boolean().default(false),
  }),
  TorCouncilEndRequest.extend({
    action: z.literal('councilEnd'),
    /** Terminó solo, tras la tirada que lo ganó o lo hundió. */
    automatic: z.boolean().default(false),
  }),
]);
export const SystemRollValue = z.discriminatedUnion('action', [
  TorRollValue,
  TorTellingValue,
  TorLoreValue,
  TorFortuneValue,
  TorJourneyEventValue,
  TorEyeValue,
  TorRevelationValue,
  TorRestValue,
  TorHarmValue,
  TorCombatStartValue,
  TorCombatStanceValue,
  TorCombatAttackValue,
  TorCombatFoeAttackValue,
  TorCombatFellValue,
  TorCombatRoundValue,
  TorCombatTaskValue,
  TorCombatEndValue,
  TorMilestoneValue,
  TorFellowshipStartValue,
  TorFellowshipShadowValue,
  TorAdvanceValue,
  TorUndertakingValue,
  TorFellowshipEndValue,
  TorCouncilStartValue,
  TorCouncilEndValue,
  TorMadnessValue,
  TorHardenWillValue,
  TorQuestStartValue,
  TorQuestEndValue,
  TorFocusShadowValue,
]);
export type SystemRollInput = z.infer<typeof SystemRollInput>;
export type SystemRollValue = z.infer<typeof SystemRollValue>;
