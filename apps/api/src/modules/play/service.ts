/**
 * Casos de uso del oráculo (docs/01 §1.6, docs/02). Cada jugada:
 *   1. autoriza y bloquea la aventura (`SELECT … FOR UPDATE`);
 *   2. llama al motor con el RNG del servidor (o con los dados físicos del jugador);
 *   3. en la misma transacción, escribe los eventos encadenados y firmados y aplica los efectos;
 *   4. devuelve los eventos y el estado nuevo.
 * REST y MCP comparten estas funciones.
 */
import { randomUUID } from 'node:crypto';
import {
  type AskFateQuestionBody,
  type ChaosOverrideBody,
  ELEMENT_KIND_BY_LIST,
  type EndSceneBody,
  type GenerateRandomEventBody,
  isRetconnable,
  type ListChange,
  type ListRollBody,
  type ListUpdateBody,
  type NpcBehaviorBody,
  type NpcStatisticBody,
  type PlayResponse,
  type RandomEventCause,
  type RetconBody,
  type RollDiceBody,
  type RollMeaningBody,
  type SceneAdjustmentBody,
  type StartFirstSceneBody,
  type TestExpectedSceneBody,
} from '@gme/contracts';
import {
  type AdventureAdvanced,
  type Database,
  elements,
  type Executor,
  journalEntries,
  scenes,
  type StoredCorrection,
} from '@gme/db';
import * as engine from '@gme/engine';
import { and, eq } from 'drizzle-orm';
import type { z } from 'zod';
import { AppError, conflict, notFound, ruleViolation } from '../../http/errors.ts';
import { PLAY_ROLES } from '../campaigns/access.ts';
import type { MeaningCatalog } from '../content/catalog.ts';
import type { Actor } from '../identity/actor.ts';
import {
  type AdventureLists,
  adventureFor,
  adventureState,
  currentScene,
  type LoadedAdventure,
  lastSceneNumber,
  listsInUse,
  loadLists,
  saveList,
  type StoredList,
} from './adventures.ts';
import {
  appendEvents,
  eventDtos,
  eventRow,
  type OracleEventKind,
  type PendingEvent,
  saveHead,
} from './ledger.ts';
import { saveCheckpoint, takeCheckpoint } from './checkpoints.ts';
import { checkKeyedScenes, occurKeyedScenes } from './keyed.ts';
import { pushListsInUse, useLists } from './list-sets.ts';
import type { OracleSigner } from './signer.ts';
import {
  occurPending,
  pendingConclusion,
  protectedThreadIds,
  recordProgress,
  resetDiscoveries,
} from './tracks.ts';

export interface PlayDeps {
  db: Database;
  catalog: MeaningCatalog;
  signer: OracleSigner;
  /** RNG del servidor; en producción `cryptoRng` (docs/01 §1.8.2). */
  rng: () => engine.Rng;
  now: () => Date;
  /** Se llama con cada jugada ya guardada; no puede lanzar ni hacer esperar (avisos, D34). */
  onPlayed?: (actor: Actor, play: PlayResult) => void;
}

type PlayResult = z.input<typeof PlayResponse>;
type SceneRow = typeof scenes.$inferSelect;
type Body<T extends z.ZodType> = z.output<T>;

export interface PlayContext {
  tx: Executor;
  deps: PlayDeps;
  actor: Actor;
  loaded: LoadedAdventure;
  /** La lista en uso de cada tipo, con los cambios de esta jugada. */
  lists: AdventureLists;
  dirtyLists: Set<engine.ListKind>;
  /** Todas las listas (p. 169), tal como se guardaron: los cambios de las que están en uso, en `lists`. */
  storedLists: StoredList[];
  scene: SceneRow | null;
  lastSceneNumber: number;
  chaos: engine.ChaosFactor;
  events: PendingEvent[];
  /** Reglas avanzadas de la aventura (marcadores…); se guardan si cambian (`patch.advanced`). */
  advanced: AdventureAdvanced;
  patch: {
    chaosFactor?: number;
    lastFocusChoiceWindow?: number | null;
    advanced?: AdventureAdvanced;
  };
}

export interface DiceSource {
  rng: engine.Rng;
  source: 'server' | 'manual';
  /** Con dados físicos, falla si sobraron tiradas: el jugador esperaba otra cosa. */
  finish(): void;
}

export function diceFor(deps: PlayDeps, manualRolls: readonly number[] | undefined): DiceSource {
  if (!manualRolls || manualRolls.length === 0) {
    return { rng: deps.rng(), source: 'server', finish: () => undefined };
  }
  const scripted = engine.scriptedRng(manualRolls, deps.rng());
  return {
    rng: scripted,
    source: 'manual',
    finish() {
      const left = scripted.remaining();
      if (left > 0) {
        throw new AppError('INVALID_ROLL', `Sobran ${left} tirada(s) de dados físicos.`, 422, {
          unused: left,
        });
      }
    },
  };
}

export function push(
  ctx: PlayContext,
  kind: OracleEventKind,
  input: unknown,
  outcome: engine.Outcome<unknown>,
  options: { source?: 'server' | 'manual'; tables?: readonly string[]; retconOf?: string } = {},
): string {
  const id = randomUUID();
  ctx.events.push({
    id,
    kind,
    sceneId: ctx.scene?.id ?? null,
    input,
    value: outcome.value,
    rolls: outcome.rolls,
    trace: outcome.trace,
    rollSource: options.source ?? 'server',
    contentVersions: ctx.deps.catalog.versionsFor(options.tables ?? []),
    ...(options.retconOf !== undefined && { retconOf: options.retconOf }),
  });
  return id;
}

/**
 * Ejecuta una jugada en una transacción con la aventura bloqueada. Exportada para los módulos de
 * sistemas de juego (modules/tor), que añaden sus propios eventos `systemRoll`.
 */
export async function play(
  deps: PlayDeps,
  actor: Actor,
  adventureId: string,
  run: (ctx: PlayContext) => Promise<void> | void,
  options: { allowCompleted?: boolean } = {},
): Promise<PlayResult> {
  const result = await deps.db.transaction(async (tx) => {
    const loaded = await adventureFor(tx, actor, adventureId, { lock: true, roles: PLAY_ROLES });
    if (loaded.adventure.status === 'completed' && options.allowCompleted !== true) {
      throw conflict('La aventura está terminada; reábrela para seguir jugando.');
    }
    const chaos = loaded.adventure.chaosFactor;
    engine.assertChaosFactor(chaos);
    const storedLists = await loadLists(tx, adventureId);
    const ctx: PlayContext = {
      tx,
      deps,
      actor,
      loaded,
      lists: listsInUse(storedLists, loaded.adventure.advanced),
      dirtyLists: new Set(),
      storedLists,
      scene: await currentScene(tx, adventureId),
      lastSceneNumber: await lastSceneNumber(tx, adventureId),
      chaos,
      events: [],
      advanced: loaded.adventure.advanced,
      patch: {},
    };
    const before = await takeCheckpoint(tx, loaded, storedLists);
    await run(ctx);

    const active = listsInUse(ctx.storedLists, ctx.advanced);
    for (const kind of ctx.dirtyLists) await saveList(tx, active[kind].id, ctx.lists[kind]);
    const { adventure } = loaded;
    const { head, rows } = await appendEvents(
      tx,
      deps.signer,
      actor,
      { adventureId, nextSeq: adventure.nextSeq, headHash: adventure.headHash },
      ctx.events,
      deps.now,
    );
    await saveHead(tx, head, adventure.version, ctx.patch);
    if (changesState(ctx)) {
      const range = { seq: adventure.nextSeq, endSeq: head.nextSeq };
      await saveCheckpoint(tx, adventureId, range, before);
    }
    const events = await eventDtos(tx, rows);
    const state = await adventureState(tx, await adventureFor(tx, actor, adventureId));
    return { events, state };
  });
  deps.onPlayed?.(actor, result);
  return result;
}

/** ¿Hace falta un punto de retorno para deshacer esta jugada? (D24) */
const changesState = (ctx: PlayContext): boolean =>
  ctx.dirtyLists.size > 0 ||
  Object.keys(ctx.patch).length > 0 ||
  ctx.events.some((e) => e.kind !== 'retcon' && !isRetconnable(e));

// ── Piezas comunes ─────────────────────────────────────────────────────────

export function meaningTable(ctx: PlayContext, tableId: string): engine.MeaningTable {
  const table = ctx.deps.catalog.get(tableId);
  if (!table) throw notFound(`La tabla de significado "${tableId}"`);
  return table;
}

export function requireScene(ctx: PlayContext): SceneRow {
  if (!ctx.scene) throw conflict('No hay ninguna escena abierta.');
  return ctx.scene;
}

export function fateInput(ctx: PlayContext, odds: engine.Odds): engine.FateQuestionInput {
  return {
    odds,
    chaosFactor: ctx.chaos,
    method: ctx.loaded.settings.fateMethod,
    chaosFlavor: ctx.loaded.settings.chaosFlavor,
  };
}

/** Las listas de un tipo con sus cambios de esta jugada: la que está en uso y las demás. */
export function currentLists(ctx: PlayContext, kind: engine.ListKind): StoredList[] {
  const active = listsInUse(ctx.storedLists, ctx.advanced)[kind].id;
  return ctx.storedLists
    .filter((l) => l.kind === kind)
    .map((l) => (l.id === active ? { ...l, slots: ctx.lists[kind].slots } : l));
}

/** Guarda una lista que puede no ser la que está en uso. */
export async function replaceList(ctx: PlayContext, listId: string, list: engine.AdventureList) {
  if (listsInUse(ctx.storedLists, ctx.advanced)[list.kind].id === listId) {
    ctx.lists[list.kind] = { kind: list.kind, slots: list.slots };
    ctx.dirtyLists.add(list.kind);
    return;
  }
  ctx.storedLists = ctx.storedLists.map((l) => (l.id === listId ? { ...l, slots: list.slots } : l));
  await saveList(ctx.tx, listId, list);
}

async function elementOf(
  ctx: PlayContext,
  elementId: string,
  kind?: (typeof ELEMENT_KIND_BY_LIST)[engine.ListKind],
) {
  const [row] = await ctx.tx
    .select()
    .from(elements)
    .where(and(eq(elements.id, elementId), eq(elements.campaignId, ctx.loaded.campaign.id)))
    .limit(1);
  if (!row || (kind !== undefined && row.kind !== kind)) throw notFound('El elemento');
  return row;
}

interface RandomEventOptions {
  cause: z.infer<typeof RandomEventCause>;
  causeEventId: string | null;
  context: string | null;
  /** Foco elegido por el jugador: lo limita la política de la campaña. */
  focus?: engine.EventFocus | undefined;
  /** Foco que impone una regla (Punto crítico, Conclusión): no cuenta como elección. */
  forcedFocus?: engine.EventFocus | undefined;
  meaningTableId?: string | undefined;
  dice?: DiceSource;
  manualRolls?: number[] | undefined;
}

/** Evento Aleatorio completo: foco, elemento de lista y significado (docs/02 §2.4). */
export function randomEvent(ctx: PlayContext, options: RandomEventOptions): string {
  const settings = ctx.loaded.settings;
  const tableId = options.meaningTableId ?? ctx.deps.catalog.defaults(ctx.actor.locale).actions;
  const table = meaningTable(ctx, tableId);
  if (options.focus !== undefined) {
    const sceneNumber = ctx.scene?.number ?? ctx.lastSceneNumber + 1;
    const allowed = engine.canChooseFocus(
      settings.eventFocusPolicy,
      sceneNumber,
      ctx.patch.lastFocusChoiceWindow ?? ctx.loaded.adventure.lastFocusChoiceWindow,
    );
    if (!allowed) {
      throw ruleViolation('Las reglas de esta campaña no permiten elegir el foco ahora.', {
        policy: settings.eventFocusPolicy,
      });
    }
    ctx.patch.lastFocusChoiceWindow = engine.focusChoiceWindow(sceneNumber);
  }
  const dice = options.dice ?? diceFor(ctx.deps, undefined);
  const outcome = engine.generateRandomEvent(dice.rng, {
    focusTable: settings.preparedAdventure.enabled ? 'preparedAdventure' : 'standard',
    chosenFocus: options.focus ?? options.forcedFocus,
    lists: ctx.lists,
    onEmptyListLine: settings.onEmptyListLine,
    meaningTable: table,
    plotArmorThreadIds: protectedThreadIds(ctx),
  });
  dice.finish();
  return push(
    ctx,
    'randomEvent',
    {
      context: options.context,
      focus: options.focus ?? options.forcedFocus ?? null,
      meaningTableId: tableId,
      cause: options.cause,
      causeEventId: options.causeEventId,
      ...(options.manualRolls && { manualRolls: options.manualRolls }),
    },
    outcome,
    { source: dice.source, tables: [tableId] },
  );
}

/** Aplica una operación de lista; si la lista está llena, la limpia primero (p. 113). */
async function applyListUpdate(
  ctx: PlayContext,
  update: Body<typeof ListUpdateBody>,
): Promise<{ changes: z.input<typeof ListChange>[]; trace: engine.TraceStep[] }> {
  const kind = ELEMENT_KIND_BY_LIST[update.list];
  const trace: engine.TraceStep[] = [];
  const changes: z.input<typeof ListChange>[] = [];
  const active = listsInUse(ctx.storedLists, ctx.advanced)[update.list];
  const named = active.label === null ? {} : { listLabel: active.label };
  let list = ctx.lists[update.list];

  if (update.op === 'remove') {
    const element = await elementOf(ctx, update.elementId, kind);
    if (update.list === 'threads' && protectedThreadIds(ctx).includes(element.id)) {
      throw ruleViolation(
        `«${element.name}» tiene un marcador de progreso abierto: no se cierra hasta su Conclusión (p. 138). Si lo abandonas, quita antes el marcador.`,
      );
    }
    const removed = engine.removeElement(list, update.elementId);
    trace.push(...removed.trace);
    list = removed.value.list;
    let entries = removed.value.removedEntries;
    if (update.everywhere) {
      for (const other of currentLists(ctx, update.list)) {
        if (other.id === active.id || engine.entryCount(other, element.id) === 0) continue;
        const outcome = engine.removeElement(other, element.id);
        trace.push(...outcome.trace);
        entries += outcome.value.removedEntries;
        await replaceList(ctx, other.id, outcome.value.list);
      }
    }
    changes.push({
      op: 'remove',
      list: update.list,
      elementId: update.elementId,
      applied: entries > 0,
      reason: null,
      line: null,
      ...(!update.everywhere && named),
    });
  } else {
    let elementId: string;
    if (update.op === 'create') {
      const [row] = await ctx.tx
        .insert(elements)
        .values({
          campaignId: ctx.loaded.campaign.id,
          kind,
          name: update.name,
          notes: update.notes ?? '',
        })
        .returning({ id: elements.id });
      if (!row) throw new Error('No se pudo crear el elemento.');
      elementId = row.id;
    } else {
      elementId = (await elementOf(ctx, update.elementId, kind)).id;
    }
    let added = engine.addEntry(list, elementId);
    if (added.value.reason === 'full') {
      trace.push(...added.trace);
      const cleaned = engine.cleanupList(list);
      trace.push(...cleaned.trace);
      list = cleaned.value.list;
      changes.push({
        op: 'cleanup',
        list: update.list,
        elementId: null,
        applied: true,
        reason: null,
        line: null,
        ...named,
      });
      added = engine.addEntry(list, elementId);
    }
    trace.push(...added.trace);
    list = added.value.list;
    changes.push({
      op: update.op,
      list: update.list,
      elementId,
      applied: added.value.added,
      reason:
        added.value.reason === 'maxEntries'
          ? 'maxEntries'
          : added.value.reason === 'full'
            ? 'listFull'
            : null,
      line: added.value.line,
      ...named,
    });
  }
  ctx.lists[update.list] = list;
  ctx.dirtyLists.add(update.list);
  return { changes, trace };
}

// ── Jugadas ────────────────────────────────────────────────────────────────

export function askFateQuestion(
  deps: PlayDeps,
  actor: Actor,
  adventureId: string,
  body: Body<typeof AskFateQuestionBody>,
) {
  return play(deps, actor, adventureId, (ctx) => {
    const dice = diceFor(deps, body.manualRolls);
    const outcome = engine.askFateQuestion(dice.rng, {
      ...fateInput(ctx, body.odds),
      method: body.method ?? ctx.loaded.settings.fateMethod,
      asRpgRule: body.asRpgRule,
      degreesOfSuccess: body.degreesOfSuccess,
    });
    dice.finish();
    const id = push(ctx, 'fateQuestion', body, outcome, { source: dice.source });
    const { triggered, suppressed } = outcome.value.randomEvent;
    // El evento lo genera el servidor aunque la pregunta se tirara con dados físicos.
    if (triggered && !suppressed) {
      randomEvent(ctx, { cause: 'fateQuestion', causeEventId: id, context: body.question });
    }
  });
}

export function generateRandomEvent(
  deps: PlayDeps,
  actor: Actor,
  adventureId: string,
  body: Body<typeof GenerateRandomEventBody>,
) {
  return play(deps, actor, adventureId, (ctx) => {
    randomEvent(ctx, {
      cause: 'manual',
      causeEventId: null,
      context: body.context ?? null,
      focus: body.focus,
      meaningTableId: body.meaningTableId,
      dice: diceFor(deps, body.manualRolls),
      manualRolls: body.manualRolls,
    });
  });
}

export function rollMeaning(
  deps: PlayDeps,
  actor: Actor,
  adventureId: string,
  body: Body<typeof RollMeaningBody>,
) {
  return play(deps, actor, adventureId, (ctx) => {
    const table = meaningTable(ctx, body.tableId);
    const dice = diceFor(deps, body.manualRolls);
    const outcome = engine.rollMeaning(dice.rng, table);
    dice.finish();
    push(ctx, 'meaning', body, outcome, { source: dice.source, tables: [table.id] });
  });
}

async function openScene(
  ctx: PlayContext,
  values: Pick<typeof scenes.$inferInsert, 'type' | 'expectedText' | 'testRoll'>,
): Promise<SceneRow> {
  const [scene] = await ctx.tx
    .insert(scenes)
    .values({
      adventureId: ctx.loaded.adventure.id,
      number: ctx.lastSceneNumber + 1,
      chaosBefore: ctx.chaos,
      startedAt: ctx.deps.now(),
      ...values,
    })
    .returning();
  if (!scene) throw new Error('No se pudo abrir la escena.');
  ctx.scene = scene;
  ctx.lastSceneNumber = scene.number;
  resetDiscoveries(ctx);
  return scene;
}

/** Primera escena (docs/02 §2.7, docs/03 §3.3 paso 5): no se prueba contra el caos. */
export function startFirstScene(
  deps: PlayDeps,
  actor: Actor,
  adventureId: string,
  body: Body<typeof StartFirstSceneBody>,
) {
  return play(deps, actor, adventureId, async (ctx) => {
    if (ctx.lastSceneNumber > 0) throw conflict('La aventura ya tiene una primera escena.');
    const scene = await openScene(ctx, {
      type: 'first',
      expectedText: body.idea ?? null,
      testRoll: null,
    });
    const firstId = push(ctx, 'firstScene', body, {
      value: { sceneId: scene.id, sceneNumber: scene.number },
      rolls: [],
      trace: [],
    });
    const defaults = deps.catalog.defaults(actor.locale);
    const dice = diceFor(deps, body.manualRolls);

    if (body.strategy === 'randomEvent') {
      randomEvent(ctx, {
        cause: 'firstScene',
        causeEventId: firstId,
        context: body.idea ?? null,
        dice,
        manualRolls: body.manualRolls,
      });
    } else if (body.strategy === 'meaning') {
      const tableIds = body.meaningTableIds ?? [defaults.actions, defaults.descriptions];
      for (const tableId of tableIds) {
        const outcome = engine.rollMeaning(dice.rng, meaningTable(ctx, tableId));
        push(ctx, 'meaning', { tableId }, outcome, { source: dice.source, tables: [tableId] });
      }
      dice.finish();
    } else if (body.strategy === 'fourW') {
      const ids = defaults.fourW;
      const outcome = engine.rollFourW(dice.rng, {
        who: meaningTable(ctx, ids.who),
        what: meaningTable(ctx, ids.what),
        where: meaningTable(ctx, ids.where),
        why: meaningTable(ctx, ids.why),
      });
      dice.finish();
      push(ctx, 'fourW', { tables: ids }, outcome, {
        source: dice.source,
        tables: Object.values(ids),
      });
    } else {
      dice.finish();
    }
    await occurPending(ctx, firstId);
    occurKeyedScenes(ctx);
  });
}

/** Siguiente escena: se prueba la Escena Esperada contra el caos (docs/02 §2.7). */
export function startScene(
  deps: PlayDeps,
  actor: Actor,
  adventureId: string,
  body: Body<typeof TestExpectedSceneBody>,
) {
  return play(deps, actor, adventureId, async (ctx) => {
    if (ctx.lastSceneNumber === 0) throw conflict('Empieza por la primera escena.');
    if (ctx.scene) throw conflict('Cierra la escena actual antes de empezar otra.');
    // Se eligen antes de probar la escena: una interrupción ya sale de estas listas (p. 169).
    const switched = body.useLists ? useLists(ctx, body.useLists) : [];
    const concluding = pendingConclusion(ctx);
    if (concluding) {
      // Conclusión aplazada: la escena empieza tal como se espera, sin probarla (p. 139).
      diceFor(deps, body.manualRolls).finish();
      const scene = await openScene(ctx, {
        type: 'expected',
        expectedText: body.expectedScene,
        testRoll: null,
      });
      const testId = push(ctx, 'sceneTest', body, {
        value: {
          roll: null,
          type: 'expected',
          startsWithRandomEvent: false,
          conclusionTrackId: concluding.id,
          sceneId: scene.id,
          sceneNumber: scene.number,
        },
        rolls: [],
        trace: [
          {
            rule: 'TRACK.CONCLUSION',
            params: { points: concluding.points, length: concluding.length },
          },
        ],
      });
      pushListsInUse(ctx, switched);
      await occurPending(ctx, testId);
      occurKeyedScenes(ctx);
      return;
    }
    const prepared = ctx.loaded.settings.preparedAdventure.enabled;
    const dice = diceFor(deps, body.manualRolls);
    const outcome = engine.testExpectedScene(dice.rng, {
      chaosFactor: ctx.chaos,
      preparedAdventure: prepared,
    });
    dice.finish();
    const scene = await openScene(ctx, {
      type: outcome.value.type,
      expectedText: body.expectedScene,
      testRoll: outcome.value.roll,
    });
    const testId = push(
      ctx,
      'sceneTest',
      body,
      { ...outcome, value: { ...outcome.value, sceneId: scene.id, sceneNumber: scene.number } },
      { source: dice.source },
    );
    pushListsInUse(ctx, switched);
    if (outcome.value.startsWithRandomEvent) {
      randomEvent(ctx, {
        cause: prepared ? 'preparedScene' : 'sceneInterrupt',
        causeEventId: testId,
        context: body.expectedScene,
      });
    }
    await occurPending(ctx, testId);
    occurKeyedScenes(ctx);
  });
}

export function rollSceneAdjustment(
  deps: PlayDeps,
  actor: Actor,
  adventureId: string,
  body: Body<typeof SceneAdjustmentBody>,
) {
  return play(deps, actor, adventureId, (ctx) => {
    requireScene(ctx);
    const dice = diceFor(deps, body.manualRolls);
    const outcome = engine.rollSceneAdjustment(dice.rng);
    dice.finish();
    push(ctx, 'sceneAdjustment', body, outcome, { source: dice.source });
  });
}

/** Cierre de escena (docs/02 §2.7, docs/03 §3.6): listas, caos y resumen al diario. */
export function endScene(
  deps: PlayDeps,
  actor: Actor,
  adventureId: string,
  body: Body<typeof EndSceneBody>,
) {
  return play(deps, actor, adventureId, async (ctx) => {
    const scene = requireScene(ctx);
    const mode = ctx.loaded.settings.chaosAdjustment;
    if (mode !== 'random' && body.pcInControl === undefined) {
      throw ruleViolation('Indica si tu PJ tuvo el control de la escena.');
    }
    // El progreso anotado al cerrar dispara sus Puntos críticos en la escena siguiente (p. 135).
    // Lo que sobra cuando el marcador se llena en este mismo cierre no cuenta.
    const filled = new Set<string>();
    for (const change of body.trackProgress) {
      if (filled.has(change.trackId)) continue;
      const { concluded } = await recordProgress(ctx, change.trackId, change, { atSceneEnd: true });
      if (concluded) filled.add(change.trackId);
    }
    const trace: engine.TraceStep[] = [];
    const listChanges: z.input<typeof ListChange>[] = [];
    for (const update of body.listUpdates) {
      const applied = await applyListUpdate(ctx, update);
      trace.push(...applied.trace);
      listChanges.push(...applied.changes);
    }
    const dice = diceFor(deps, body.manualRolls);
    const chaos = engine.adjustChaosFactor(dice.rng, {
      chaosFactor: ctx.chaos,
      mode,
      pcInControl: body.pcInControl,
    });
    dice.finish();
    trace.push(...chaos.trace);

    const endedAt = deps.now();
    await ctx.tx
      .update(scenes)
      .set({
        summary: body.summary === '' ? null : body.summary,
        pcInControl: body.pcInControl ?? null,
        chaosAfter: chaos.value.after,
        endedAt,
      })
      .where(eq(scenes.id, scene.id));
    if (body.summary !== '') {
      await ctx.tx.insert(journalEntries).values({
        adventureId,
        sceneId: scene.id,
        authorId: actor.userId,
        body: body.summary,
        createdAt: endedAt,
        updatedAt: endedAt,
      });
    }
    ctx.chaos = chaos.value.after;
    ctx.patch.chaosFactor = chaos.value.after;
    push(
      ctx,
      'sceneEnd',
      body,
      {
        value: { sceneId: scene.id, sceneNumber: scene.number, chaos: chaos.value, listChanges },
        rolls: chaos.rolls,
        trace,
      },
      { source: dice.source },
    );
    // Contadores y condiciones de las escenas programadas (p. 150).
    checkKeyedScenes(ctx, body.keyedCounters);
    // El evento pertenece a la escena que se cierra, pero ya no hay escena abierta.
    ctx.scene = null;
  });
}

export function rollOnList(
  deps: PlayDeps,
  actor: Actor,
  adventureId: string,
  body: Body<typeof ListRollBody>,
) {
  return play(deps, actor, adventureId, (ctx) => {
    const dice = diceFor(deps, body.manualRolls);
    const outcome = engine.rollOnList(
      dice.rng,
      ctx.lists[body.list],
      ctx.loaded.settings.onEmptyListLine,
    );
    dice.finish();
    push(ctx, 'listRoll', body, outcome, { source: dice.source });
  });
}

export function updateList(
  deps: PlayDeps,
  actor: Actor,
  adventureId: string,
  body: Body<typeof ListUpdateBody>,
) {
  return play(deps, actor, adventureId, async (ctx) => {
    const { changes, trace } = await applyListUpdate(ctx, body);
    const main = changes.at(-1);
    if (!main) throw new Error('Operación de lista sin cambios.');
    push(ctx, 'listUpdate', body, { value: main, rolls: [], trace });
  });
}

export function npcBehavior(
  deps: PlayDeps,
  actor: Actor,
  adventureId: string,
  body: Body<typeof NpcBehaviorBody>,
) {
  return play(deps, actor, adventureId, async (ctx) => {
    if (body.npcElementId) await elementOf(ctx, body.npcElementId);
    const dice = diceFor(deps, body.manualRolls);
    const outcome = engine.npcBehavior(dice.rng, fateInput(ctx, body.odds));
    dice.finish();
    push(ctx, 'npcBehavior', body, outcome, { source: dice.source });
  });
}

export function npcStatistic(
  deps: PlayDeps,
  actor: Actor,
  adventureId: string,
  body: Body<typeof NpcStatisticBody>,
) {
  return play(deps, actor, adventureId, async (ctx) => {
    if (body.npcElementId) await elementOf(ctx, body.npcElementId);
    const dice = diceFor(deps, body.manualRolls);
    const outcome = engine.npcStatistic(dice.rng, {
      ...fateInput(ctx, body.odds),
      expectedValue: body.expectedValue,
    });
    dice.finish();
    push(ctx, 'npcStatistic', body, outcome, { source: dice.source });
  });
}

export function rollDice(
  deps: PlayDeps,
  actor: Actor,
  adventureId: string,
  body: Body<typeof RollDiceBody>,
) {
  return play(deps, actor, adventureId, (ctx) => {
    push(ctx, 'dice', body, engine.rollDiceExpression(deps.rng(), body.expression));
  });
}

/** Cambio manual del caos ("caos +1" en la paleta); queda en el registro con su motivo. */
export function overrideChaos(
  deps: PlayDeps,
  actor: Actor,
  adventureId: string,
  body: Body<typeof ChaosOverrideBody>,
) {
  return play(deps, actor, adventureId, (ctx) => {
    const before = ctx.chaos;
    ctx.chaos = body.chaosFactor;
    ctx.patch.chaosFactor = body.chaosFactor;
    push(ctx, 'chaosOverride', body, {
      value: { before, after: body.chaosFactor },
      rolls: [],
      trace: [],
    });
  });
}

/** Da por atendidas las correcciones al GM que cumplen la condición (D24). */
export function dropCorrections(ctx: PlayContext, done: (c: StoredCorrection) => boolean): void {
  const pending = ctx.advanced.corrections ?? [];
  const left = pending.filter((c) => !done(c));
  if (left.length === pending.length) return;
  ctx.advanced = { ...ctx.advanced, corrections: left };
  ctx.patch.advanced = ctx.advanced;
}

/** Retcon: no borra; añade un evento que anula al anterior (docs/01 §1.7). */
export async function retcon(
  deps: PlayDeps,
  actor: Actor,
  eventId: string,
  body: Body<typeof RetconBody>,
) {
  const target = await eventRow(deps.db, eventId);
  if (!target) throw notFound('El evento');
  return play(deps, actor, target.adventureId, async (ctx) => {
    if (!isRetconnable(target)) {
      throw conflict(
        'Esta jugada cambió la partida y no se puede anular suelta: vuelve a un punto anterior.',
        { kind: target.kind },
      );
    }
    const [existing] = await eventDtos(ctx.tx, [target]);
    if (existing?.retconnedBy) throw conflict('Ese evento ya está anulado.');
    dropCorrections(ctx, (c) => c.targetEventId === target.id);
    push(
      ctx,
      'retcon',
      { ...body, targetEventId: target.id },
      { value: { targetEventId: target.id }, rolls: [], trace: [] },
      { retconOf: target.id },
    );
  });
}
