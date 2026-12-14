/**
 * Contratos compartidos (docs/01-arquitectura.md §1.5–1.6).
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

/** Tiradas de dados físicos introducidas por el jugador; el servidor las marca como `manual`. */
export const ManualRolls = z.array(z.int().min(1).max(100)).min(1).max(12);

const Text = (max: number) => z.string().trim().min(1).max(max);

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
  preparedAdventure: z.object({ enabled: z.boolean(), diminisher: z.string().max(20).nullable() }),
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
  context: Text(1000),
  /** Solo si la política de la campaña permite elegir el foco ahora. */
  focus: EventFocus.optional(),
  meaningTableId: Text(200).optional(),
});

export const RollMeaningRequest = AdventureScoped.extend({ tableId: Text(200) });

export const StartFirstSceneRequest = AdventureScoped.extend({
  strategy: z.enum(['idea', 'randomEvent', 'meaning', 'fourW']),
  idea: Text(2000).optional(),
});

export const TestExpectedSceneRequest = AdventureScoped.extend({ expectedScene: Text(2000) });

export const ListUpdate = z.discriminatedUnion('op', [
  /** Otra entrada para un elemento que ya existe (máximo 3). */
  z.object({ op: z.literal('reinforce'), list: ListKind, elementId: Id }),
  z.object({
    op: z.literal('create'),
    list: ListKind,
    name: Text(200),
    notes: z.string().max(2000).optional(),
  }),
  z.object({ op: z.literal('remove'), list: ListKind, elementId: Id }),
]);

export const EndSceneRequest = AdventureScoped.extend({
  summary: z.string().trim().max(5000),
  /** Obligatorio salvo con ajuste de caos aleatorio. */
  pcInControl: z.boolean().optional(),
  listUpdates: z.array(ListUpdate).max(50).default([]),
  keyedCounterUpdates: z
    .array(z.object({ keyedSceneId: Id, delta: z.int().min(-10).max(10) }))
    .max(20)
    .default([]),
  progress: z
    .array(
      z.object({
        trackId: Id,
        kind: z.enum(['progress', 'flashpoint']),
        points: z.int().min(1).max(3),
      }),
    )
    .max(10)
    .default([]),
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
    error: 'Un Discovery Check necesita una probabilidad de 50/50 o mayor.',
  }),
});

export const RollDiceRequest = z.object({ adventureId: Id.optional(), expression: Text(100) });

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

// ── Evento del oráculo tal como lo devuelve la API (docs/01 §1.7, §1.8.2) ───

export const OracleEventKind = z.enum([
  'fateQuestion',
  'randomEvent',
  'meaning',
  'firstScene',
  'sceneTest',
  'sceneAdjustment',
  'chaosAdjustment',
  'listRoll',
  'npcBehavior',
  'npcStatistic',
  'discoveryCheck',
  'trackProgress',
  'keyedTrigger',
  'perilSpent',
  'dice',
  'retcon',
]);

export const oracleEvent = <T extends z.ZodType>(value: T) =>
  z.object({
    eventId: Id,
    adventureId: Id,
    sceneId: Id.nullable(),
    seq: z.int().nonnegative(),
    kind: OracleEventKind,
    rollSource: z.enum(['server', 'manual']),
    engineVersion: z.string(),
    prevHash: z.hash('sha256').nullable(),
    hash: z.hash('sha256'),
    createdAt: z.iso.datetime(),
    outcome: outcome(value),
  });
