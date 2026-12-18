/**
 * Contrato REST `/api/v1` (docs/01-arquitectura.md §1.6, docs/05-api.md).
 *
 * `endpoints` es la única fuente de verdad: la API registra sus rutas desde aquí y la web tiene un
 * cliente tipado con los mismos esquemas. Las mutaciones del juego aceptan la cabecera
 * `Idempotency-Key` para que un reintento de red no repita una tirada.
 */
import { LIST_SIZE, SCENE_TYPES } from '@gme/engine';
import { z } from 'zod';
import {
  CreateTorHeroRequest,
  PreviewTorHeroRequest,
  PreviewTorHeroResponse,
  Ruleset,
  SystemRollInput,
  SystemRollValue,
  TorAdvanceRequest,
  TorCombatAttackRequest,
  TorCombatEndRequest,
  TorCombatFoesRequest,
  TorCombatRoundRequest,
  TorCombatStanceRequest,
  TorCombatStartRequest,
  TorCombatTaskRequest,
  TorCompany,
  TorEyeRequest,
  TorHarmRequest,
  TorRestRequest,
  TorFellowshipEndRequest,
  TorCouncilEndRequest,
  TorCouncilStartRequest,
  TorHardenWillRequest,
  TorQuestEndRequest,
  TorFocusHarmRequest,
  TorQuestStartRequest,
  TorMadnessRequest,
  TorFellowshipShadowRequest,
  TorFellowshipStartRequest,
  TorFortuneRequest,
  TorJourneyEventRequest,
  TorLoreRequest,
  TorMilestoneRequest,
  TorRevelationRequest,
  TorRollRequest,
  TorTellingRequest,
  TorUndertakingRequest,
  UpdateTorCompanyRequest,
  UpdateTorHeroRequest,
} from './tor.ts';
import {
  AskFateQuestionRequest,
  ChaosAdjustment,
  ChaosFactor,
  DiceResult,
  DiceRoll,
  DiscoveryCheckRequest,
  DiscoveryCheckResult,
  EndSceneRequest,
  EventFocus,
  FateQuestionResult,
  GenerateRandomEventRequest,
  Id,
  ListKind,
  ListRollResult,
  ListsInUse,
  ListUpdate,
  ManualRolls,
  MeaningFamily,
  MeaningResult,
  NarrateRequest,
  NarrationResult,
  NpcBehaviorRequest,
  NpcBehaviorResult,
  NpcStatisticRequest,
  NpcStatisticResult,
  OptionalText,
  ProgressTrack,
  RandomEventResult,
  RollDiceRequest,
  RollMeaningRequest,
  PreparedAdventure,
  RulePreset,
  RuleSettings,
  SceneAdjustmentResult,
  SceneTestResult,
  StartFirstSceneRequest,
  TestExpectedSceneRequest,
  TrackLength,
  TrackProgressChange,
  TrackProgressKind,
  Text,
  TraceStep,
} from './schemas.ts';
import { chronicleEndpoints } from './chronicle.ts';
import { bookEndpoints, BookStart } from './books.ts';
import { gmWebEndpoints } from './gm-web.ts';
import { imageEndpoints } from './images.ts';
import { pushEndpoints } from './push.ts';
import { MemberRole, sharingEndpoints } from './sharing.ts';
import { SPEAKER_NAME_MAX, voiceEndpoints, VoiceType } from './voices.ts';

export const API_PREFIX = '/api/v1';
export const IDEMPOTENCY_HEADER = 'idempotency-key';

export const Timestamp = z.iso.datetime();
export const Locale = z.enum(['es', 'en']);
export const AuthProvider = z.enum(['google', 'discord']);
export const Ok = z.object({ ok: z.literal(true) });

// ── Errores ────────────────────────────────────────────────────────────────

export const ApiErrorCode = z.enum([
  'BAD_REQUEST',
  'UNAUTHENTICATED',
  'FORBIDDEN',
  'NOT_FOUND',
  'CONFLICT',
  'RULE_VIOLATION',
  'INVALID_ROLL',
  'PAYLOAD_TOO_LARGE',
  'RATE_LIMITED',
  'INTERNAL',
]);
export type ApiErrorCode = z.infer<typeof ApiErrorCode>;

export const ApiError = z.object({
  error: z.object({
    code: ApiErrorCode,
    message: z.string(),
    details: z.record(z.string(), z.unknown()).optional(),
  }),
});

// ── Identidad ──────────────────────────────────────────────────────────────

export const User = z.object({
  id: Id,
  displayName: z.string(),
  email: z.string().nullable(),
  avatarUrl: z.string().nullable(),
  locale: Locale,
  providers: z.array(AuthProvider),
  createdAt: Timestamp,
});

/**
 * Qué botones de login mostrar. `devLogin` solo es `true` fuera de producción; `accessCode` si el
 * servidor tiene un código de acceso compartido (`ACCESS_CODE`).
 */
export const AuthConfig = z.object({
  providers: z.array(AuthProvider),
  devLogin: z.boolean(),
  accessCode: z.boolean(),
});
export const SessionResponse = z.object({ user: User });
export const DevLoginRequest = z.object({ name: Text(80).default('Dev') });
/** El nombre identifica la cuenta: quien tenga el código y el mismo nombre entra en ella. */
export const AccessCodeLoginRequest = z.object({ code: Text(200), name: Text(80) });
export const UpdateMeRequest = z.object({
  displayName: Text(80).optional(),
  locale: Locale.optional(),
});
export const DeleteMeRequest = z.object({ confirm: z.literal('DELETE') });

export const SessionInfo = z.object({
  id: Id,
  current: z.boolean(),
  createdAt: Timestamp,
  lastSeenAt: Timestamp,
  expiresAt: Timestamp,
  userAgent: z.string().nullable(),
});
export const SessionList = z.object({ sessions: z.array(SessionInfo) });

/** Rutas de navegador (redirecciones), fuera del mapa JSON. `next`: adónde volver tras entrar. */
export const oauthStartPath = (provider: z.infer<typeof AuthProvider>, next?: string) =>
  `${API_PREFIX}/auth/${provider}/start${next ? `?next=${encodeURIComponent(next)}` : ''}`;

/**
 * `next` seguro para volver tras el login: ruta relativa del mismo origen (`/…`, nunca `//…` ni
 * `/\…`, que el navegador interpreta como otro host). Devuelve `null` si no lo es.
 */
export function safeNextPath(next: unknown): string | null {
  if (typeof next !== 'string' || next.length === 0 || next.length > 2000) return null;
  if (!next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return null;
  if (/[\u0000-\u001f\\]/.test(next)) return null;
  return next;
}

// ── Campañas, PJ y elementos ───────────────────────────────────────────────

export const CampaignKind = z.enum(['oneShot', 'adventure', 'campaign']);
export const PlayMode = z.enum(['solo', 'group']);
export const ElementKind = z.enum(['thread', 'character', 'feature']);
export const ElementStatus = z.enum(['active', 'closed']);

/** Qué tipo de elemento admite cada lista. */
export const ELEMENT_KIND_BY_LIST = {
  threads: 'thread',
  characters: 'character',
  features: 'feature',
} as const satisfies Record<z.infer<typeof ListKind>, z.infer<typeof ElementKind>>;

export const PlayerCharacterInput = z.object({
  name: Text(100),
  concept: OptionalText(300).default(''),
});
export const PlayerCharacter = z.object({
  id: Id,
  campaignId: Id,
  name: z.string(),
  concept: z.string(),
  notes: z.string(),
});
export const UpdatePlayerCharacterRequest = z.object({
  name: Text(100).optional(),
  concept: OptionalText(300).optional(),
  notes: OptionalText(5000).optional(),
});

export const CampaignElement = z.object({
  id: Id,
  campaignId: Id,
  kind: ElementKind,
  name: z.string(),
  notes: z.string(),
  status: ElementStatus,
  createdAt: Timestamp,
});
export const CreateElementRequest = z.object({
  kind: ElementKind,
  name: Text(200),
  notes: OptionalText(2000).default(''),
});
export const UpdateElementRequest = z.object({
  name: Text(200).optional(),
  notes: OptionalText(2000).optional(),
  status: ElementStatus.optional(),
});
export const ElementList = z.object({ elements: z.array(CampaignElement) });

export const CampaignSummary = z.object({
  id: Id,
  title: z.string(),
  kind: CampaignKind,
  rpgSystem: z.string(),
  genres: z.array(z.string()),
  playMode: PlayMode,
  /** `tor-strider`: The One Ring 2e + Strider Mode (docs/07). */
  ruleset: Ruleset,
  createdAt: Timestamp,
  updatedAt: Timestamp,
  archivedAt: Timestamp.nullable(),
  adventureCount: z.int().nonnegative(),
  /** Aventura en curso más reciente, para el botón "Continuar". */
  activeAdventureId: Id.nullable(),
  /** Mesa compartida (D14): tu papel, cuántos sois y quién la creó. */
  role: MemberRole,
  memberCount: z.int().positive(),
  ownerName: z.string(),
});
export const Campaign = CampaignSummary.extend({
  ruleSettings: RuleSettings,
  /** Ids de Meaning Tables sugeridas por el género (onboarding, paso 2). */
  suggestedMeaningTables: z.array(z.string()),
  characters: z.array(PlayerCharacter),
});
export const CampaignList = z.object({ campaigns: z.array(CampaignSummary) });

/** Lo que recoge el onboarding de 5 pasos (docs/03 §3.3). */
export const CreateCampaignRequest = z.object({
  kind: CampaignKind,
  title: Text(120),
  rpgSystem: Text(80),
  genres: z.array(Text(40)).max(10).default([]),
  playMode: PlayMode.default('solo'),
  ruleset: Ruleset.default('generic'),
  characters: z.array(PlayerCharacterInput).max(10).default([]),
  preset: RulePreset.default('classic'),
  /** Ajustes completos si el usuario eligió "Personalizar"; si no, salen del preajuste. */
  ruleSettings: RuleSettings.optional(),
  suggestedMeaningTables: z.array(Text(200)).max(20).default([]),
  firstAdventure: z
    .object({
      title: Text(120).optional(),
      /** Hilos y personajes para sembrar las listas antes de la primera escena. */
      threads: z.array(Text(200)).max(10).default([]),
      characters: z.array(Text(200)).max(10).default([]),
      /** Rasgos de la aventura escrita: encuentros y peligros que pueden salir (p. 158–160). */
      features: z.array(Text(200)).max(25).default([]),
      preparedAdventure: PreparedAdventure.optional(),
      /** Aventura de la biblioteca (D35): trae su título, sus listas y sus reglas. */
      book: BookStart.optional(),
    })
    .prefault({}),
});
export const UpdateCampaignRequest = z.object({
  title: Text(120).optional(),
  rpgSystem: Text(80).optional(),
  genres: z.array(Text(40)).max(10).optional(),
  playMode: PlayMode.optional(),
  ruleSettings: RuleSettings.optional(),
  suggestedMeaningTables: z.array(Text(200)).max(20).optional(),
  archived: z.boolean().optional(),
});

// ── Aventuras y escenas ────────────────────────────────────────────────────

export const AdventureStatus = z.enum(['active', 'completed']);
export const SceneType = z.enum(SCENE_TYPES);

export const ListSlot = z.object({ elementId: Id.nullable(), crossedOut: z.boolean() });
export const AdventureListDto = z.object({
  kind: ListKind,
  slots: z.array(ListSlot).length(LIST_SIZE),
});

/**
 * Una de las listas de la aventura (Multiple Lists, docs/02 §2.6, p. 169). Cada tipo tiene una
 * principal y las que se añadan; solo una por tipo está en uso.
 */
export const NamedListDto = AdventureListDto.extend({
  id: Id,
  /** `null`: la principal, sin nombre propio. */
  label: z.string().nullable(),
  main: z.boolean(),
  /** La que usan los eventos al azar, las tiradas y el cierre de escena. */
  inUse: z.boolean(),
});

export const Scene = z.object({
  id: Id,
  adventureId: Id,
  number: z.int().positive(),
  type: SceneType,
  expectedText: z.string().nullable(),
  /** d10 de la prueba de escena; `null` en la primera escena. */
  testRoll: z.int().nullable(),
  summary: z.string().nullable(),
  pcInControl: z.boolean().nullable(),
  chaosBefore: ChaosFactor,
  chaosAfter: ChaosFactor.nullable(),
  startedAt: Timestamp,
  endedAt: Timestamp.nullable(),
});

export const AdventureSummary = z.object({
  id: Id,
  campaignId: Id,
  number: z.int().positive(),
  title: z.string(),
  status: AdventureStatus,
  chaosFactor: ChaosFactor,
  sceneCount: z.int().nonnegative(),
  createdAt: Timestamp,
  updatedAt: Timestamp,
});
export const AdventuresResponse = z.object({ adventures: z.array(AdventureSummary) });

/**
 * - `needsFirstScene`: aventura recién creada (onboarding, paso 5).
 * - `inScene`: hay una escena abierta; se puede preguntar y cerrarla.
 * - `betweenScenes`: la última escena está cerrada; toca proponer la siguiente.
 */
export const AdventurePhase = z.enum(['needsFirstScene', 'inScene', 'betweenScenes', 'completed']);

/**
 * Marcador de progreso de un hilo (docs/02 §2.9). `pendingFlashpoints` (fases, desde 0) y
 * `pendingConclusion` se anotaron en un cierre de escena: ocurren al empezar la siguiente.
 */
export const TrackDto = ProgressTrack.extend({
  id: Id,
  threadId: Id,
  pendingFlashpoints: z.array(z.int().nonnegative()),
  pendingConclusion: z.boolean(),
});

export const KeyedStatus = z.enum(['armed', 'triggered', 'spent']);
const KeyedCounter = z.object({ value: z.int().min(0), threshold: z.int().min(1).max(99) });
export const KeyedDice = z
  .object({ sides: z.int().min(2).max(100), atMost: z.int().min(1).max(99) })
  .refine((dice) => dice.atMost < dice.sides, {
    error: 'La tirada tiene que poder fallar: el tope debe ser menor que las caras del dado.',
  });

/**
 * Escena programada (Keyed Scene, docs/02 §2.10): «si pasa X, ocurre Y». `armed` espera su
 * condición; `triggered` ocurre al empezar la escena siguiente; `spent` ya ocurrió.
 */
export const KeyedSceneDto = z.object({
  id: Id,
  /** Lo que ocurre («Un ataque de zombis»). */
  event: z.string(),
  /** La condición, en palabras de quien juega («3 escenas sin zombis»). */
  trigger: z.string(),
  counter: KeyedCounter.nullable(),
  /** El contador suma 1 al cerrar cada escena («tras la escena 15»). */
  everyScene: z.boolean(),
  /** Tirada al cerrar cada escena, cuando el contador (si lo hay) ya llegó. */
  diceCheck: KeyedDice.nullable(),
  repeatable: z.boolean(),
  /** Al ocurrir, un Evento Aleatorio con foco Contexto actual le da forma (p. 152). */
  randomEvent: z.boolean(),
  status: KeyedStatus,
});

/** Puntos de Peligro (docs/02 §2.11, p. 170): evitan un final que acabaría la aventura. */
export const PerilDto = z.object({
  quantity: z.int().min(0).max(10),
  remaining: z.int().min(0),
  replenishEachSession: z.boolean(),
});

/** Sesión de juego: `number` 0 si aún no se empezó ninguna. Pasa de una aventura a la siguiente. */
export const PlaySessionDto = z.object({
  number: z.int().nonnegative(),
  active: z.boolean(),
  startedAt: Timestamp.nullable(),
  endedAt: Timestamp.nullable(),
});

/** Todo lo que necesita la Mesa en una sola lectura. */
export const CorrectionDto = z.object({
  id: Id,
  /** `note`: algo que el GM contó mal. `backtrack`: alguien volvió atrás desde la web. */
  kind: z.enum(['note', 'backtrack']),
  text: z.string(),
  /** La tarjeta a la que se refiere. */
  targetEventId: Id.nullable(),
  by: z.string().nullable(),
  createdAt: Timestamp,
});

export const AdventureState = z.object({
  adventure: AdventureSummary.extend({ version: z.int().nonnegative() }),
  campaign: CampaignSummary.pick({
    id: true,
    title: true,
    kind: true,
    rpgSystem: true,
    genres: true,
    playMode: true,
  }).extend({ suggestedMeaningTables: z.array(z.string()) }),
  /** Ajustes efectivos (campaña + aventura). */
  ruleSettings: RuleSettings,
  phase: AdventurePhase,
  currentScene: Scene.nullable(),
  scenes: z.array(Scene),
  /** La lista en uso de cada tipo. */
  lists: z.object({
    threads: AdventureListDto,
    characters: AdventureListDto,
    features: AdventureListDto,
  }),
  /** Todas las listas, en uso o no; lo normal es una por tipo. */
  allLists: z.array(NamedListDto),
  /** Elementos de la campaña (los de las listas y los cerrados). */
  elements: z.array(CampaignElement),
  characters: z.array(PlayerCharacter),
  /** Si la política de foco permite elegirlo ahora (docs/02 §2.4). */
  canChooseFocus: z.boolean(),
  /** Marcadores de progreso de la aventura, activos y concluidos. */
  tracks: z.array(TrackDto),
  /** Escenas programadas de la aventura. */
  keyedScenes: z.array(KeyedSceneDto),
  /** Puntos de Peligro; `null` si el ajuste está apagado. */
  perilPoints: PerilDto.nullable(),
  session: PlaySessionDto,
  /** Lo que la mesa le corrigió al GM y aún no está resuelto (D24). */
  corrections: z.array(CorrectionDto),
  /** Sale de una aventura de la biblioteca (D35): hay algo que pedir en `getBookPlay`. */
  book: z.boolean().optional(),
});

export const CreateAdventureRequest = z.object({
  title: Text(120).optional(),
  /** Arrastra listas y Factor de Caos de la aventura anterior (p. 113–114). */
  carryOver: z.boolean().default(true),
  /** Si esta aventura sale de un libro; sin decirlo, vale el ajuste de la campaña. */
  preparedAdventure: PreparedAdventure.optional(),
  /** Aventura de la biblioteca (D35): trae su título, sus listas y sus reglas. */
  book: BookStart.optional(),
});
export const UpdateAdventureRequest = z.object({
  title: Text(120).optional(),
  status: AdventureStatus.optional(),
  /** Solo para esta aventura: manda sobre el ajuste de la campaña. */
  preparedAdventure: PreparedAdventure.optional(),
});

// ── Cuerpos REST de las jugadas (el `adventureId` va en la ruta) ───────────

export const AskFateQuestionBody = AskFateQuestionRequest.omit({ adventureId: true });
export const GenerateRandomEventBody = GenerateRandomEventRequest.omit({ adventureId: true });
export const RollMeaningBody = RollMeaningRequest.omit({ adventureId: true });
export const StartFirstSceneBody = StartFirstSceneRequest.omit({ adventureId: true });
export const TestExpectedSceneBody = TestExpectedSceneRequest.omit({ adventureId: true });
export const EndSceneBody = EndSceneRequest.omit({ adventureId: true });
export const NpcBehaviorBody = NpcBehaviorRequest.omit({ adventureId: true });
export const NpcStatisticBody = NpcStatisticRequest.omit({ adventureId: true });
export const RollDiceBody = RollDiceRequest.omit({ adventureId: true });
export const NarrateBody = NarrateRequest.omit({ adventureId: true }).extend({
  /** Narración que esta sustituye: queda tachada y su corrección, resuelta (D24). */
  replaces: Id.optional(),
  /** Voz de los personajes que hablan por primera vez o cambian (D27). No se guarda en el evento. */
  cast: z
    .array(z.object({ name: z.string().trim().min(1).max(SPEAKER_NAME_MAX), voice: VoiceType }))
    .max(12)
    .optional(),
});
/** Hasta dónde volver (D24). El punto elegido y todo lo posterior quedan deshechos. */
export const BacktrackTarget = z.discriminatedUnion('to', [
  z.object({ to: z.literal('event'), eventId: Id }),
  /** La última jugada, con lo que trajo consigo. */
  z.object({ to: z.literal('lastPlay') }),
  /** Justo después de abrir la escena actual. */
  z.object({ to: z.literal('sceneStart') }),
]);
const BacktrackReason = z.string().trim().max(500).optional();
export const BacktrackBody = z.discriminatedUnion('to', [
  BacktrackTarget.options[0].extend({ reason: BacktrackReason }),
  BacktrackTarget.options[1].extend({ reason: BacktrackReason }),
  BacktrackTarget.options[2].extend({ reason: BacktrackReason }),
]);
const SceneAt = z.object({ number: z.int().positive(), open: z.boolean() });
export const BacktrackPreview = z.object({
  /** Primera jugada que se deshace y cuántas son. */
  fromSeq: z.int().nonnegative(),
  undone: z.int().positive(),
  /** Escena en la que queda la aventura; `null` si vuelve a antes de la primera. */
  scene: SceneAt.nullable(),
  chaos: z.object({ before: ChaosFactor, after: ChaosFactor }),
  /** Jugadas con estado (escenas, listas, héroes…) que se restauran. */
  restores: z.boolean(),
});
export const GmCorrectionBody = z.discriminatedUnion('op', [
  z.object({ op: z.literal('add'), text: Text(1000), targetEventId: Id.optional() }),
  z.object({ op: z.literal('resolve'), correctionId: Id }),
]);
export const SceneAdjustmentBody = z.object({ manualRolls: ManualRolls.optional() });
export const ListRollBody = z.object({ list: ListKind, manualRolls: ManualRolls.optional() });
export const ListUpdateBody = ListUpdate;
/** Cuántas listas de un tipo caben en una aventura. */
export const MAX_LISTS_PER_KIND = 8;
const ListLabel = Text(40);
/** Varias listas por tipo («Ciudad», «Mazmorra»; docs/02 §2.6, p. 169). */
export const ListSetBody = z.discriminatedUnion('op', [
  z.object({
    op: z.literal('create'),
    /** Una lista nueva, con el mismo nombre, por cada tipo. */
    kinds: z
      .array(ListKind)
      .min(1)
      .max(3)
      .refine((kinds) => new Set(kinds).size === kinds.length, {
        error: 'Cada tipo de lista va una sola vez.',
      }),
    label: ListLabel,
  }),
  z.object({ op: z.literal('rename'), listId: Id, label: ListLabel }),
  /** Quita una lista que no sea la principal; si estaba en uso, vuelve la principal. */
  z.object({ op: z.literal('remove'), listId: Id }),
  /** Pone en uso estas listas (una por tipo como mucho). */
  z.object({ op: z.literal('use'), listIds: ListsInUse }),
  z.object({ op: z.literal('move'), elementId: Id, fromListId: Id, toListId: Id }),
  z.object({ op: z.literal('copy'), elementId: Id, fromListId: Id, toListId: Id }),
]);
export const ChaosOverrideBody = z.object({ chaosFactor: ChaosFactor, reason: Text(300) });
export const TrackUpdateBody = z.discriminatedUnion('op', [
  z.object({ op: z.literal('create'), threadId: Id, length: TrackLength }),
  z.object({ op: z.literal('remove'), trackId: Id }),
]);
export const TrackProgressBody = TrackProgressChange;
export const DiscoveryCheckBody = DiscoveryCheckRequest.omit({ adventureId: true });
export const KeyedUpdateBody = z.discriminatedUnion('op', [
  z.object({
    op: z.literal('create'),
    event: Text(300),
    trigger: Text(300),
    /** Con contador: la condición se cumple al llegar a este número. */
    threshold: z.int().min(1).max(99).optional(),
    everyScene: z.boolean().default(false),
    diceCheck: KeyedDice.optional(),
    repeatable: z.boolean().default(false),
    randomEvent: z.boolean().default(true),
  }),
  /** Se cumple la condición a mano: ocurre al empezar la escena siguiente. */
  z.object({ op: z.literal('trigger'), keyedId: Id }),
  /** Ya ocurrió por su cuenta: no hace falta (p. 155). */
  z.object({ op: z.literal('done'), keyedId: Id }),
  z.object({ op: z.literal('remove'), keyedId: Id }),
]);
/** Gastar un Punto de Peligro: qué se cambió para salvar al PJ. */
export const SpendPerilBody = z.object({ note: Text(300).optional() });
export const PlaySessionBody = z.object({ op: z.enum(['start', 'end']) });
export const RetconBody = z.object({ reason: Text(500) });

// ── Eventos del oráculo (registro encadenado, docs/01 §1.8.2) ──────────────

export const ActorType = z.enum(['user', 'mcpClient']);
export const RollSource = z.enum(['server', 'manual']);

/** Por qué se generó un Evento Aleatorio. */
export const RandomEventCause = z.enum([
  'manual',
  'fateQuestion',
  'sceneInterrupt',
  'preparedScene',
  'firstScene',
  /** Un Marcador de progreso cruzó una fase sin Punto crítico (p. 134). */
  'flashpoint',
  /** Un Marcador de progreso llegó al final (p. 139). */
  'conclusion',
  /** Ocurre una Escena programada (p. 152). */
  'keyedScene',
]);

/** Cambio aplicado a una lista (cierre de escena o edición suelta). */
export const ListChange = z.object({
  op: z.enum(['reinforce', 'create', 'remove', 'cleanup']),
  list: ListKind,
  elementId: Id.nullable(),
  /** `false` si la regla lo impidió (máximo de 3 entradas o lista llena). */
  applied: z.boolean(),
  reason: z.enum(['maxEntries', 'listFull']).nullable(),
  line: z.int().nullable(),
  /** Nombre de la lista editada, si lo tiene (docs/02 §2.6, listas múltiples). */
  listLabel: z.string().optional(),
});

const EventBase = z.object({
  id: Id,
  adventureId: Id,
  sceneId: Id.nullable(),
  seq: z.int().nonnegative(),
  actorType: ActorType,
  /** Usuario o cliente MCP que hizo la jugada. */
  actorId: z.string(),
  /** Nombre visible de la persona (fuera del cuerpo firmado: no cambia el hash). */
  actorName: z.string().nullable().optional(),
  rollSource: RollSource,
  engineVersion: z.string(),
  /** Versión de cada pack de contenido usado: `{ "mythic-2e": "2e-2023" }`. */
  contentVersions: z.record(z.string(), z.string()),
  rolls: z.array(DiceRoll),
  trace: z.array(TraceStep),
  createdAt: Timestamp,
  prevHash: z.hash('sha256').nullable(),
  hash: z.hash('sha256'),
  /** Firma Ed25519 en base64 (ver `ledger.ts`). */
  signature: z.string(),
  /** Si un evento posterior lo anuló; el evento sigue en el registro. */
  retconnedBy: z
    .object({
      eventId: Id,
      reason: z.string(),
      /** Se deshizo al volver a un punto anterior, con todo lo que vino después (D24). */
      backtrack: z.boolean().optional(),
    })
    .nullable(),
});

const event = <K extends string, I extends z.ZodType, V extends z.ZodType>(
  kind: K,
  input: I,
  value: V,
) => EventBase.extend({ kind: z.literal(kind), input, value });

const SceneRef = z.object({ sceneId: Id, sceneNumber: z.int().positive() });

export const FateQuestionEvent = event('fateQuestion', AskFateQuestionBody, FateQuestionResult);
export const RandomEventEvent = event(
  'randomEvent',
  z.object({
    context: z.string().nullable(),
    focus: EventFocus.nullable(),
    meaningTableId: z.string(),
    cause: RandomEventCause,
    causeEventId: Id.nullable(),
    manualRolls: ManualRolls.optional(),
  }),
  RandomEventResult,
);
export const MeaningEvent = event('meaning', RollMeaningBody, MeaningResult);
export const FourWEvent = event(
  'fourW',
  z.object({
    tables: z.object({ who: z.string(), what: z.string(), where: z.string(), why: z.string() }),
  }),
  z.object({ who: MeaningResult, what: MeaningResult, where: MeaningResult, why: MeaningResult }),
);
export const FirstSceneEvent = event('firstScene', StartFirstSceneBody, SceneRef);
export const SceneTestEvent = event(
  'sceneTest',
  TestExpectedSceneBody,
  SceneTestResult.extend(SceneRef.shape).extend({
    /** `null` si la escena no se probó: la Conclusión de un marcador la garantiza (p. 139). */
    roll: z.int().nullable(),
    /** Marcador cuya Conclusión aplazada abre esta escena tal como se esperaba. */
    conclusionTrackId: Id.optional(),
  }),
);
export const SceneAdjustmentEvent = event(
  'sceneAdjustment',
  SceneAdjustmentBody,
  SceneAdjustmentResult,
);
export const SceneEndEvent = event(
  'sceneEnd',
  EndSceneBody,
  SceneRef.extend({ chaos: ChaosAdjustment, listChanges: z.array(ListChange) }),
);
const ListRef = z.object({
  id: Id,
  kind: ListKind,
  label: z.string().nullable(),
  main: z.boolean(),
});
/** Varias listas (docs/02 §2.6, p. 169). Al mover o copiar, `lists` es `[origen, destino]`. */
export const ListSetEvent = event(
  'listSet',
  ListSetBody,
  z.object({
    op: z.enum(['create', 'rename', 'remove', 'use', 'move', 'copy']),
    lists: z.array(ListRef).min(1),
    /** Al cambiar el nombre: el de antes. */
    previousLabel: z.string().nullable().optional(),
    /** Al mover o copiar: las entradas nuevas en el destino. */
    entries: z.int().nonnegative().optional(),
  }),
);
export const ChaosOverrideEvent = event(
  'chaosOverride',
  ChaosOverrideBody,
  z.object({ before: ChaosFactor, after: ChaosFactor }),
);
export const ListRollEvent = event('listRoll', ListRollBody, ListRollResult);
export const ListUpdateEvent = event('listUpdate', ListUpdateBody, ListChange);
export const NpcBehaviorEvent = event('npcBehavior', NpcBehaviorBody, NpcBehaviorResult);
export const NpcStatisticEvent = event('npcStatistic', NpcStatisticBody, NpcStatisticResult);
export const DiceEvent = event('dice', RollDiceBody, DiceResult);
export const RetconEvent = event(
  'retcon',
  RetconBody.extend({ targetEventId: Id }),
  z.object({ targetEventId: Id }),
);

export const BacktrackEvent = event(
  'backtrack',
  z.object({
    to: z.enum(['event', 'lastPlay', 'sceneStart']),
    /** Primera jugada deshecha. */
    targetEventId: Id,
    reason: z.string().optional(),
  }),
  BacktrackPreview,
);
export const GmCorrectionEvent = event(
  'gmCorrection',
  GmCorrectionBody,
  z.object({ correctionId: Id, text: z.string() }),
);

/** Tirada propia de un sistema de juego (hoy, The One Ring: ver tor.ts). */
export const SystemRollEvent = event('systemRoll', SystemRollInput, SystemRollValue);

/** Narración del GM para leer en voz alta (D15). */
export const NarrationEvent = event('narration', NarrateBody, NarrationResult);

/** Marcadores de progreso (docs/02 §2.9). */
const TrackRef = z.object({ trackId: Id, threadId: Id });
export const TrackUpdateEvent = event(
  'trackUpdate',
  TrackUpdateBody,
  TrackRef.extend({ op: z.enum(['create', 'remove']), length: TrackLength }),
);
export const TrackProgressEvent = event(
  'trackProgress',
  z.object({
    trackId: Id,
    kind: TrackProgressKind,
    points: z.int().positive(),
    /** Se anotó en el cierre de escena: sus disparos esperan a la escena siguiente. */
    atSceneEnd: z.boolean().optional(),
  }),
  TrackRef.extend({
    before: z.int().nonnegative(),
    after: z.int().nonnegative(),
    length: TrackLength,
    /** Fases (desde 0) cuyo Punto crítico provoca el marcador. */
    triggeredFlashpointPhases: z.array(z.int().nonnegative()),
    concluded: z.boolean(),
  }),
);
export const DiscoveryCheckEvent = event(
  'discoveryCheck',
  DiscoveryCheckBody,
  DiscoveryCheckResult.extend(TrackRef.shape).extend({ before: z.int().nonnegative() }),
);

/** Escenas programadas (docs/02 §2.10). */
/** Puntos de Peligro y sesiones de juego (docs/02 §2.11). */
export const PerilSpentEvent = event(
  'perilSpent',
  SpendPerilBody,
  z.object({ before: z.int(), remaining: z.int(), quantity: z.int() }),
);
export const PlaySessionEvent = event(
  'playSession',
  PlaySessionBody,
  z.object({
    number: z.int().positive(),
    /** Al empezar: los Puntos de Peligro repuestos, si así se ajustó. */
    peril: z.object({ before: z.int(), after: z.int() }).nullable(),
  }),
);

const KeyedRef = z.object({ keyedId: Id, event: z.string() });
export const KeyedUpdateEvent = event(
  'keyedUpdate',
  KeyedUpdateBody,
  KeyedRef.extend({ op: z.enum(['create', 'trigger', 'done', 'remove']), status: KeyedStatus }),
);
export const KeyedCheck = KeyedRef.extend({
  counter: z.object({ before: z.int(), after: z.int(), threshold: z.int() }).nullable(),
  dice: z.object({ roll: z.int(), sides: z.int(), atMost: z.int() }).nullable(),
  /** Se cumplió la condición: ocurre al empezar la escena siguiente. */
  triggered: z.boolean(),
});
export const KeyedTriggerEvent = event(
  'keyedTrigger',
  z.object({ phase: z.enum(['check', 'occurs']) }),
  z.discriminatedUnion('phase', [
    /** Al cerrar una escena: contadores y tiradas. */
    z.object({ phase: z.literal('check'), checks: z.array(KeyedCheck) }),
    /** Al empezar la escena: ocurre lo programado. */
    KeyedRef.extend({
      phase: z.literal('occurs'),
      repeatable: z.boolean(),
      randomEvent: z.boolean(),
    }),
  ]),
);

export const OracleEvent = z.discriminatedUnion('kind', [
  FateQuestionEvent,
  RandomEventEvent,
  MeaningEvent,
  FourWEvent,
  FirstSceneEvent,
  SceneTestEvent,
  SceneAdjustmentEvent,
  SceneEndEvent,
  ChaosOverrideEvent,
  ListRollEvent,
  ListUpdateEvent,
  NpcBehaviorEvent,
  NpcStatisticEvent,
  DiceEvent,
  RetconEvent,
  SystemRollEvent,
  NarrationEvent,
  BacktrackEvent,
  GmCorrectionEvent,
  TrackUpdateEvent,
  TrackProgressEvent,
  DiscoveryCheckEvent,
  KeyedUpdateEvent,
  KeyedTriggerEvent,
  PerilSpentEvent,
  PlaySessionEvent,
  ListSetEvent,
]);
export type OracleEvent = z.infer<typeof OracleEvent>;

/** Respuesta de toda jugada: los eventos creados (en orden) y el estado nuevo. */
export const PlayResponse = z.object({ events: z.array(OracleEvent), state: AdventureState });
/** Jugada de The One Ring: además, la Compañía tras aplicar sus efectos. */
export const TorPlayResponse = PlayResponse.extend({ company: TorCompany });

export const EventsQuery = z.object({
  /** Devuelve eventos con `seq` menor que este (paginación hacia atrás). */
  before: z.coerce.number().int().nonnegative().optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});
export const EventsPage = z.object({
  /** Orden ascendente por `seq`. */
  events: z.array(OracleEvent),
  /** Valor de `before` para la página anterior; `null` si no hay más. */
  nextBefore: z.int().nullable(),
});

export const OraclePublicKey = z.object({
  alg: z.literal('Ed25519'),
  /** Huella SHA-256 (hex, 16 caracteres) de la clave pública. */
  kid: z.string(),
  /** Clave pública SPKI DER en base64. */
  spki: z.string(),
});

/** Exportación verificable sin conexión (docs/01 §1.8.2). */
export const AdventureLog = z.object({
  format: z.literal('gme-oracle-log/v1'),
  adventureId: Id,
  exportedAt: Timestamp,
  publicKey: OraclePublicKey,
  events: z.array(OracleEvent),
});

// ── Diario ─────────────────────────────────────────────────────────────────

export const JournalEntry = z.object({
  id: Id,
  adventureId: Id,
  sceneId: Id.nullable(),
  authorId: Id,
  /** Nombre visible de quien escribió la nota (mesa compartida). */
  authorName: z.string().nullable().optional(),
  body: z.string(),
  linkedEventIds: z.array(Id),
  createdAt: Timestamp,
  updatedAt: Timestamp,
});
export const JournalList = z.object({ entries: z.array(JournalEntry) });
export const CreateJournalEntryRequest = z.object({
  body: Text(10_000),
  sceneId: Id.optional(),
  linkedEventIds: z.array(Id).max(20).default([]),
});
export const UpdateJournalEntryRequest = z.object({ body: Text(10_000) });

// ── Contenido ──────────────────────────────────────────────────────────────

export const MeaningTableInfo = z.object({
  id: z.string(),
  packId: z.string(),
  name: z.string(),
  family: MeaningFamily,
  locale: z.string(),
});
export const MeaningTablesResponse = z.object({
  tables: z.array(MeaningTableInfo),
  /** Tablas por defecto para el idioma del usuario (pack privado si está instalado). */
  defaults: z.object({
    actions: z.string(),
    descriptions: z.string(),
    fourW: z.object({ who: z.string(), what: z.string(), where: z.string(), why: z.string() }),
  }),
});

export const Health = z.object({
  status: z.literal('ok'),
  /** Versión del motor del oráculo. */
  version: z.string(),
  /** Commit desplegado (7 caracteres), o `null` fuera de Render. */
  commit: z.string().nullable(),
  /** Compilación de la web que sirve el servidor (`build.json`), o `null` si no sirve ninguna. */
  build: z.string().nullable(),
});

/**
 * Voz del GM en el servidor (D15). Sin proveedor configurado (`provider: null`), la Mesa lee con la
 * voz del navegador. Los créditos son los del mes en curso (UTC).
 */
export const VoiceStatus = z.object({
  provider: z.enum(['elevenlabs']).nullable(),
  model: z.string().nullable(),
  creditsUsed: z.int().nonnegative(),
  creditsLimit: z.int().nonnegative(),
  /** `false` si el tope del mes ya no da para una narración más. */
  available: z.boolean(),
  /** Código del fallo, si la última narración a varias voces la tuvo que leer el narrador (D27). */
  castProblem: z.string().nullable(),
});

/** Ruta del audio de una narración (no está en `endpoints`: responde MP3, no JSON). */
export const NARRATION_AUDIO_PATH = '/adventures/:adventureId/narrations/:eventId/audio';

// ── MCP: consentimiento OAuth y apps conectadas (docs/06-mcp.md) ────────────

/** Parámetros de `/oauth/authorize` que la página de consentimiento reenvía tal cual. */
export const OAuthAuthorizeParams = z.object({
  response_type: z.string().max(20),
  client_id: z.string().min(1).max(200),
  redirect_uri: z.string().min(1).max(2000),
  code_challenge: z.string().max(200).optional(),
  code_challenge_method: z.string().max(20).optional(),
  state: z.string().max(2000).optional(),
  scope: z.string().max(500).optional(),
  resource: z.string().max(2000).optional(),
});
export const OAuthConsentInfo = z.object({
  clientName: z.string(),
  clientUri: z.string().nullable(),
  /** Host al que volverá el navegador (`claude.ai`, `localhost:33418`…). */
  redirectHost: z.string(),
  scope: z.string(),
});
export const OAuthDecisionRequest = OAuthAuthorizeParams.extend({
  decision: z.enum(['approve', 'deny']),
});
export const OAuthDecisionResponse = z.object({ redirectTo: z.string() });
export const ConnectedApp = z.object({
  id: Id,
  clientName: z.string(),
  createdAt: Timestamp,
  lastUsedAt: Timestamp,
});
export const ConnectedAppList = z.object({ apps: z.array(ConnectedApp) });

// ── Mapa de endpoints ──────────────────────────────────────────────────────

export const CampaignParams = z.object({ campaignId: Id });
export const AdventureParams = z.object({ adventureId: Id });
export const CharacterParams = z.object({ characterId: Id });
export const ElementParams = z.object({ elementId: Id });
export const EventParams = z.object({ eventId: Id });
export const SessionParams = z.object({ sessionId: Id });
export const JournalParams = z.object({ entryId: Id });
export const TorHeroParams = z.object({ campaignId: Id, heroId: Id });

export type HttpMethod = 'GET' | 'POST' | 'PATCH' | 'DELETE';

export interface EndpointDef {
  method: HttpMethod;
  /** Relativa a `API_PREFIX`, con parámetros al estilo `:adventureId`. */
  path: string;
  params?: z.ZodObject;
  query?: z.ZodObject;
  body?: z.ZodType;
  response: z.ZodType;
  /** 200 si no se indica; 202 si el trabajo sigue aparte. */
  status?: 200 | 201 | 202;
  /** Sin sesión (login, salud, clave pública). */
  public?: boolean;
  /** Jugada del oráculo: admite `Idempotency-Key` y escribe en el registro. */
  play?: boolean;
  /** Límite propio de peticiones por minuto e IP (p. ej. login por código). */
  rateLimitPerMinute?: number;
  /** Tamaño máximo del cuerpo en bytes, si lleva una imagen. */
  bodyLimit?: number;
}

const def = <const E extends EndpointDef>(e: E): E => e;

export const endpoints = {
  health: def({ method: 'GET', path: '/health', response: Health, public: true }),

  // Identidad
  authConfig: def({ method: 'GET', path: '/auth/config', response: AuthConfig, public: true }),
  session: def({ method: 'GET', path: '/auth/session', response: SessionResponse }),
  devLogin: def({
    method: 'POST',
    path: '/auth/dev-login',
    body: DevLoginRequest,
    response: SessionResponse,
    public: true,
  }),
  accessCodeLogin: def({
    method: 'POST',
    path: '/auth/access-code',
    body: AccessCodeLoginRequest,
    response: SessionResponse,
    public: true,
    rateLimitPerMinute: 10,
  }),
  logout: def({ method: 'POST', path: '/auth/logout', response: Ok }),
  listSessions: def({ method: 'GET', path: '/auth/sessions', response: SessionList }),
  revokeSession: def({
    method: 'DELETE',
    path: '/auth/sessions/:sessionId',
    params: SessionParams,
    response: Ok,
  }),
  updateMe: def({ method: 'PATCH', path: '/me', body: UpdateMeRequest, response: SessionResponse }),
  deleteMe: def({ method: 'DELETE', path: '/me', body: DeleteMeRequest, response: Ok }),

  // Campañas
  listCampaigns: def({ method: 'GET', path: '/campaigns', response: CampaignList }),
  createCampaign: def({
    method: 'POST',
    path: '/campaigns',
    body: CreateCampaignRequest,
    response: z.object({ campaign: Campaign, adventureId: Id }),
    status: 201,
  }),
  getCampaign: def({
    method: 'GET',
    path: '/campaigns/:campaignId',
    params: CampaignParams,
    response: Campaign,
  }),
  updateCampaign: def({
    method: 'PATCH',
    path: '/campaigns/:campaignId',
    params: CampaignParams,
    body: UpdateCampaignRequest,
    response: Campaign,
  }),
  deleteCampaign: def({
    method: 'DELETE',
    path: '/campaigns/:campaignId',
    params: CampaignParams,
    response: Ok,
  }),
  createCharacter: def({
    method: 'POST',
    path: '/campaigns/:campaignId/characters',
    params: CampaignParams,
    body: PlayerCharacterInput,
    response: PlayerCharacter,
    status: 201,
  }),
  updateCharacter: def({
    method: 'PATCH',
    path: '/characters/:characterId',
    params: CharacterParams,
    body: UpdatePlayerCharacterRequest,
    response: PlayerCharacter,
  }),
  deleteCharacter: def({
    method: 'DELETE',
    path: '/characters/:characterId',
    params: CharacterParams,
    response: Ok,
  }),
  listElements: def({
    method: 'GET',
    path: '/campaigns/:campaignId/elements',
    params: CampaignParams,
    response: ElementList,
  }),
  createElement: def({
    method: 'POST',
    path: '/campaigns/:campaignId/elements',
    params: CampaignParams,
    body: CreateElementRequest,
    response: CampaignElement,
    status: 201,
  }),
  updateElement: def({
    method: 'PATCH',
    path: '/elements/:elementId',
    params: ElementParams,
    body: UpdateElementRequest,
    response: CampaignElement,
  }),

  // Aventuras
  listAdventures: def({
    method: 'GET',
    path: '/campaigns/:campaignId/adventures',
    params: CampaignParams,
    response: AdventuresResponse,
  }),
  createAdventure: def({
    method: 'POST',
    path: '/campaigns/:campaignId/adventures',
    params: CampaignParams,
    body: CreateAdventureRequest,
    response: AdventureState,
    status: 201,
  }),
  getAdventure: def({
    method: 'GET',
    path: '/adventures/:adventureId',
    params: AdventureParams,
    response: AdventureState,
  }),
  updateAdventure: def({
    method: 'PATCH',
    path: '/adventures/:adventureId',
    params: AdventureParams,
    body: UpdateAdventureRequest,
    response: AdventureState,
  }),

  // Jugadas (docs/02)
  askFateQuestion: def({
    method: 'POST',
    path: '/adventures/:adventureId/fate-questions',
    params: AdventureParams,
    body: AskFateQuestionBody,
    response: PlayResponse,
    play: true,
  }),
  generateRandomEvent: def({
    method: 'POST',
    path: '/adventures/:adventureId/random-events',
    params: AdventureParams,
    body: GenerateRandomEventBody,
    response: PlayResponse,
    play: true,
  }),
  rollMeaning: def({
    method: 'POST',
    path: '/adventures/:adventureId/meaning',
    params: AdventureParams,
    body: RollMeaningBody,
    response: PlayResponse,
    play: true,
  }),
  startFirstScene: def({
    method: 'POST',
    path: '/adventures/:adventureId/scenes/first',
    params: AdventureParams,
    body: StartFirstSceneBody,
    response: PlayResponse,
    play: true,
  }),
  startScene: def({
    method: 'POST',
    path: '/adventures/:adventureId/scenes',
    params: AdventureParams,
    body: TestExpectedSceneBody,
    response: PlayResponse,
    play: true,
  }),
  rollSceneAdjustment: def({
    method: 'POST',
    path: '/adventures/:adventureId/scene-adjustments',
    params: AdventureParams,
    body: SceneAdjustmentBody,
    response: PlayResponse,
    play: true,
  }),
  endScene: def({
    method: 'POST',
    path: '/adventures/:adventureId/scenes/current/end',
    params: AdventureParams,
    body: EndSceneBody,
    response: PlayResponse,
    play: true,
  }),
  rollOnList: def({
    method: 'POST',
    path: '/adventures/:adventureId/lists/roll',
    params: AdventureParams,
    body: ListRollBody,
    response: PlayResponse,
    play: true,
  }),
  updateList: def({
    method: 'POST',
    path: '/adventures/:adventureId/lists',
    params: AdventureParams,
    body: ListUpdateBody,
    response: PlayResponse,
    play: true,
  }),
  npcBehavior: def({
    method: 'POST',
    path: '/adventures/:adventureId/npc/behavior',
    params: AdventureParams,
    body: NpcBehaviorBody,
    response: PlayResponse,
    play: true,
  }),
  npcStatistic: def({
    method: 'POST',
    path: '/adventures/:adventureId/npc/statistic',
    params: AdventureParams,
    body: NpcStatisticBody,
    response: PlayResponse,
    play: true,
  }),
  rollDice: def({
    method: 'POST',
    path: '/adventures/:adventureId/dice',
    params: AdventureParams,
    body: RollDiceBody,
    response: PlayResponse,
    play: true,
  }),
  overrideChaos: def({
    method: 'POST',
    path: '/adventures/:adventureId/chaos',
    params: AdventureParams,
    body: ChaosOverrideBody,
    response: PlayResponse,
    play: true,
  }),
  narrate: def({
    method: 'POST',
    path: '/adventures/:adventureId/narrate',
    params: AdventureParams,
    body: NarrateBody,
    response: PlayResponse,
    play: true,
  }),
  getVoice: def({ method: 'GET', path: '/voice', response: VoiceStatus }),
  updateTrack: def({
    method: 'POST',
    path: '/adventures/:adventureId/tracks',
    params: AdventureParams,
    body: TrackUpdateBody,
    response: PlayResponse,
    play: true,
  }),
  addTrackProgress: def({
    method: 'POST',
    path: '/adventures/:adventureId/tracks/progress',
    params: AdventureParams,
    body: TrackProgressBody,
    response: PlayResponse,
    play: true,
  }),
  discoveryCheck: def({
    method: 'POST',
    path: '/adventures/:adventureId/tracks/discovery',
    params: AdventureParams,
    body: DiscoveryCheckBody,
    response: PlayResponse,
    play: true,
  }),
  updateKeyedScene: def({
    method: 'POST',
    path: '/adventures/:adventureId/keyed-scenes',
    params: AdventureParams,
    body: KeyedUpdateBody,
    response: PlayResponse,
    play: true,
  }),
  spendPerilPoint: def({
    method: 'POST',
    path: '/adventures/:adventureId/peril',
    params: AdventureParams,
    body: SpendPerilBody,
    response: PlayResponse,
    play: true,
  }),
  updateListSet: def({
    method: 'POST',
    path: '/adventures/:adventureId/list-sets',
    params: AdventureParams,
    body: ListSetBody,
    response: PlayResponse,
    play: true,
  }),
  playSession: def({
    method: 'POST',
    path: '/adventures/:adventureId/session',
    params: AdventureParams,
    body: PlaySessionBody,
    response: PlayResponse,
    play: true,
  }),
  retcon: def({
    method: 'POST',
    path: '/events/:eventId/retcon',
    params: EventParams,
    body: RetconBody,
    response: PlayResponse,
    play: true,
  }),
  /** Vuelve a un punto anterior de la aventura; lo deshecho sigue en el registro, tachado (D24). */
  backtrack: def({
    method: 'POST',
    path: '/adventures/:adventureId/backtrack',
    params: AdventureParams,
    body: BacktrackBody,
    response: PlayResponse,
    play: true,
  }),
  /** Qué pasaría al volver a ese punto, sin hacerlo. */
  previewBacktrack: def({
    method: 'POST',
    path: '/adventures/:adventureId/backtrack/preview',
    params: AdventureParams,
    body: BacktrackTarget,
    response: BacktrackPreview,
  }),
  correctGm: def({
    method: 'POST',
    path: '/adventures/:adventureId/corrections',
    params: AdventureParams,
    body: GmCorrectionBody,
    response: PlayResponse,
    play: true,
  }),

  // Registro
  listEvents: def({
    method: 'GET',
    path: '/adventures/:adventureId/events',
    params: AdventureParams,
    query: EventsQuery,
    response: EventsPage,
  }),
  exportLog: def({
    method: 'GET',
    path: '/adventures/:adventureId/log',
    params: AdventureParams,
    response: AdventureLog,
  }),
  publicKey: def({
    method: 'GET',
    path: '/oracle/public-key',
    response: OraclePublicKey,
    public: true,
  }),

  // Diario
  listJournal: def({
    method: 'GET',
    path: '/adventures/:adventureId/journal',
    params: AdventureParams,
    response: JournalList,
  }),
  createJournalEntry: def({
    method: 'POST',
    path: '/adventures/:adventureId/journal',
    params: AdventureParams,
    body: CreateJournalEntryRequest,
    response: JournalEntry,
    status: 201,
  }),
  updateJournalEntry: def({
    method: 'PATCH',
    path: '/journal/:entryId',
    params: JournalParams,
    body: UpdateJournalEntryRequest,
    response: JournalEntry,
  }),
  deleteJournalEntry: def({
    method: 'DELETE',
    path: '/journal/:entryId',
    params: JournalParams,
    response: Ok,
  }),

  // Contenido
  meaningTables: def({
    method: 'GET',
    path: '/content/meaning-tables',
    response: MeaningTablesResponse,
  }),

  // The One Ring + Strider Mode (docs/07-the-one-ring.md)
  getTorCompany: def({
    method: 'GET',
    path: '/campaigns/:campaignId/tor',
    params: CampaignParams,
    response: TorCompany,
  }),
  updateTorCompany: def({
    method: 'PATCH',
    path: '/campaigns/:campaignId/tor',
    params: CampaignParams,
    body: UpdateTorCompanyRequest,
    response: TorCompany,
  }),
  previewTorHero: def({
    method: 'POST',
    path: '/tor/heroes/preview',
    body: PreviewTorHeroRequest,
    response: PreviewTorHeroResponse,
  }),
  createTorHero: def({
    method: 'POST',
    path: '/campaigns/:campaignId/tor/heroes',
    params: CampaignParams,
    body: CreateTorHeroRequest,
    response: TorCompany,
    status: 201,
  }),
  updateTorHero: def({
    method: 'PATCH',
    path: '/campaigns/:campaignId/tor/heroes/:heroId',
    params: TorHeroParams,
    body: UpdateTorHeroRequest,
    response: TorCompany,
  }),
  deleteTorHero: def({
    method: 'DELETE',
    path: '/campaigns/:campaignId/tor/heroes/:heroId',
    params: TorHeroParams,
    response: TorCompany,
  }),
  torRoll: def({
    method: 'POST',
    path: '/adventures/:adventureId/tor/roll',
    params: AdventureParams,
    body: TorRollRequest,
    response: TorPlayResponse,
    play: true,
  }),
  torTelling: def({
    method: 'POST',
    path: '/adventures/:adventureId/tor/telling',
    params: AdventureParams,
    body: TorTellingRequest,
    response: TorPlayResponse,
    play: true,
  }),
  torLore: def({
    method: 'POST',
    path: '/adventures/:adventureId/tor/lore',
    params: AdventureParams,
    body: TorLoreRequest,
    response: TorPlayResponse,
    play: true,
  }),
  torFortune: def({
    method: 'POST',
    path: '/adventures/:adventureId/tor/fortune',
    params: AdventureParams,
    body: TorFortuneRequest,
    response: TorPlayResponse,
    play: true,
  }),
  torJourneyEvent: def({
    method: 'POST',
    path: '/adventures/:adventureId/tor/journey-event',
    params: AdventureParams,
    body: TorJourneyEventRequest,
    response: TorPlayResponse,
    play: true,
  }),
  torEye: def({
    method: 'POST',
    path: '/adventures/:adventureId/tor/eye',
    params: AdventureParams,
    body: TorEyeRequest,
    response: TorPlayResponse,
    play: true,
  }),
  torRevelation: def({
    method: 'POST',
    path: '/adventures/:adventureId/tor/revelation',
    params: AdventureParams,
    body: TorRevelationRequest,
    response: TorPlayResponse,
    play: true,
  }),
  torRest: def({
    method: 'POST',
    path: '/adventures/:adventureId/tor/rest',
    params: AdventureParams,
    body: TorRestRequest,
    response: TorPlayResponse,
    play: true,
  }),
  torHarm: def({
    method: 'POST',
    path: '/adventures/:adventureId/tor/harm',
    params: AdventureParams,
    body: TorHarmRequest,
    response: TorPlayResponse,
    play: true,
  }),
  torCombatStart: def({
    method: 'POST',
    path: '/adventures/:adventureId/tor/combat/start',
    params: AdventureParams,
    body: TorCombatStartRequest,
    response: TorPlayResponse,
    play: true,
  }),
  torCombatStance: def({
    method: 'POST',
    path: '/adventures/:adventureId/tor/combat/stance',
    params: AdventureParams,
    body: TorCombatStanceRequest,
    response: TorPlayResponse,
    play: true,
  }),
  torCombatAttack: def({
    method: 'POST',
    path: '/adventures/:adventureId/tor/combat/attack',
    params: AdventureParams,
    body: TorCombatAttackRequest,
    response: TorPlayResponse,
    play: true,
  }),
  torCombatFoes: def({
    method: 'POST',
    path: '/adventures/:adventureId/tor/combat/foes',
    params: AdventureParams,
    body: TorCombatFoesRequest,
    response: TorPlayResponse,
    play: true,
  }),
  torCombatTask: def({
    method: 'POST',
    path: '/adventures/:adventureId/tor/combat/task',
    params: AdventureParams,
    body: TorCombatTaskRequest,
    response: TorPlayResponse,
    play: true,
  }),
  torCombatRound: def({
    method: 'POST',
    path: '/adventures/:adventureId/tor/combat/round',
    params: AdventureParams,
    body: TorCombatRoundRequest,
    response: TorPlayResponse,
    play: true,
  }),
  torCombatEnd: def({
    method: 'POST',
    path: '/adventures/:adventureId/tor/combat/end',
    params: AdventureParams,
    body: TorCombatEndRequest,
    response: TorPlayResponse,
    play: true,
  }),
  torMilestone: def({
    method: 'POST',
    path: '/adventures/:adventureId/tor/milestone',
    params: AdventureParams,
    body: TorMilestoneRequest,
    response: TorPlayResponse,
    play: true,
  }),
  torFellowshipStart: def({
    method: 'POST',
    path: '/adventures/:adventureId/tor/fellowship/start',
    params: AdventureParams,
    body: TorFellowshipStartRequest,
    response: TorPlayResponse,
    play: true,
  }),
  torFellowshipShadow: def({
    method: 'POST',
    path: '/adventures/:adventureId/tor/fellowship/shadow',
    params: AdventureParams,
    body: TorFellowshipShadowRequest,
    response: TorPlayResponse,
    play: true,
  }),
  torAdvance: def({
    method: 'POST',
    path: '/adventures/:adventureId/tor/fellowship/advance',
    params: AdventureParams,
    body: TorAdvanceRequest,
    response: TorPlayResponse,
    play: true,
  }),
  torUndertaking: def({
    method: 'POST',
    path: '/adventures/:adventureId/tor/fellowship/undertaking',
    params: AdventureParams,
    body: TorUndertakingRequest,
    response: TorPlayResponse,
    play: true,
  }),
  torFellowshipEnd: def({
    method: 'POST',
    path: '/adventures/:adventureId/tor/fellowship/end',
    params: AdventureParams,
    body: TorFellowshipEndRequest,
    response: TorPlayResponse,
    play: true,
  }),
  torCouncilStart: def({
    method: 'POST',
    path: '/adventures/:adventureId/tor/council/start',
    params: AdventureParams,
    body: TorCouncilStartRequest,
    response: TorPlayResponse,
    play: true,
  }),
  torMadness: def({
    method: 'POST',
    path: '/adventures/:adventureId/tor/madness',
    params: AdventureParams,
    body: TorMadnessRequest,
    response: TorPlayResponse,
    play: true,
  }),
  torHardenWill: def({
    method: 'POST',
    path: '/adventures/:adventureId/tor/harden-will',
    params: AdventureParams,
    body: TorHardenWillRequest,
    response: TorPlayResponse,
    play: true,
  }),
  torQuestStart: def({
    method: 'POST',
    path: '/adventures/:adventureId/tor/quest/start',
    params: AdventureParams,
    body: TorQuestStartRequest,
    response: TorPlayResponse,
    play: true,
  }),
  torQuestEnd: def({
    method: 'POST',
    path: '/adventures/:adventureId/tor/quest/end',
    params: AdventureParams,
    body: TorQuestEndRequest,
    response: TorPlayResponse,
    play: true,
  }),
  torFocusHarm: def({
    method: 'POST',
    path: '/adventures/:adventureId/tor/focus-harm',
    params: AdventureParams,
    body: TorFocusHarmRequest,
    response: TorPlayResponse,
    play: true,
  }),
  /** Quita el ajuste a una mesa pequeña (D35): llegan quienes faltaban y los jefes, enteros. */
  torCombatUnadjust: def({
    method: 'POST',
    path: '/adventures/:adventureId/tor/combat/unadjust',
    params: AdventureParams,
    response: TorPlayResponse,
    play: true,
  }),
  torCouncilEnd: def({
    method: 'POST',
    path: '/adventures/:adventureId/tor/council/end',
    params: AdventureParams,
    body: TorCouncilEndRequest,
    response: TorPlayResponse,
    play: true,
  }),

  // MCP (docs/06-mcp.md)
  oauthConsentInfo: def({
    method: 'GET',
    path: '/oauth/consent',
    query: OAuthAuthorizeParams,
    response: OAuthConsentInfo,
  }),
  oauthDecision: def({
    method: 'POST',
    path: '/oauth/consent',
    body: OAuthDecisionRequest,
    response: OAuthDecisionResponse,
  }),
  listConnectedApps: def({ method: 'GET', path: '/me/connected-apps', response: ConnectedAppList }),
  revokeConnectedApp: def({
    method: 'DELETE',
    path: '/me/connected-apps/:grantId',
    params: z.object({ grantId: Id }),
    response: Ok,
  }),

  // Mesa compartida (D14)
  ...sharingEndpoints,

  // Ilustraciones (D26)
  ...imageEndpoints,

  // Reparto de voces (D27)
  ...voiceEndpoints,

  // Crónica (D33)
  ...chronicleEndpoints,
  // Avisos en el celular (D34)
  ...pushEndpoints,
  // Aventuras pre-hechas (D35)
  ...bookEndpoints,
  // GM en la web (D37)
  ...gmWebEndpoints,
} as const;

export type Endpoints = typeof endpoints;
export type EndpointName = keyof Endpoints;

type Infer<T> = T extends z.ZodType ? z.infer<T> : never;
type InferIn<T> = T extends z.ZodType ? z.input<T> : never;

/** Tipos de una llamada: lo que manda el cliente (`input`) y lo que recibe (`output`). */
export interface EndpointTypes<E extends EndpointDef> {
  params: E['params'] extends z.ZodType ? Infer<E['params']> : undefined;
  query: E['query'] extends z.ZodType ? InferIn<E['query']> : undefined;
  body: E['body'] extends z.ZodType ? InferIn<E['body']> : undefined;
  response: Infer<E['response']>;
}

/** Sustituye `:param` en la ruta. */
export function buildPath(path: string, params: Record<string, string> = {}): string {
  return (
    API_PREFIX +
    path.replace(/:([A-Za-z]+)/g, (_, name: string) => {
      const value = params[name];
      if (value === undefined) throw new Error(`Falta el parámetro de ruta "${name}".`);
      return encodeURIComponent(value);
    })
  );
}
