/**
 * Esquemas del oráculo (docs/01-arquitectura.md §1.5–1.6).
 * Las peticiones validan lo que entra por REST y por las tools MCP; los resultados describen lo
 * que devuelve el motor, para generar OpenAPI y los `outputSchema` de MCP desde una sola fuente.
 */
import {
  CHAOS_ADJUSTMENT_MODES,
  CHAOS_FLAVORS,
  EVENT_FOCI,
  EVENT_FOCUS_POLICIES,
  FATE_ANSWERS,
  FATE_METHODS,
  FOCUS_TABLES,
  LIST_KINDS,
  MEANING_FAMILIES,
  ODDS,
  PROGRESS_KINDS,
  RULE_IDS,
  RULE_PRESETS,
  SCENE_ADJUSTMENTS,
  TRACK_LENGTHS,
} from '@gme/engine';
import { z } from 'zod';

// ── Primitivas ──────────────────────────────────────────────────────────────

export const Id = z.uuid();
export const Odds = z.enum(ODDS);
export const ChaosFactor = z.literal([1, 2, 3, 4, 5, 6, 7, 8, 9]);
export const FateMethod = z.enum(FATE_METHODS);
export const FateAnswer = z.enum(FATE_ANSWERS);
export const ChaosFlavor = z.enum(CHAOS_FLAVORS);
export const ChaosAdjustmentMode = z.enum(CHAOS_ADJUSTMENT_MODES);
export const EventFocus = z.enum(EVENT_FOCI);
export const EventFocusPolicy = z.enum(EVENT_FOCUS_POLICIES);
export const FocusTableId = z.enum(FOCUS_TABLES);
export const ListKind = z.enum(LIST_KINDS);
export const MeaningFamily = z.enum(MEANING_FAMILIES);
export const SceneAdjustment = z.enum(SCENE_ADJUSTMENTS);
export const RuleId = z.enum(RULE_IDS);
export const RulePreset = z.enum(RULE_PRESETS);
export const TrackLength = z.literal([...TRACK_LENGTHS]);
/** Cómo avanza un Marcador de progreso (docs/02 §2.9). */
export const TrackProgressKind = z.enum(PROGRESS_KINDS);
/** Lo que se anota a mano: avance normal o Punto crítico (que marca la fase). */
export const ManualProgressKind = z.enum(['progress', 'flashpoint']);

/** Tiradas de dados físicos introducidas por el jugador; el servidor las marca como `manual`. */
export const ManualRolls = z.array(z.int().min(1).max(100)).min(1).max(12);

/** Texto libre no vacío. Postgres no admite `\u0000` en `jsonb`, así que se rechaza en el borde. */
export const Text = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine((s) => !s.includes('\u0000'), { error: 'El texto contiene caracteres no válidos.' });

/** Como `Text`, pero admite cadena vacía (notas, resúmenes). */
export const OptionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .refine((s) => !s.includes('\u0000'), { error: 'El texto contiene caracteres no válidos.' });

// ── Traza y resultado ──────────────────────────────────────────────────────

export const TraceParam = z.union([z.string(), z.number(), z.boolean(), z.null()]);
export const TraceStep = z.object({ rule: RuleId, params: z.record(z.string(), TraceParam) });
export const DiceRoll = z.object({
  sides: z.int().positive(),
  result: z.int().positive(),
  purpose: z.string(),
});

export const outcome = <T extends z.ZodType>(value: T) =>
  z.object({ value, rolls: z.array(DiceRoll), trace: z.array(TraceStep) });

// ── Ajustes de reglas ──────────────────────────────────────────────────────

/** Aventura escrita de antemano (p. 156–165): con su Disminuidor («1/3»), si lo hay. */
export const PreparedAdventure = z.object({
  enabled: z.boolean(),
  diminisher: z.string().max(20).nullable(),
});

export const RuleSettings = z.object({
  fateMethod: FateMethod,
  chaosFlavor: ChaosFlavor,
  chaosAdjustment: ChaosAdjustmentMode,
  eventFocusPolicy: EventFocusPolicy,
  onEmptyListLine: z.enum(['ask', 'reroll']),
  sceneBoundaries: z.enum(['interest', 'timeOrLocation', 'narrativeShift', 'mood']),
  perilPoints: z.object({
    enabled: z.boolean(),
    quantity: z.int().min(0).max(10),
    replenishEachSession: z.boolean(),
  }),
  preparedAdventure: PreparedAdventure,
  startingChaosFactor: ChaosFactor,
});

// ── Peticiones (REST /api/v1 y tools MCP) ───────────────────────────────────

const AdventureScoped = z.object({ adventureId: Id, manualRolls: ManualRolls.optional() });

export const AskFateQuestionRequest = AdventureScoped.extend({
  question: Text(500),
  odds: Odds,
  method: FateMethod.optional(),
  asRpgRule: z.boolean().optional(),
  degreesOfSuccess: z.boolean().optional(),
});

export const GenerateRandomEventRequest = AdventureScoped.extend({
  /** Qué está pasando; ayuda a interpretar el evento. */
  context: Text(1000).optional(),
  /** Solo si la política de la campaña permite elegir el foco ahora. */
  focus: EventFocus.optional(),
  meaningTableId: Text(200).optional(),
});

export const RollMeaningRequest = AdventureScoped.extend({ tableId: Text(200) });

export const FirstSceneStrategy = z.enum(['idea', 'randomEvent', 'meaning', 'fourW']);

export const StartFirstSceneRequest = AdventureScoped.extend({
  strategy: FirstSceneStrategy,
  idea: Text(2000).optional(),
  /** Tablas para "Inspírame" (`meaning`); por defecto, Actions y Descriptions. */
  meaningTableIds: z.array(Text(200)).min(1).max(4).optional(),
});

/** Listas que se ponen en uso, una por tipo como mucho (p. 169). */
export const ListsInUse = z.array(Id).min(1).max(LIST_KINDS.length);

export const TestExpectedSceneRequest = AdventureScoped.extend({
  expectedScene: Text(2000),
  /** Con varias listas: las que usa esta escena, si cambian. */
  useLists: ListsInUse.optional(),
});

export const ListUpdate = z.discriminatedUnion('op', [
  /** Otra entrada para un elemento que ya existe (máximo 3). */
  z.object({ op: z.literal('reinforce'), list: ListKind, elementId: Id }),
  z.object({
    op: z.literal('create'),
    list: ListKind,
    name: Text(200),
    notes: OptionalText(2000).optional(),
  }),
  z.object({
    op: z.literal('remove'),
    list: ListKind,
    elementId: Id,
    /** Con varias listas: lo quita de todas las de su tipo, no solo de la que está en uso. */
    everywhere: z.boolean().optional(),
  }),
]);

/** Progreso anotado en un Marcador de progreso: a mano o en el cierre de escena. */
export const TrackProgressChange = z.object({
  trackId: Id,
  kind: ManualProgressKind.default('progress'),
  /** El libro da 2 por avance o Punto crítico; las tiradas de descubrimiento, 1–3. */
  points: z.int().min(1).max(3).default(2),
});

/** Cambio del contador de una Escena programada en el cierre de escena (p. 154). */
export const KeyedCounterChange = z.object({
  keyedId: Id,
  delta: z
    .int()
    .min(-5)
    .max(5)
    .refine((delta) => delta !== 0, { error: 'El cambio del contador no puede ser 0.' }),
});

/**
 * Cierre de escena (docs/02 §2.7). El progreso de los marcadores que se anota aquí dispara sus
 * Puntos críticos y su Conclusión al empezar la escena siguiente (p. 135). Los contadores de las
 * escenas programadas se ajustan y sus condiciones se comprueban al cerrar (p. 150).
 */
export const EndSceneRequest = AdventureScoped.extend({
  /** Una o dos líneas para el diario; vacío = sin entrada. */
  summary: OptionalText(5000).default(''),
  /** Obligatorio salvo con ajuste de caos aleatorio. */
  pcInControl: z.boolean().optional(),
  listUpdates: z.array(ListUpdate).max(50).default([]),
  trackProgress: z.array(TrackProgressChange).max(100).default([]),
  keyedCounters: z.array(KeyedCounterChange).max(20).default([]),
});

export const NpcBehaviorRequest = AdventureScoped.extend({
  npcElementId: Id.optional(),
  expectedAction: Text(500),
  odds: Odds,
});

export const NpcStatisticRequest = AdventureScoped.extend({
  npcElementId: Id.optional(),
  statistic: Text(100),
  expectedValue: z.number(),
  odds: Odds,
});

export const DiscoveryCheckRequest = AdventureScoped.extend({
  trackId: Id,
  odds: Odds.refine((odds) => ODDS.indexOf(odds) >= ODDS.indexOf('fiftyFifty'), {
    error: 'Una prueba de descubrimiento necesita una probabilidad de 50/50 o mayor.',
  }),
  /** Tabla para interpretar el hallazgo (p. 136); por defecto, Acciones. */
  meaningTableId: Text(200).optional(),
});

export const RollDiceRequest = z.object({
  adventureId: Id,
  expression: Text(100),
  /** Para qué es la tirada ("Ataque con espada"). */
  label: Text(100).optional(),
});

/** Máximo de caracteres de una narración del GM (D15). */
export const NARRATION_MAX = 2000;

/**
 * Narración del GM (D15): texto para leer en voz alta en la Mesa. Admite el marcado neutro
 * (`[pausa]`, `[susurro]`…), que cada voz traduce y la tarjeta no muestra.
 */
export const NarrateRequest = z.object({
  adventureId: Id,
  text: Text(NARRATION_MAX),
});

// ── Resultados del motor ───────────────────────────────────────────────────

export const FateCell = z.object({
  exceptionalYes: z.int().nullable(),
  yes: z.int(),
  exceptionalNo: z.int().nullable(),
});

export const FateQuestionResult = z.object({
  answer: FateAnswer,
  rawAnswer: FateAnswer,
  method: FateMethod,
  odds: Odds,
  chaosFactor: ChaosFactor,
  effectiveChaosFactor: ChaosFactor,
  chart: z.object({ roll: z.int(), cell: FateCell }).nullable(),
  check: z
    .object({ dice: z.tuple([z.int(), z.int()]), modifier: z.int(), total: z.int() })
    .nullable(),
  randomEvent: z.object({ triggered: z.boolean(), suppressed: z.boolean() }),
});

export const ListRollResult = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('element'), elementId: z.string(), line: z.int() }),
  z.object({ kind: z.literal('choose'), line: z.int() }),
  z.object({ kind: z.literal('emptyList') }),
]);

export const MeaningResult = z.object({
  tableId: z.string(),
  family: MeaningFamily,
  words: z.tuple([z.string(), z.string()]),
  rolls: z.tuple([z.int(), z.int()]),
  doubled: z.boolean(),
});

export const RandomEventResult = z.object({
  focus: EventFocus,
  rolledFocus: EventFocus.nullable(),
  focusRoll: z.int().nullable(),
  chosen: z.boolean(),
  emptyListFallback: z.boolean(),
  listKind: ListKind.nullable(),
  listPick: ListRollResult.nullable(),
  meaning: MeaningResult.nullable(),
  plotArmor: z.boolean(),
});

export const SceneTestResult = z.object({
  roll: z.int(),
  type: z.enum(['expected', 'altered', 'interrupt']),
  startsWithRandomEvent: z.boolean(),
});

export const SceneAdjustmentResult = z.object({
  adjustments: z.array(SceneAdjustment),
  madeTwo: z.boolean(),
  conflictDropped: z.boolean(),
});

export const ChaosAdjustment = z.object({
  before: ChaosFactor,
  after: ChaosFactor,
  delta: z.union([z.literal(-1), z.literal(0), z.literal(1)]),
  clamped: z.boolean(),
});

export const NpcBehaviorResult = z.object({
  fate: FateQuestionResult,
  guidance: z.enum([
    'expectedAction',
    'expectedActionIntensified',
    'nextMostExpected',
    'oppositeOrNextIntensified',
  ]),
  suggestMeaningRoll: z.boolean(),
  additionalAction: z.boolean(),
});

export const NpcStatisticResult = z.object({
  fate: FateQuestionResult,
  multiplier: z.number(),
  suggestedValue: z.number(),
  specialCondition: z.boolean(),
});

export const ProgressTrack = z.object({
  length: TrackLength,
  points: z.int().min(0),
  flashpointInPhase: z.array(z.boolean()),
  discoveryBlockedThisScene: z.boolean(),
  status: z.enum(['active', 'concluded']),
});

export const DiceTerm = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('dice'),
    sign: z.union([z.literal(1), z.literal(-1)]),
    count: z.int().positive(),
    sides: z.int().positive(),
    keep: z.object({ which: z.enum(['highest', 'lowest']), n: z.int().positive() }).optional(),
  }),
  z.object({
    type: z.literal('constant'),
    sign: z.union([z.literal(1), z.literal(-1)]),
    value: z.int().nonnegative(),
  }),
]);

export const DiceResult = z.object({
  expression: z.string(),
  terms: z.array(
    z.object({
      term: DiceTerm,
      rolls: z.array(z.int()),
      kept: z.array(z.int()),
      subtotal: z.int(),
    }),
  ),
  total: z.int(),
});

/** La narración sin marcado y cuántos caracteres se leen en voz alta. */
export const NarrationResult = z.object({
  plain: z.string(),
  characters: z.int().nonnegative(),
});

export const DiscoveryCheckResult = z.object({
  fate: FateQuestionResult,
  discoveries: z.array(
    z.object({
      roll: z.int(),
      total: z.int(),
      kind: z.enum(['progress', 'flashpoint', 'track', 'strengthenProgress']),
      points: z.int(),
    }),
  ),
  track: ProgressTrack,
  triggeredFlashpointPhases: z.array(z.int()),
  concluded: z.boolean(),
});

// ── Tipos de evento del oráculo (docs/01 §1.7) ─────────────────────────────

/** Valores de `oracle_events.kind`. Los de la fase 3 ya existen para no migrar el enum después. */
export const OracleEventKind = z.enum([
  'fateQuestion',
  'randomEvent',
  'meaning',
  'fourW',
  'firstScene',
  'sceneTest',
  'sceneAdjustment',
  'sceneEnd',
  'chaosOverride',
  'listRoll',
  'listUpdate',
  /** Crear o quitar un Marcador de progreso (docs/02 §2.9). */
  'trackUpdate',
  /** Crear, disparar, anular o quitar una Escena programada (docs/02 §2.10). */
  'keyedUpdate',
  'npcBehavior',
  'npcStatistic',
  'dice',
  'retcon',
  'discoveryCheck',
  'trackProgress',
  'keyedTrigger',
  'perilSpent',
  /** Empezar o terminar una sesión de juego (docs/02 §2.11). */
  'playSession',
  /** Crear, usar o quitar una lista, o pasar elementos de una a otra (docs/02 §2.6). */
  'listSet',
  'systemRoll',
  /** Narración del GM para leer en voz alta en la Mesa (D15). */
  'narration',
  /** Volver a un punto anterior: deshace todas las jugadas desde él (D24). */
  'backtrack',
  /** Lo que la mesa le corrige al GM, y cuando queda resuelto (D24). */
  'gmCorrection',
]);

/**
 * Jugadas que no cambian el estado de la partida: se pueden anular sueltas con un retcon. Las demás
 * (escenas, listas, Caos…) se deshacen volviendo a un punto anterior (D24).
 */
const STATELESS_KINDS: ReadonlySet<string> = new Set([
  'fateQuestion',
  'randomEvent',
  'meaning',
  'fourW',
  'sceneAdjustment',
  'listRoll',
  'npcBehavior',
  'npcStatistic',
  'dice',
  // Una narración del GM (D15) no cambia nada: anularla solo la tacha en la Mesa.
  'narration',
] satisfies z.infer<typeof OracleEventKind>[]);
/** Tablas de The One Ring que no cambian nada: la de Respuestas y la del Saber (docs/07 §5). */
const STATELESS_SYSTEM_ROLLS: ReadonlySet<string> = new Set(['telling', 'lore']);

/** ¿Se puede anular este evento suelto, sin tocar nada más? */
export function isRetconnable(event: { kind: string; input: unknown }): boolean {
  if (STATELESS_KINDS.has(event.kind)) return true;
  if (event.kind !== 'systemRoll' || typeof event.input !== 'object' || event.input === null)
    return false;
  const { action } = event.input as { action?: unknown };
  return typeof action === 'string' && STATELESS_SYSTEM_ROLLS.has(action);
}
