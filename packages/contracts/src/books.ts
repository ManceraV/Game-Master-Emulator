/**
 * Aventuras pre-hechas (D35, docs/13): el formato del archivo que se sube a la biblioteca y lo que
 * la Mesa puede pedir de una aventura en curso.
 *
 * El archivo separa tres cosas: lo que se lee en voz alta (`read`), lo que se puede saber (`clues`,
 * una por tirada o acción) y lo que es solo del GM (`gm`). El navegador recibe el nombre y la
 * sinopsis, la escena en curso y lo ya descubierto; el resto no sale del servidor.
 */
import { JOURNEY_MAX_HEXES } from '@gme/engine';
import { z } from 'zod';
import type { EndpointDef } from './api.ts';
import { Id, OptionalText, PreparedAdventure, Text } from './schemas.ts';
import {
  Ruleset,
  ShadowSource,
  TorAdvancement,
  TorAdversary,
  TorAttitude,
  TorCompany,
  TorCulture,
  TorFoeStats,
  TorHeroBuild,
  TorHexTerrain,
  TorPerilousArea,
  TorRegion,
  TorResistance,
  TorRisk,
  TorSeason,
  TorSkill,
} from './tor.ts';

const Timestamp = z.iso.datetime();

export const BOOK_FORMAT = 'gme-adventure';
export const BOOK_VERSION = 1;

/** Tope del archivo subido. Se guarda en la base y pasa entero por la memoria del servidor. */
export const BOOK_MAX_BYTES = 12 * 1024 * 1024;
/** Lo mismo, con el sobre JSON de la petición. */
const BOOK_BODY_LIMIT = BOOK_MAX_BYTES + 64 * 1024;
/** Una imagen del archivo, ya descodificada. */
export const BOOK_IMAGE_MAX_BYTES = 2 * 1024 * 1024;
export const BOOK_MAX_IMAGES = 60;
/** Aventuras que puede guardar una cuenta. */
export const BOOKS_PER_USER = 20;

// ── El archivo ─────────────────────────────────────────────────────────────

/** Id dentro del archivo: minúsculas, números y guiones. */
export const BookKey = z.string().regex(/^[a-z0-9][a-z0-9-]{0,59}$/, {
  error: 'Usa minúsculas, números y guiones (60 como mucho).',
});
const Keys = (max: number) => z.array(BookKey).max(max).default([]);
const GmText = OptionalText(12_000).default('');

/** Lo que entra en las listas de la aventura. Se ve en la web: sin destripar nada. */
export const BookSeeds = z.strictObject({
  threads: z.array(Text(200)).max(10).default([]),
  characters: z.array(Text(200)).max(10).default([]),
  features: z.array(Text(200)).max(25).default([]),
});

/**
 * Lo que hay que conseguir para abrir una pista. Se ve antes de abrirla: dice qué se tira, no qué se
 * encuentra.
 */
export const BookCheck = z.strictObject({
  /** The One Ring: habilidad, VALOR, SABIDURÍA o prueba de Sombra. */
  kind: z.enum(['skill', 'valour', 'wisdom', 'shadow']).default('skill'),
  /** Cualquiera de estas habilidades vale. */
  skills: z.array(TorSkill).max(4).default([]),
  /** Dados de más o de menos. */
  dice: z.int().min(-3).max(3).default(0),
  risk: TorRisk.optional(),
  shadow: z.strictObject({ source: ShadowSource, points: z.int().min(1).max(10) }).optional(),
  /** Lo tira cada héroe, no uno por todos. */
  each: z.boolean().default(false),
  /** La tirada en palabras, para otros sistemas («Percepción difícil») o para matizarla. */
  text: OptionalText(200).default(''),
});

/** Una pista: lo que se sabe o lo que pasa con una tirada o una acción. */
export const BookClue = z.strictObject({
  key: BookKey,
  /** Se ve antes de abrirla: «Examinar las huellas». Sin destripar lo que hay. */
  label: Text(160),
  check: BookCheck.optional(),
  /** Lo que se sabe o pasa al conseguirlo. */
  text: Text(4000),
  /** Además, con un gran éxito. */
  great: OptionalText(2000).default(''),
  /** Lo que pasa al fallar. */
  failure: OptionalText(2000).default(''),
  gm: GmText,
  /** No aparece hasta que se abre alguna de estas pistas de la escena. */
  after: Keys(6),
  /** Lo que se les entrega al abrirla. */
  handouts: Keys(4),
  /** Entra en las listas al abrirla. */
  adds: BookSeeds.optional(),
});

/** Por dónde se sigue. La etiqueta se ve: no debe contar lo que hay al otro lado. */
export const BookExit = z.strictObject({
  to: BookKey,
  label: Text(160),
  /** No aparece hasta que se abre alguna de estas pistas de la escena. */
  after: Keys(6),
  gm: OptionalText(1000).default(''),
});

export const BookScene = z.strictObject({
  key: BookKey,
  part: BookKey,
  /** Para el GM. */
  title: Text(160),
  /** Lo que ve la mesa: un nombre que no destripe. */
  label: Text(160),
  /** Una frase para el GM: qué pasa aquí. */
  summary: OptionalText(500).default(''),
  /** Para leer en voz alta, por párrafos. */
  read: z.array(Text(1900)).max(12).default([]),
  gm: GmText,
  clues: z.array(BookClue).max(40).default([]),
  exits: z.array(BookExit).max(20).default([]),
  places: Keys(10),
  characters: Keys(20),
  combats: Keys(8),
  journeys: Keys(4),
  councils: Keys(4),
  tables: Keys(6),
  handouts: Keys(10),
  treasures: Keys(12),
});

export const BookPart = z.strictObject({
  key: BookKey,
  /** Se ve en la Mesa. */
  title: Text(120),
  summary: OptionalText(2000).default(''),
});

const entry = { key: BookKey, name: Text(160), gm: GmText };
export const BookPlace = z.strictObject(entry);
export const BookTreasure = z.strictObject(entry);
export const BookCharacter = z.strictObject({
  ...entry,
  role: OptionalText(200).default(''),
  /** Cómo interpretarlo: voz, gestos, qué quiere. */
  portrayal: OptionalText(2000).default(''),
});

/** Cuántos: un número, o según los héroes («uno por héroe», «uno menos que los héroes»). */
export const BookCount = z.union([
  z.int().min(1).max(20),
  z.strictObject({
    perHero: z.int().min(0).max(5),
    base: z.int().min(-10).max(20).default(0),
    min: z.int().min(0).max(20).default(0),
    max: z.int().min(0).max(20).optional(),
  }),
]);

export const BookAdversary = z.strictObject({
  ...entry,
  /** The One Ring: el de las reglas… */
  adversary: TorAdversary.optional(),
  /** …o con sus propias estadísticas (mandan sobre lo anterior). */
  stats: TorFoeStats.optional(),
  /** Otros sistemas: su ficha en palabras. */
  sheet: OptionalText(2000).default(''),
});

export const BookCombat = z.strictObject({
  key: BookKey,
  /** Se ve antes de empezarlo. */
  label: Text(160),
  /** Se ve al empezar. */
  description: OptionalText(300).default(''),
  foes: z
    .array(
      z.strictObject({
        adversary: BookKey,
        count: BookCount.default(1),
        /** Quien manda o el monstruo de la escena: una mesa pequeña lo debilita, no lo quita. */
        leader: z.boolean().default(false),
        hatred: TorCulture.optional(),
      }),
    )
    .min(1)
    .max(8),
  darkness: z.boolean().default(false),
  sunlight: z.boolean().default(false),
  fire: z.boolean().default(false),
  cramped: z.boolean().default(false),
  /** Refuerzos: se suman al combate en curso, si lo hay. */
  joins: z.boolean().default(false),
  gm: GmText,
});

export const BookJourney = z.strictObject({
  key: BookKey,
  label: Text(160),
  from: Text(120),
  to: Text(120),
  season: TorSeason.optional(),
  /** El camino por tramos, en orden. */
  stages: z
    .array(
      z.strictObject({
        hexes: z.int().min(1).max(JOURNEY_MAX_HEXES),
        terrain: TorHexTerrain.default('open'),
        region: TorRegion,
      }),
    )
    .min(1)
    .max(20),
  perils: z
    .array(TorPerilousArea.omit({ left: true }))
    .max(10)
    .default([]),
  gm: GmText,
});

export const BookCouncil = z.strictObject({
  key: BookKey,
  label: Text(160),
  /** Se ven al empezar. */
  goal: Text(300),
  audience: OptionalText(120).default(''),
  resistance: TorResistance,
  attitude: TorAttitude.default('open'),
  gm: GmText,
});

/** Dados de una tabla: `feat` es el dado de Proeza (11 = Ojo de Sauron, 12 = runa de Gandalf). */
export const BOOK_DICE = ['d4', 'd6', 'd8', 'd10', 'd12', 'd20', 'd100', 'feat'] as const;

/** Encuentros al azar y otras tablas: la mesa tira y solo ve lo que sale. */
export const BookTable = z.strictObject({
  key: BookKey,
  /** Se ve antes de tirar. */
  label: Text(160),
  die: z.enum(BOOK_DICE).default('d6'),
  entries: z
    .array(
      z.strictObject({
        from: z.int().min(1).max(100),
        to: z.int().min(1).max(100).optional(),
        text: Text(2000),
        /** La escena a la que lleva: aparece entre los caminos. */
        scene: BookKey.optional(),
      }),
    )
    .min(1)
    .max(100),
  gm: GmText,
});

/** Algo para enseñar a la mesa: una carta, un retrato, un mapa sin secretos. */
export const BookHandout = z.strictObject({
  key: BookKey,
  title: Text(160),
  text: OptionalText(8000).default(''),
  /** Clave de `images`. */
  image: BookKey.optional(),
  /** Solo para el GM: un mapa con secretos a la vista. No se puede enseñar. */
  secret: z.boolean().default(false),
  gm: GmText,
});

/** Héroe pregenerado. Se ve antes de empezar, para elegir. */
export const BookHero = z.strictObject({
  key: BookKey,
  name: Text(80),
  /** Quién es, en una frase. */
  concept: OptionalText(300).default(''),
  notes: OptionalText(4000).default(''),
  /** The One Ring: cómo está hecho, y lo que trae ganado por encima de un héroe nuevo. */
  tor: z
    .strictObject({ build: TorHeroBuild, advancement: TorAdvancement.partial().optional() })
    .optional(),
});

export const BookImage = z.strictObject({
  /** PNG, JPEG o WebP en base64. */
  data: z.base64().max(Math.ceil(BOOK_IMAGE_MAX_BYTES / 3) * 4),
});

export const BookFile = z.strictObject({
  format: z.literal(BOOK_FORMAT),
  version: z.literal(BOOK_VERSION),
  /** Identifica la aventura: subir otra vez la misma clave la reemplaza. */
  key: BookKey,
  title: Text(120),
  credit: OptionalText(300).default(''),
  language: z.enum(['es', 'en']),
  ruleset: Ruleset,
  /** Para otros sistemas: cuál es. */
  system: OptionalText(80).default(''),
  genres: z.array(Text(40)).max(10).default([]),
  /** Héroes para los que está escrita. Con menos, los combates se ajustan solos. */
  heroes: z.strictObject({ min: z.int().min(1).max(8), max: z.int().min(1).max(10) }),
  /** Se lee antes de jugarla: sin destripar nada. */
  synopsis: Text(1500),
  /** Todo lo que el GM debe saber antes de empezar. */
  gm: z.strictObject({
    background: GmText,
    guidance: GmText,
    smallTable: OptionalText(4000).default(''),
  }),
  /** Reglas de Mythic para aventuras preparadas (D20). */
  prepared: PreparedAdventure.default({ enabled: true, diminisher: null }),
  seeds: BookSeeds.prefault({}),
  start: BookKey,
  parts: z.array(BookPart).min(1).max(20),
  scenes: z.array(BookScene).min(1).max(150),
  places: z.array(BookPlace).max(100).default([]),
  characters: z.array(BookCharacter).max(100).default([]),
  adversaries: z.array(BookAdversary).max(60).default([]),
  combats: z.array(BookCombat).max(60).default([]),
  journeys: z.array(BookJourney).max(20).default([]),
  councils: z.array(BookCouncil).max(20).default([]),
  tables: z.array(BookTable).max(30).default([]),
  handouts: z.array(BookHandout).max(80).default([]),
  treasures: z.array(BookTreasure).max(100).default([]),
  pregens: z.array(BookHero).max(12).default([]),
  images: z.record(BookKey, BookImage).default({}),
});
export type BookFile = z.infer<typeof BookFile>;
/** Lo que se guarda: el archivo sin las imágenes, que van en su tabla. */
export const BookContent = BookFile.omit({ images: true });
export type BookContent = z.infer<typeof BookContent>;
export type BookScene = z.infer<typeof BookScene>;
export type BookClue = z.infer<typeof BookClue>;
export type BookCombat = z.infer<typeof BookCombat>;

export interface BookProblem {
  /** Dónde: `scenes.posada.clues.0.handouts`. */
  path: string;
  message: string;
}

const COLLECTIONS = [
  'parts',
  'scenes',
  'places',
  'characters',
  'adversaries',
  'combats',
  'journeys',
  'councils',
  'tables',
  'handouts',
  'treasures',
  'pregens',
] as const;
/** Lo que una escena nombra por su clave. */
const SCENE_LINKS = [
  'places',
  'characters',
  'combats',
  'journeys',
  'councils',
  'tables',
  'handouts',
  'treasures',
] as const;

/** Lo que Zod no ve: claves repetidas, enlaces rotos y lo que no va con el sistema. */
export function bookProblems(book: BookContent, images: ReadonlySet<string>): BookProblem[] {
  const problems: BookProblem[] = [];
  const add = (path: string, message: string) => problems.push({ path, message });
  const known = {} as Record<(typeof COLLECTIONS)[number], Set<string>>;
  for (const name of COLLECTIONS) {
    const keys = new Set<string>();
    for (const { key } of book[name]) {
      if (keys.has(key)) add(`${name}.${key}`, 'Clave repetida.');
      keys.add(key);
    }
    known[name] = keys;
  }
  const needs = (path: string, kind: (typeof COLLECTIONS)[number], keys: readonly string[]) => {
    for (const key of keys) if (!known[kind].has(key)) add(path, `No existe «${key}» en ${kind}.`);
  };

  needs('start', 'scenes', [book.start]);
  if (book.heroes.min > book.heroes.max) add('heroes', 'El mínimo es mayor que el máximo.');

  for (const scene of book.scenes) {
    const at = `scenes.${scene.key}`;
    needs(`${at}.part`, 'parts', [scene.part]);
    for (const link of SCENE_LINKS) needs(`${at}.${link}`, link, scene[link]);
    const clues = new Set<string>();
    for (const clue of scene.clues) {
      if (clues.has(clue.key)) add(`${at}.clues.${clue.key}`, 'Clave repetida.');
      clues.add(clue.key);
    }
    const after = (path: string, keys: readonly string[]) => {
      for (const key of keys) if (!clues.has(key)) add(path, `No existe la pista «${key}» aquí.`);
    };
    for (const clue of scene.clues) {
      after(`${at}.clues.${clue.key}.after`, clue.after);
      if (clue.after.includes(clue.key)) {
        add(`${at}.clues.${clue.key}.after`, 'Una pista no puede esperarse a sí misma.');
      }
      needs(`${at}.clues.${clue.key}.handouts`, 'handouts', clue.handouts);
      for (const key of clue.handouts) {
        if (book.handouts.some((h) => h.key === key && h.secret)) {
          add(`${at}.clues.${clue.key}.handouts`, `«${key}» es solo para el GM.`);
        }
      }
      if (clue.check?.kind === 'shadow' && !clue.check.shadow) {
        add(`${at}.clues.${clue.key}.check`, 'Una prueba de Sombra necesita fuente y puntos.');
      }
    }
    scene.exits.forEach((exit, i) => {
      needs(`${at}.exits.${String(i)}`, 'scenes', [exit.to]);
      after(`${at}.exits.${String(i)}.after`, exit.after);
    });
  }

  // A una escena a la que no se llega desde el principio no la vería nadie.
  const reached = new Set([book.start]);
  for (const key of reached) {
    const scene = book.scenes.find((s) => s.key === key);
    for (const exit of scene?.exits ?? []) reached.add(exit.to);
    for (const table of scene?.tables ?? []) {
      const entries = book.tables.find((t) => t.key === table)?.entries ?? [];
      for (const { scene: to } of entries) if (to !== undefined) reached.add(to);
    }
  }
  for (const { key } of book.scenes) {
    if (!reached.has(key)) add(`scenes.${key}`, 'No se llega a ella desde el principio.');
  }

  const tor = book.ruleset === 'tor-strider';
  for (const combat of book.combats) {
    needs(
      `combats.${combat.key}.foes`,
      'adversaries',
      combat.foes.map((f) => f.adversary),
    );
  }
  for (const foe of book.adversaries) {
    if (tor && !foe.stats && !foe.adversary) {
      add(`adversaries.${foe.key}`, 'Necesita `stats` o un `adversary` de las reglas.');
    }
  }
  if (!tor) {
    if (book.journeys.length > 0) add('journeys', 'Solo para The One Ring.');
    if (book.councils.length > 0) add('councils', 'Solo para The One Ring.');
  }
  for (const journey of book.journeys) {
    if (journey.stages.reduce((n, s) => n + s.hexes, 0) > JOURNEY_MAX_HEXES) {
      add(`journeys.${journey.key}.stages`, `Como mucho ${String(JOURNEY_MAX_HEXES)} hexágonos.`);
    }
  }
  for (const table of book.tables) {
    const sides = bookDieSides(table.die);
    const rows = Array.from({ length: sides }, (_, i) => i + 1);
    const missing = rows.filter((n) => !table.entries.some((e) => inEntry(e, n)));
    if (missing.length > 0) {
      add(`tables.${table.key}`, `Falta qué pasa con: ${missing.slice(0, 12).join(', ')}.`);
    }
    for (const { scene } of table.entries) {
      if (scene !== undefined) needs(`tables.${table.key}`, 'scenes', [scene]);
    }
  }
  for (const handout of book.handouts) {
    if (handout.image !== undefined && !images.has(handout.image)) {
      add(`handouts.${handout.key}.image`, `No existe la imagen «${handout.image}».`);
    }
    if (handout.image === undefined && !handout.text) {
      add(`handouts.${handout.key}`, 'Necesita un texto o una imagen.');
    }
  }
  for (const hero of book.pregens) {
    if (tor && !hero.tor) add(`pregens.${hero.key}`, 'En The One Ring necesita `tor.build`.');
  }
  return problems;
}

export const bookDieSides = (die: (typeof BOOK_DICE)[number]): number =>
  die === 'feat' ? 12 : Number(die.slice(1));
export const inEntry = (entry: { from: number; to?: number | undefined }, n: number): boolean =>
  n >= entry.from && n <= (entry.to ?? entry.from);

/** Los errores de Zod con la misma forma, nombrando las cosas por su clave y no por su posición. */
function bookIssues(error: z.ZodError, raw: unknown): BookProblem[] {
  return error.issues.map((issue) => {
    let value = raw;
    const path = issue.path.map((step) => {
      value = (value as Record<PropertyKey, unknown> | null | undefined)?.[step];
      const key = typeof step === 'number' ? (value as { key?: unknown } | null)?.key : undefined;
      return typeof key === 'string' ? key : String(step);
    });
    return { path: path.join('.'), message: issue.message };
  });
}

export type BookReading =
  | { ok: true; book: BookContent; images: BookFile['images'] }
  /** `format`: no es una aventura. `version`: es de una versión de la app más nueva. */
  | { ok: false; reason: 'format' | 'version' | 'content'; problems: BookProblem[] };

/** Lee y revisa un archivo de aventura. La usan la biblioteca y la herramienta que lo empaqueta. */
export function readBookFile(raw: unknown): BookReading {
  const { format, version } = (raw ?? {}) as { format?: unknown; version?: unknown };
  if (format !== BOOK_FORMAT) return { ok: false, reason: 'format', problems: [] };
  if (typeof version === 'number' && version > BOOK_VERSION) {
    return { ok: false, reason: 'version', problems: [] };
  }
  const parsed = BookFile.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, reason: 'content', problems: bookIssues(parsed.error, raw) };
  }
  const { images, ...book } = parsed.data;
  const problems = bookProblems(book, new Set(Object.keys(images)));
  if (problems.length > 0) return { ok: false, reason: 'content', problems };
  return { ok: true, book, images };
}

// ── La biblioteca ──────────────────────────────────────────────────────────

/** Lo único de una aventura que se ve antes de jugarla. */
export const BookSummary = z.object({
  id: Id,
  key: z.string(),
  title: z.string(),
  credit: z.string(),
  synopsis: z.string(),
  language: z.enum(['es', 'en']),
  ruleset: Ruleset,
  system: z.string(),
  heroes: z.object({ min: z.int(), max: z.int() }),
  pregens: z.array(z.object({ key: z.string(), name: z.string(), concept: z.string() })),
  scenes: z.int(),
  images: z.int(),
  bytes: z.int(),
  /** Partidas que la usan ahora mismo. */
  playing: z.array(z.object({ adventureId: Id, title: z.string(), campaign: z.string() })),
  createdAt: Timestamp,
  updatedAt: Timestamp,
});
export type BookSummary = z.infer<typeof BookSummary>;
export const BookList = z.object({ books: z.array(BookSummary) });

/** El archivo tal cual: lo revisa el servidor, que dice qué falla y dónde. */
export const UploadBookRequest = z.object({ file: z.record(z.string(), z.unknown()) });

/** Empezar desde la biblioteca: qué aventura y qué héroes del libro se llevan. */
export const BookStart = z.object({
  bookId: Id,
  pregens: z.array(BookKey).max(4).default([]),
});

// ── La aventura en curso ───────────────────────────────────────────────────

export const BookResult = z.enum(['success', 'great', 'failure']);
export type BookResult = z.infer<typeof BookResult>;
export const BookRevealKind = z.enum(['scene', 'clue', 'table', 'handout', 'combat']);

/** Algo que la mesa ya sabe. Es una copia: se queda en el diario aunque se borre la aventura. */
export const BookReveal = z.object({
  id: Id,
  adventureId: Id,
  kind: BookRevealKind,
  /** Clave en el archivo (en las pistas, `escena/pista`). */
  key: z.string(),
  title: z.string(),
  text: z.string(),
  result: BookResult.nullable(),
  /** La imagen, si la trae: está entre las ilustraciones. */
  illustrationId: Id.nullable(),
  /** Escena de Mythic en la que se supo. */
  sceneId: Id.nullable(),
  source: z.enum(['user', 'mcpClient']),
  createdAt: Timestamp,
});
export type BookReveal = z.infer<typeof BookReveal>;

/** Lo que se ve de un combate del libro antes de empezarlo: cuántos, no quiénes. */
export const BookTableFit = z.object({
  heroes: z.int(),
  table: z.int(),
  booked: z.int(),
  foes: z.int(),
});

export const BookPlayScene = z.object({
  key: z.string(),
  part: z.string(),
  label: z.string(),
  read: z.array(z.string()),
  clues: z.array(
    z.object({
      key: z.string(),
      label: z.string(),
      check: BookCheck.nullable(),
      /** Aún sin abrir: `null`. */
      result: BookResult.nullable(),
    }),
  ),
  exits: z.array(z.object({ to: z.string(), label: z.string(), visited: z.boolean() })),
  combats: z.array(
    z.object({
      key: z.string(),
      label: z.string(),
      joins: z.boolean(),
      /** Solo si hay menos héroes de los que pide el libro. */
      fit: BookTableFit.nullable(),
    }),
  ),
  journeys: z.array(z.object({ key: z.string(), label: z.string() })),
  councils: z.array(z.object({ key: z.string(), label: z.string() })),
  tables: z.array(z.object({ key: z.string(), label: z.string(), die: z.enum(BOOK_DICE) })),
});
export type BookPlayScene = z.infer<typeof BookPlayScene>;

/** Lo que la Mesa sabe de la aventura: la escena en curso y lo descubierto. */
export const BookPlay = z.object({
  /** `null`: la aventura no sale de un libro, o su dueño lo borró de la biblioteca. */
  book: z
    .object({
      title: z.string(),
      credit: z.string(),
      synopsis: z.string(),
      /** Quien la subió puede ver lo que sabe el GM; los demás, solo lo descubierto. */
      mine: z.boolean(),
    })
    .nullable(),
  scene: BookPlayScene.nullable(),
  /** Escenas por las que ya pasaron, para volver. */
  visited: z.array(z.object({ key: z.string(), label: z.string() })),
  reveals: z.array(BookReveal),
});
export type BookPlay = z.infer<typeof BookPlay>;

/** Lo que sabe el GM de la escena en curso. Se pide aparte y solo lo ve quien subió la aventura. */
export const BookNotes = z.object({
  scene: z.string(),
  gm: z.string(),
  entries: z.array(
    z.object({
      kind: z.enum([
        'clue',
        'exit',
        'place',
        'character',
        'combat',
        'journey',
        'council',
        'table',
        'treasure',
        'handout',
      ]),
      title: z.string(),
      text: z.string(),
      /** Ruta de la imagen, si es un mapa del GM. */
      image: z.string().nullable(),
    }),
  ),
});
export type BookNotes = z.infer<typeof BookNotes>;

export const MoveBookRequest = z.object({ to: BookKey });
export const OpenClueRequest = z.object({ result: BookResult.default('success') });
/** Sin ajuste, el combate es el del libro aunque haya pocos héroes. */
export const StartBookCombatRequest = z.object({ adjust: z.boolean().default(true) });

const AdventureParams = z.object({ adventureId: Id });
const BookParams = z.object({ bookId: Id });
const EntryParams = z.object({ adventureId: Id, key: BookKey });

/** Mapas del GM: responde la imagen, no JSON. */
export const BOOK_IMAGE_PATH = '/adventures/:adventureId/book/images/:key';
export const BookImageParams = EntryParams;

const def = <const E extends EndpointDef>(e: E): E => e;

export const bookEndpoints = {
  listBooks: def({ method: 'GET', path: '/library', response: BookList }),
  uploadBook: def({
    method: 'POST',
    path: '/library',
    body: UploadBookRequest,
    response: BookSummary,
    status: 201,
    rateLimitPerMinute: 10,
    bodyLimit: BOOK_BODY_LIMIT,
  }),
  /** Una versión nueva de la misma aventura. Las partidas en curso siguen donde estaban. */
  replaceBook: def({
    method: 'POST',
    path: '/library/:bookId/file',
    params: BookParams,
    body: UploadBookRequest,
    response: BookSummary,
    rateLimitPerMinute: 10,
    bodyLimit: BOOK_BODY_LIMIT,
  }),
  deleteBook: def({
    method: 'DELETE',
    path: '/library/:bookId',
    params: BookParams,
    response: z.object({ ok: z.literal(true) }),
  }),
  getBookPlay: def({
    method: 'GET',
    path: '/adventures/:adventureId/book',
    params: AdventureParams,
    response: BookPlay,
  }),
  getBookNotes: def({
    method: 'GET',
    path: '/adventures/:adventureId/book/notes',
    params: AdventureParams,
    response: BookNotes,
  }),
  moveBook: def({
    method: 'POST',
    path: '/adventures/:adventureId/book/move',
    params: AdventureParams,
    body: MoveBookRequest,
    response: BookPlay,
  }),
  openClue: def({
    method: 'POST',
    path: '/adventures/:adventureId/book/clues/:key',
    params: EntryParams,
    body: OpenClueRequest,
    response: BookPlay,
  }),
  rollBookTable: def({
    method: 'POST',
    path: '/adventures/:adventureId/book/tables/:key',
    params: EntryParams,
    response: BookPlay,
  }),
  startBookCombat: def({
    method: 'POST',
    path: '/adventures/:adventureId/book/combats/:key',
    params: EntryParams,
    body: StartBookCombatRequest,
    response: BookPlay,
  }),
  startBookJourney: def({
    method: 'POST',
    path: '/adventures/:adventureId/book/journeys/:key',
    params: EntryParams,
    response: TorCompany,
  }),
  startBookCouncil: def({
    method: 'POST',
    path: '/adventures/:adventureId/book/councils/:key',
    params: EntryParams,
    response: BookPlay,
  }),
} as const;
