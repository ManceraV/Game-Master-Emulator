/**
 * Esquema relacional (docs/01-arquitectura.md §1.7). Los nombres de columna se generan en
 * snake_case (`casing: 'snake_case'` en el cliente y en drizzle-kit).
 */
import type { ProgressTrack, RuleSettings } from '@gme/engine';
import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  customType,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

const createdAt = () => timestamp({ withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp({ withTimezone: true }).notNull().defaultNow();

/** `bytea`: postgres.js devuelve `Buffer` y PGlite `Uint8Array`; los dos son `Uint8Array`. */
const bytea = customType<{ data: Uint8Array; driverData: Uint8Array }>({
  dataType: () => 'bytea',
});

export const authProvider = pgEnum('auth_provider', ['google', 'discord', 'dev', 'accessCode']);
export const locale = pgEnum('locale', ['es', 'en']);
export const campaignKind = pgEnum('campaign_kind', ['oneShot', 'adventure', 'campaign']);
export const playMode = pgEnum('play_mode', ['solo', 'group']);
export const memberRole = pgEnum('member_role', ['owner', 'player', 'viewer']);
export const elementKind = pgEnum('element_kind', ['thread', 'character', 'feature']);
export const elementStatus = pgEnum('element_status', ['active', 'closed']);
export const adventureStatus = pgEnum('adventure_status', ['active', 'completed']);
export const listKind = pgEnum('list_kind', ['threads', 'characters', 'features']);
export const sceneType = pgEnum('scene_type', ['first', 'expected', 'altered', 'interrupt']);
export const actorType = pgEnum('actor_type', ['user', 'mcpClient']);
export const rollSource = pgEnum('roll_source', ['server', 'manual']);
export const oracleEventKind = pgEnum('oracle_event_kind', [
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
  'npcBehavior',
  'npcStatistic',
  'dice',
  'retcon',
  'discoveryCheck',
  'trackProgress',
  'keyedTrigger',
  'perilSpent',
  /** Tiradas y tablas propias de un sistema (The One Ring: pruebas, Tabla de Respuestas…). */
  'systemRoll',
  /** Narración del GM para leer en voz alta (D15). */
  'narration',
  /** Crear o quitar un Marcador de progreso (docs/02 §2.9). */
  'trackUpdate',
  /** Crear, disparar, anular o quitar una Escena programada (docs/02 §2.10). */
  'keyedUpdate',
  /** Empezar o terminar una sesión de juego (repone los Puntos de Peligro si así se ajustó). */
  'playSession',
  /** Crear, usar o quitar una lista, o pasar elementos de una a otra (docs/02 §2.6). */
  'listSet',
  /** Volver a un punto anterior de la aventura (D24). */
  'backtrack',
  /** Lo que la mesa le corrige al GM (D24). */
  'gmCorrection',
]);

// ── Identidad ──────────────────────────────────────────────────────────────

export const users = pgTable('users', {
  id: uuid().primaryKey().defaultRandom(),
  displayName: text().notNull(),
  email: text(),
  avatarUrl: text(),
  locale: locale().notNull().default('es'),
  /** Avisos que la persona apagó (`NoticeKind`, D34); los demás, y los que vengan, están activos. */
  mutedNotices: text()
    .array()
    .notNull()
    .default(sql`'{}'::text[]`),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** Cuentas de Google o Discord vinculadas a un usuario (sin contraseñas, docs/01 §1.8.3). */
export const accounts = pgTable(
  'accounts',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    provider: authProvider().notNull(),
    providerAccountId: text().notNull(),
    email: text(),
    createdAt: createdAt(),
  },
  (t) => [unique().on(t.provider, t.providerAccountId), index().on(t.userId)],
);

/** Solo se guarda el SHA-256 del token; el token viaja en la cookie `__Host-`. */
export const sessions = pgTable(
  'sessions',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text().notNull().unique(),
    userAgent: text(),
    createdAt: createdAt(),
    lastSeenAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    revokedAt: timestamp({ withTimezone: true }),
  },
  (t) => [index().on(t.userId)],
);

/**
 * Aparatos que reciben avisos (D34, docs/12): uno por sesión, porque cada navegador tiene una sesión
 * y una suscripción. La dirección y las claves las da el navegador; sirven para escribirle.
 */
export const pushSubscriptions = pgTable('push_subscriptions', {
  sessionId: uuid()
    .primaryKey()
    .references(() => sessions.id, { onDelete: 'cascade' }),
  endpoint: text().notNull().unique(),
  p256dh: text().notNull(),
  auth: text().notNull(),
  createdAt: createdAt(),
});

// ── Campañas ───────────────────────────────────────────────────────────────

/** Lo valida `@gme/contracts` (`CampaignVoices`) al leerlo. */
export interface StoredVoices {
  cast?: { name: string; voice: string; by: string }[];
  /** Ids de voz por hueco (`narrator`, `male`…). */
  ids?: Record<string, string>;
}

export const campaigns = pgTable(
  'campaigns',
  {
    id: uuid().primaryKey().defaultRandom(),
    ownerId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: text().notNull(),
    kind: campaignKind().notNull(),
    rpgSystem: text().notNull(),
    genres: text()
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    playMode: playMode().notNull().default('solo'),
    /** Reglas propias del sistema: `generic` (solo Mythic) o `tor-strider` (The One Ring). */
    ruleset: text().notNull().default('generic'),
    /** Estado de campaña del sistema (p. ej. la Compañía de The One Ring); lo valida su módulo. */
    systemState: jsonb().$type<Record<string, unknown>>().notNull().default({}),
    ruleSettings: jsonb().$type<RuleSettings>().notNull(),
    /** Reparto de voces (D27): qué voz tiene cada personaje y las voces propias de la campaña. */
    voices: jsonb().$type<StoredVoices>().notNull().default({}),
    suggestedMeaningTables: text()
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    archivedAt: timestamp({ withTimezone: true }),
  },
  (t) => [index().on(t.ownerId)],
);

/** Miembros de una campaña (D3, D14): `owner`, `player` o `viewer`. */
export const campaignMembers = pgTable(
  'campaign_members',
  {
    campaignId: uuid()
      .notNull()
      .references(() => campaigns.id, { onDelete: 'cascade' }),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: memberRole().notNull(),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.campaignId, t.userId] }), index().on(t.userId)],
);

export const playerCharacters = pgTable(
  'player_characters',
  {
    id: uuid().primaryKey().defaultRandom(),
    campaignId: uuid()
      .notNull()
      .references(() => campaigns.id, { onDelete: 'cascade' }),
    name: text().notNull(),
    concept: text().notNull().default(''),
    notes: text().notNull().default(''),
    /** Quién lleva al héroe en la mesa (juego en grupo con una sola pantalla). */
    playerName: text().notNull().default(''),
    /** Hoja del sistema (p. ej. héroe de The One Ring); la valida el módulo del sistema. */
    sheet: jsonb().$type<Record<string, unknown>>().notNull().default({}),
    sortOrder: integer().notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index().on(t.campaignId)],
);

/** Hilos, personajes y features de la campaña; las listas de cada aventura los referencian. */
export const elements = pgTable(
  'elements',
  {
    id: uuid().primaryKey().defaultRandom(),
    campaignId: uuid()
      .notNull()
      .references(() => campaigns.id, { onDelete: 'cascade' }),
    kind: elementKind().notNull(),
    name: text().notNull(),
    notes: text().notNull().default(''),
    status: elementStatus().notNull().default('active'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index().on(t.campaignId)],
);

// ── Aventuras y escenas ────────────────────────────────────────────────────

/** Marcador de progreso guardado (docs/02 §2.9). */
export interface StoredTrack extends ProgressTrack {
  id: string;
  /** El hilo de la lista que el marcador lleva a su desenlace. */
  threadId: string;
  /** Fases (desde 0) cuyo Punto crítico ocurre al empezar la escena siguiente (p. 135). */
  pendingFlashpoints: number[];
  /** La Conclusión llegó en un cierre de escena: abre la siguiente tal como se espera (p. 139). */
  pendingConclusion: boolean;
}

/** Reglas avanzadas de Mythic de la aventura (docs/02 §2.9–2.11), en una sola columna. */
/** Escena programada (Keyed Scene, docs/02 §2.10): «si pasa X, ocurre Y». */
export interface StoredKeyedScene {
  id: string;
  /** Lo que ocurre. */
  event: string;
  /** La condición, en palabras de quien juega. */
  trigger: string;
  counter: { value: number; threshold: number } | null;
  /** El contador suma 1 al cerrar cada escena. */
  everyScene: boolean;
  diceCheck: { sides: number; atMost: number } | null;
  repeatable: boolean;
  /** Al ocurrir, un Evento Aleatorio con foco Contexto actual le da forma. */
  randomEvent: boolean;
  status: 'armed' | 'triggered' | 'spent';
}

/** Puntos de Peligro que quedan (p. 170); sin guardar, los del ajuste. */
export interface StoredPeril {
  remaining: number;
}

/** Sesión de juego: el número de la última y si sigue abierta. */
export interface StoredPlaySession {
  number: number;
  active: boolean;
  startedAt: string | null;
  endedAt: string | null;
}

/** Algo que la mesa le corrige al GM, o un aviso de que alguien volvió atrás (D24). */
export interface StoredCorrection {
  id: string;
  kind: 'note' | 'backtrack';
  text: string;
  targetEventId: string | null;
  userId: string;
  createdAt: string;
}

/**
 * Por dónde va una aventura pre-hecha (D35). Va aquí, con las reglas avanzadas, para que volver
 * atrás (D24) la devuelva a su sitio. Lo descubierto va en `adventure_reveals`: eso no se olvida.
 */
export interface StoredBookPosition {
  scene: string;
  /** Escenas por las que ya pasaron, en orden. */
  visited: string[];
  /** Escenas a las que llevó una tabla de encuentros, por la escena en que se tiró. */
  opened?: Record<string, string[]>;
}

export interface AdventureAdvanced {
  book?: StoredBookPosition;
  tracks?: StoredTrack[];
  keyedScenes?: StoredKeyedScene[];
  peril?: StoredPeril;
  session?: StoredPlaySession;
  /** Lista en uso de cada tipo; sin guardar, la principal (`lists.isDefault`). */
  listsInUse?: Partial<Record<'threads' | 'characters' | 'features', string>>;
  /** Correcciones que el GM aún no ha atendido. */
  corrections?: StoredCorrection[];
}

// ── Aventuras pre-hechas (D35, docs/13) ─────────────────────────────────────

/** Lo que se ve de una aventura de la biblioteca antes de jugarla. Lo valida `@gme/contracts`. */
export interface StoredBookInfo {
  credit: string;
  synopsis: string;
  language: 'es' | 'en';
  ruleset: string;
  system: string;
  heroes: { min: number; max: number };
  pregens: { key: string; name: string; concept: string }[];
  scenes: number;
  images: number;
}

/**
 * Biblioteca de cada cuenta: aventuras que subió para su uso. No se comparten: la mesa solo ve lo
 * que se va descubriendo. `content` es el archivo sin las imágenes; listar la biblioteca no lo lee.
 */
export const adventureBooks = pgTable(
  'adventure_books',
  {
    id: uuid().primaryKey().defaultRandom(),
    ownerId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** Clave de la aventura en su archivo: subirla otra vez la reemplaza. */
    key: text().notNull(),
    title: text().notNull(),
    info: jsonb().$type<StoredBookInfo>().notNull(),
    content: jsonb().$type<Record<string, unknown>>().notNull(),
    bytes: integer().notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [unique().on(t.ownerId, t.key)],
);

export const adventureBookImages = pgTable(
  'adventure_book_images',
  {
    bookId: uuid()
      .notNull()
      .references(() => adventureBooks.id, { onDelete: 'cascade' }),
    key: text().notNull(),
    mime: text().notNull(),
    width: integer().notNull(),
    height: integer().notNull(),
    image: bytea().notNull(),
  },
  (t) => [primaryKey({ columns: [t.bookId, t.key] })],
);

export const adventures = pgTable(
  'adventures',
  {
    id: uuid().primaryKey().defaultRandom(),
    campaignId: uuid()
      .notNull()
      .references(() => campaigns.id, { onDelete: 'cascade' }),
    number: integer().notNull(),
    title: text().notNull(),
    status: adventureStatus().notNull().default('active'),
    chaosFactor: smallint().notNull(),
    ruleOverrides: jsonb().$type<Partial<RuleSettings>>().notNull().default({}),
    /** Aventura de la biblioteca de la que sale (D35). Si su dueño la borra, la partida sigue sin ella. */
    bookId: uuid().references(() => adventureBooks.id, { onDelete: 'set null' }),
    /** Marcadores de progreso y demás reglas avanzadas (`AdventureAdvanced`). */
    advanced: jsonb().$type<AdventureAdvanced>().notNull().default({}),
    /** Bloque de 5 escenas en que se eligió el foco por última vez (política `onePerFiveScenes`). */
    lastFocusChoiceWindow: integer(),
    /** Cabeza de la cadena del registro: siguiente `seq` y hash del último evento. */
    nextSeq: integer().notNull().default(0),
    headHash: text(),
    /** Sube con cada cambio de estado. */
    version: integer().notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [unique().on(t.campaignId, t.number), index().on(t.bookId)],
);

export interface ListSlotRow {
  elementId: string | null;
  crossedOut: boolean;
}

/** Los 25 renglones van en `jsonb`: siempre se leen y escriben juntos. */
export const lists = pgTable(
  'lists',
  {
    id: uuid().primaryKey().defaultRandom(),
    adventureId: uuid()
      .notNull()
      .references(() => adventures.id, { onDelete: 'cascade' }),
    kind: listKind().notNull(),
    /** Listas múltiples (p. 169): «Ciudad», «Mazmorra». La principal puede no tener nombre. */
    label: text(),
    /** La principal de su tipo: nace con la aventura y no se quita. */
    isDefault: boolean().notNull().default(true),
    slots: jsonb().$type<ListSlotRow[]>().notNull(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex()
      .on(t.adventureId, t.kind)
      .where(sql`is_default`),
  ],
);

export const scenes = pgTable(
  'scenes',
  {
    id: uuid().primaryKey().defaultRandom(),
    adventureId: uuid()
      .notNull()
      .references(() => adventures.id, { onDelete: 'cascade' }),
    number: integer().notNull(),
    type: sceneType().notNull(),
    expectedText: text(),
    testRoll: smallint(),
    summary: text(),
    pcInControl: boolean(),
    chaosBefore: smallint().notNull(),
    chaosAfter: smallint(),
    startedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    endedAt: timestamp({ withTimezone: true }),
    /** Se volvió a un punto anterior a esta escena: ya no cuenta, pero sus eventos la citan (D24). */
    undoneAt: timestamp({ withTimezone: true }),
  },
  (t) => [
    uniqueIndex()
      .on(t.adventureId, t.number)
      .where(sql`undone_at is null`),
  ],
);

/** Lo que hace falta para dejar la aventura como estaba en un punto (D24). */
export interface CheckpointState {
  chaosFactor: number;
  lastFocusChoiceWindow: number | null;
  advanced: AdventureAdvanced;
  lists: {
    id: string;
    kind: 'threads' | 'characters' | 'features';
    label: string | null;
    isDefault: boolean;
    slots: ListSlotRow[];
  }[];
  /** Las escenas que contaban, en orden, con lo que cambia al cerrarlas. */
  scenes: {
    id: string;
    number: number;
    summary: string | null;
    pcInControl: boolean | null;
    chaosAfter: number | null;
    endedAt: string | null;
  }[];
  /** Solo en The One Ring: la Compañía y las hojas de sus héroes. */
  tor?: {
    systemState: Record<string, unknown>;
    heroes: { id: string; sheet: Record<string, unknown> }[];
  };
}

/**
 * Puntos a los que se puede volver: el estado de la aventura justo antes de cada jugada que lo
 * cambia. Se conservan los últimos (`CHECKPOINTS_KEPT`).
 */
export const adventureCheckpoints = pgTable(
  'adventure_checkpoints',
  {
    adventureId: uuid()
      .notNull()
      .references(() => adventures.id, { onDelete: 'cascade' }),
    /** `seq` del primer evento de la jugada, y el siguiente al último. */
    seq: integer().notNull(),
    endSeq: integer().notNull(),
    state: jsonb().$type<CheckpointState>().notNull(),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.adventureId, t.seq] })],
);

// ── Registro del oráculo (solo inserción, docs/01 §1.8.2) ──────────────────

export const oracleEvents = pgTable(
  'oracle_events',
  {
    /** Lo genera la aplicación: forma parte del cuerpo con hash. */
    id: uuid().primaryKey(),
    adventureId: uuid()
      .notNull()
      .references(() => adventures.id, { onDelete: 'cascade' }),
    sceneId: uuid().references(() => scenes.id, { onDelete: 'cascade' }),
    seq: integer().notNull(),
    kind: oracleEventKind().notNull(),
    actorType: actorType().notNull(),
    actorId: text().notNull(),
    input: jsonb().notNull(),
    value: jsonb().notNull(),
    trace: jsonb().notNull(),
    rolls: jsonb().notNull(),
    rollSource: rollSource().notNull(),
    engineVersion: text().notNull(),
    contentVersions: jsonb().$type<Record<string, string>>().notNull(),
    prevHash: text(),
    hash: text().notNull().unique(),
    signature: text().notNull(),
    /** Evento anulado por este retcon. */
    retconOf: uuid(),
    createdAt: timestamp({ withTimezone: true }).notNull(),
  },
  (t) => [unique().on(t.adventureId, t.seq), index().on(t.retconOf)],
);

export const journalEntries = pgTable(
  'journal_entries',
  {
    id: uuid().primaryKey().defaultRandom(),
    adventureId: uuid()
      .notNull()
      .references(() => adventures.id, { onDelete: 'cascade' }),
    sceneId: uuid().references(() => scenes.id, { onDelete: 'set null' }),
    authorId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    body: text().notNull(),
    linkedEventIds: uuid()
      .array()
      .notNull()
      .default(sql`'{}'::uuid[]`),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index().on(t.adventureId)],
);

// ── Seguridad y fiabilidad ─────────────────────────────────────────────────

/** Eventos de seguridad: login, logout, revocaciones, borrados (docs/01 §1.8.3). Sin PII. */
export const auditLog = pgTable(
  'audit_log',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid().references(() => users.id, { onDelete: 'set null' }),
    kind: text().notNull(),
    data: jsonb().$type<Record<string, unknown>>().notNull().default({}),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.userId)],
);

/** `Idempotency-Key`: la respuesta guardada evita repetir una tirada al reintentar. */
export const idempotencyKeys = pgTable(
  'idempotency_keys',
  {
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    key: text().notNull(),
    requestHash: text().notNull(),
    /** `null` mientras la petición original sigue en curso. */
    statusCode: integer(),
    response: jsonb(),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.key] })],
);

// ── MCP: servidor de autorización OAuth 2.1 (docs/06-mcp.md) ────────────────

/** Clientes registrados con Dynamic Client Registration (RFC 7591); todos públicos, con PKCE. */
export const mcpClients = pgTable('mcp_clients', {
  /** `client_id` aleatorio que entregamos en el registro. */
  id: text().primaryKey(),
  name: text().notNull(),
  /** Coincidencia exacta: solo https o loopback http. */
  redirectUris: text()
    .array()
    .notNull()
    .default(sql`'{}'::text[]`),
  clientUri: text(),
  createdAt: createdAt(),
});

/** Autorización que un usuario dio a un cliente ("Apps conectadas"); revocarla anula sus tokens. */
export const mcpGrants = pgTable(
  'mcp_grants',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    clientId: text()
      .notNull()
      .references(() => mcpClients.id, { onDelete: 'cascade' }),
    scope: text().notNull(),
    resource: text().notNull(),
    createdAt: createdAt(),
    lastUsedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    revokedAt: timestamp({ withTimezone: true }),
  },
  (t) => [index().on(t.userId)],
);

/** Códigos de autorización: un solo uso, 60 s. Solo se guarda su SHA-256. */
export const mcpAuthCodes = pgTable('mcp_auth_codes', {
  codeHash: text().primaryKey(),
  grantId: uuid()
    .notNull()
    .references(() => mcpGrants.id, { onDelete: 'cascade' }),
  redirectUri: text().notNull(),
  codeChallenge: text().notNull(),
  expiresAt: timestamp({ withTimezone: true }).notNull(),
  createdAt: createdAt(),
});

export const mcpTokenKind = pgEnum('mcp_token_kind', ['access', 'refresh']);

/** Tokens opacos (solo SHA-256). Un refresh usado se marca: si reaparece, se revoca el grant. */
export const mcpTokens = pgTable(
  'mcp_tokens',
  {
    tokenHash: text().primaryKey(),
    grantId: uuid()
      .notNull()
      .references(() => mcpGrants.id, { onDelete: 'cascade' }),
    kind: mcpTokenKind().notNull(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    usedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.grantId)],
);

// ── Mesa compartida (D14) ──────────────────────────────────────────────────

/**
 * Invitaciones a una campaña: enlace reutilizable (hasta `maxUses` uniones), caduca a los 7 días y
 * el dueño puede revocarlo. Solo se guarda el SHA-256 del token; el token sale una única vez.
 */
export const campaignInvites = pgTable(
  'campaign_invites',
  {
    id: uuid().primaryKey().defaultRandom(),
    campaignId: uuid()
      .notNull()
      .references(() => campaigns.id, { onDelete: 'cascade' }),
    createdBy: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text().notNull().unique(),
    role: memberRole().notNull().default('player'),
    maxUses: smallint().notNull(),
    uses: smallint().notNull().default(0),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    revokedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.campaignId)],
);

// ── Voz del GM (D15) ───────────────────────────────────────────────────────

/**
 * Audio de una narración generado en el servidor: una sola vez por narración (las dos PCs piden el
 * mismo) y con caducidad, porque el disco de Render gratis se borra en cada reinicio.
 */
export const narrationAudio = pgTable(
  'narration_audio',
  {
    eventId: uuid()
      .primaryKey()
      .references(() => oracleEvents.id, { onDelete: 'cascade' }),
    provider: text().notNull(),
    model: text().notNull(),
    voiceId: text().notNull(),
    mime: text().notNull(),
    audio: bytea().notNull(),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.createdAt)],
);

export const illustrationStatus = pgEnum('illustration_status', ['pending', 'ready', 'failed']);

/**
 * Ilustraciones de la partida (D26, docs/10). No son eventos del registro: se guardan con el diario
 * y se pueden borrar. La imagen va en su propia tabla para que listarlas no la cargue.
 */
export const illustrations = pgTable(
  'illustrations',
  {
    id: uuid().primaryKey().defaultRandom(),
    adventureId: uuid()
      .notNull()
      .references(() => adventures.id, { onDelete: 'cascade' }),
    sceneId: uuid().references(() => scenes.id, { onDelete: 'set null' }),
    eventId: uuid().references(() => oracleEvents.id, { onDelete: 'set null' }),
    authorId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    source: actorType().notNull(),
    caption: text().notNull(),
    description: text().notNull(),
    /** Sin estilo, servicio ni modelo: la subió alguien de la mesa (D29). */
    style: text(),
    shape: text().notNull(),
    status: illustrationStatus().notNull().default('pending'),
    /** Código del fallo (`IllustrationError`). */
    error: text(),
    service: text(),
    model: text(),
    /** Retratos de quienes salen (D29). Sin clave foránea: si se borra uno, la imagen sigue igual. */
    portraitIds: uuid()
      .array()
      .notNull()
      .default(sql`'{}'::uuid[]`),
    /** Cuántos de ellos aceptó el servicio como imagen de referencia. */
    portraitsSent: integer().notNull().default(0),
    width: integer(),
    height: integer(),
    /** Cuándo empezó el último intento: si tarda demasiado, es que el servidor se reinició. */
    startedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.adventureId)],
);

export const illustrationImages = pgTable('illustration_images', {
  illustrationId: uuid()
    .primaryKey()
    .references(() => illustrations.id, { onDelete: 'cascade' }),
  mime: text().notNull(),
  image: bytea().notNull(),
});

/**
 * Lo que la mesa ya descubrió de una aventura pre-hecha (D35): escenas, pistas, cartas, mapas. Es una
 * copia del texto, para que el diario lo conserve aunque la aventura se borre de la biblioteca.
 */
export const adventureReveals = pgTable(
  'adventure_reveals',
  {
    id: uuid().primaryKey().defaultRandom(),
    adventureId: uuid()
      .notNull()
      .references(() => adventures.id, { onDelete: 'cascade' }),
    sceneId: uuid().references(() => scenes.id, { onDelete: 'set null' }),
    /** La imagen que traía, copiada al álbum de la partida. */
    illustrationId: uuid().references(() => illustrations.id, { onDelete: 'set null' }),
    source: actorType().notNull(),
    /** `BookRevealKind`: scene, clue, table, handout o combat. */
    kind: text().notNull(),
    /** Clave en el archivo (en las pistas, `escena/pista`). */
    key: text().notNull(),
    title: text().notNull(),
    text: text().notNull(),
    /** En las pistas: success, great o failure. */
    result: text(),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.adventureId)],
);

/**
 * Retratos (D29, docs/10): uno por personaje, jugador o de la lista de Personajes. Al repintarlo, la
 * imagen anterior se queda hasta que llega la nueva.
 */
export const portraits = pgTable(
  'portraits',
  {
    id: uuid().primaryKey().defaultRandom(),
    campaignId: uuid()
      .notNull()
      .references(() => campaigns.id, { onDelete: 'cascade' }),
    playerCharacterId: uuid().references(() => playerCharacters.id, { onDelete: 'cascade' }),
    elementId: uuid().references(() => elements.id, { onDelete: 'cascade' }),
    /** Quien lo pidió. El retrato es de la campaña: si se va, se queda. */
    authorId: uuid().references(() => users.id, { onDelete: 'set null' }),
    source: actorType().notNull(),
    description: text().notNull(),
    style: text(),
    status: illustrationStatus().notNull().default('pending'),
    error: text(),
    service: text(),
    model: text(),
    width: integer(),
    height: integer(),
    startedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    /** Cuándo llegó la imagen que se ve; nulo si aún no hay. */
    imageAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    index().on(t.campaignId),
    uniqueIndex().on(t.playerCharacterId),
    uniqueIndex().on(t.elementId),
    check('portraits_one_character', sql`num_nonnulls(${t.playerCharacterId}, ${t.elementId}) = 1`),
  ],
);

export const portraitImages = pgTable('portrait_images', {
  portraitId: uuid()
    .primaryKey()
    .references(() => portraits.id, { onDelete: 'cascade' }),
  mime: text().notNull(),
  image: bytea().notNull(),
});

/**
 * Versión pulida de una escena en la crónica (D33, docs/14): una por escena. Lo jugado no se guarda
 * aquí: se arma cada vez con el registro y el diario.
 */
export const chronicleChapters = pgTable(
  'chronicle_chapters',
  {
    sceneId: uuid()
      .primaryKey()
      .references(() => scenes.id, { onDelete: 'cascade' }),
    adventureId: uuid()
      .notNull()
      .references(() => adventures.id, { onDelete: 'cascade' }),
    title: text(),
    body: text().notNull(),
    source: actorType().notNull(),
    /** Quien la escribió. El capítulo es de la mesa: si se va, se queda. */
    authorId: uuid().references(() => users.id, { onDelete: 'set null' }),
    /** Se lee esta versión; si no, lo jugado. */
    chosen: boolean().notNull().default(true),
    writtenAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index().on(t.adventureId)],
);

/** Imágenes pedidas en cada mes (UTC), para el tope mensual. Borrarlas no devuelve nada. */
export const imageUsage = pgTable('image_usage', {
  month: text().primaryKey(),
  images: integer().notNull().default(0),
  updatedAt: updatedAt(),
});

/** Créditos de voz gastados en cada mes (`2026-12`, UTC), para el tope mensual. */
export const voiceUsage = pgTable('voice_usage', {
  month: text().primaryKey(),
  credits: integer().notNull().default(0),
  updatedAt: updatedAt(),
});

/**
 * GM en la web (D37, docs/16): campañas en las que Claude dirige desde la app por la API de
 * Anthropic. Que haya fila es que está encendido; apagarlo la borra.
 */
export const gmWebCampaigns = pgTable('gm_web_campaigns', {
  campaignId: uuid()
    .primaryKey()
    .references(() => campaigns.id, { onDelete: 'cascade' }),
  enabledBy: uuid().references(() => users.id, { onDelete: 'set null' }),
  enabledAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

/** Un turno del GM: desde que lee los mensajes de la mesa hasta que contesta (D37). */
export const gmWebTurns = pgTable(
  'gm_web_turns',
  {
    id: uuid().primaryKey().defaultRandom(),
    adventureId: uuid()
      .notNull()
      .references(() => adventures.id, { onDelete: 'cascade' }),
    status: text({ enum: ['running', 'done', 'failed', 'interrupted'] }).notNull(),
    /** Por qué no terminó bien (`budget`, `refusal`, `limit`, `api`…); nulo si terminó bien. */
    error: text(),
    /** Detalle corto del error (p. ej. la categoría de un rechazo). Nunca el texto de la partida. */
    detail: text(),
    /** La herramienta que está usando ahora, para el «pensando…» de la Mesa. */
    activity: text(),
    apiCalls: integer().notNull().default(0),
    toolCalls: integer().notNull().default(0),
    inputTokens: integer().notNull().default(0),
    outputTokens: integer().notNull().default(0),
    cacheReadTokens: integer().notNull().default(0),
    cacheWriteTokens: integer().notNull().default(0),
    /** Gasto estimado del turno, en millonésimas de dólar. */
    costMicros: integer().notNull().default(0),
    /** Tramo del registro firmado que escribió este turno (`seq` del primero y del último). */
    firstSeq: integer(),
    lastSeq: integer(),
    requestedBy: uuid().references(() => users.id, { onDelete: 'set null' }),
    startedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    endedAt: timestamp({ withTimezone: true }),
  },
  (t) => [
    index().on(t.adventureId, t.startedAt),
    // Un turno a la vez por aventura, aunque algo falle en la cola de memoria.
    uniqueIndex('gm_web_turns_one_running')
      .on(t.adventureId)
      .where(sql`${t.status} = 'running'`),
  ],
);

/**
 * La conversación con Claude de cada aventura (D37), tal cual: solo se añaden filas. `seq` da el
 * orden en que se le mandan; es nulo mientras el mensaje de un jugador espera turno o si se rechazó.
 */
export const gmWebMessages = pgTable(
  'gm_web_messages',
  {
    id: uuid().primaryKey().defaultRandom(),
    adventureId: uuid()
      .notNull()
      .references(() => adventures.id, { onDelete: 'cascade' }),
    seq: integer(),
    role: text({ enum: ['user', 'assistant'] }).notNull(),
    /** `player`: lo que escribe un jugador; `context`: la presentación de la partida; `toolResults`; `gm`. */
    kind: text({ enum: ['player', 'context', 'toolResults', 'gm'] }).notNull(),
    /** `pending`: espera turno; `sent`: ya es parte de la conversación; `refused`: Claude no lo aceptó. */
    state: text({ enum: ['pending', 'sent', 'refused'] })
      .notNull()
      .default('sent'),
    authorId: uuid().references(() => users.id, { onDelete: 'set null' }),
    /** Lo que escribió el jugador, para mostrarlo en el chat. */
    text: text(),
    /** Los bloques que se le mandan a Claude o que devolvió (pensamiento incluido), sin tocar. */
    content: jsonb().$type<unknown[]>(),
    turnId: uuid().references(() => gmWebTurns.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (t) => [unique().on(t.adventureId, t.seq), index().on(t.adventureId, t.createdAt)],
);

/** Gasto estimado del GM en la web en cada mes (`2026-12`, UTC), para el tope mensual. */
export const gmWebUsage = pgTable('gm_web_usage', {
  month: text().primaryKey(),
  costMicros: integer().notNull().default(0),
  apiCalls: integer().notNull().default(0),
  updatedAt: updatedAt(),
});
