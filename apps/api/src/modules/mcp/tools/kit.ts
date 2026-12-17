/**
 * Utilidades compartidas por los módulos de tools MCP: contexto, formato de resultados, errores y
 * explicaciones de eventos. El texto que lee el modelo va en inglés (lo entiende mejor y lo traduce
 * al narrar); las explicaciones de cada evento van en el idioma del usuario.
 */
import { explainEvent } from '@gme/content';
import { type AdventureState, type OracleEvent, PlayResponse } from '@gme/contracts';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import { toErrorBody } from '../../../http/errors.ts';
import type { Actor } from '../../identity/actor.ts';
import type { McpPrincipal } from '../oauth.ts';
import type { McpDeps } from '../routes.ts';

export interface McpToolContext {
  deps: McpDeps;
  principal: McpPrincipal;
  /** Actor de los casos de uso (`actorType: 'mcpClient'` en el registro). */
  actor: Actor;
  locale: 'es' | 'en';
}

export type McpToolModule = (server: McpServer, ctx: McpToolContext) => void;

export type State = z.output<typeof AdventureState>;

/** Resultado de una tool: una frase para el modelo y los datos en JSON compacto. */
export function ok(summary: string, data: unknown): CallToolResult {
  return {
    content: [{ type: 'text', text: `${summary}\n\n${JSON.stringify(data)}` }],
  };
}

/** Ejecuta una tool y convierte los errores de dominio en un resultado `isError` legible. */
export async function run(fn: () => Promise<CallToolResult>): Promise<CallToolResult> {
  try {
    return await fn();
  } catch (error) {
    const failed = (text: string): CallToolResult => ({
      isError: true,
      content: [{ type: 'text', text }],
    });
    // Parámetros que solo se pueden comprobar juntos: cuál falta o sobra, en una línea.
    if (error instanceof z.ZodError) {
      return failed(
        `Invalid arguments: ${error.issues.map((i) => `${i.path.join('.') || 'input'}: ${i.message}`).join('; ')}`,
      );
    }
    const { status, body } = toErrorBody(error);
    if (status >= 500) throw error;
    const details = Object.keys(body.error.details ?? {}).length > 0 ? body.error.details : null;
    return failed(
      `${body.error.code}: ${body.error.message}${details ? ` ${JSON.stringify(details)}` : ''}`,
    );
  }
}

export const READ_ONLY = { readOnlyHint: true, openWorldHint: false } as const;
export const PLAY = {
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: false,
  openWorldHint: false,
} as const;

// ── Explicaciones ──────────────────────────────────────────────────────────

export function elementNames(state: Pick<State, 'elements'>): Map<string, string> {
  return new Map(state.elements.map((e) => [e.id, e.name]));
}

const FOCUS_HINTS: Readonly<Record<string, string>> = {
  remoteEvent: 'Something happens away from the PCs; they hear of it or it will reach them later.',
  ambiguousEvent: 'Something odd or unclear happens; its meaning is not obvious yet.',
  newNpc:
    'A new character enters the story. Use the meaning words to shape who they are or what they want.',
  npcAction: 'An existing NPC (the picked Characters-list entry) acts on their own initiative.',
  npcNegative: 'Something bad happens to an NPC (the picked Characters-list entry).',
  npcPositive: 'Something good happens to an NPC (the picked Characters-list entry).',
  moveTowardThread: 'A development brings the picked thread closer to resolution.',
  moveAwayFromThread: 'A setback pushes the picked thread further from resolution.',
  closeThread: 'The picked thread resolves or becomes moot — not necessarily in the PCs’ favour.',
  pcNegative: 'Something bad happens to a player character.',
  pcPositive: 'Something good happens to a player character.',
  currentContext: 'The current situation itself shifts; no specific person or thread is targeted.',
  adventureFeature:
    'A feature of the prepared adventure (Features list) comes into play. If it already says what happens, the meaning words are optional: use them only to see how it shows up.',
};

const ANSWER_HINTS: Readonly<Record<string, string>> = {
  exceptionalYes: 'Exceptional Yes: it happens in the strongest way, or with an extra benefit.',
  yes: 'Yes: it happens as asked.',
  no: 'No: it does not; assume the most expected alternative instead.',
  exceptionalNo: 'Exceptional No: the opposite happens, or something worse than a plain No.',
};

const SCENE_HINTS: Readonly<Record<string, string>> = {
  expected: 'Expected: play the scene the players proposed.',
  altered:
    'Altered: play a modified version — the next most likely variant, or call mythic_scene_adjustment for a concrete change.',
  interrupt:
    'Interrupt: the proposed scene does not happen; a different scene starts with the random event included in the result.',
};

const NPC_HINTS: Readonly<Record<string, string>> = {
  expectedAction: 'The NPC does what was expected.',
  expectedActionIntensified: 'The NPC does what was expected, more intensely.',
  nextMostExpected: 'The NPC does the next most expected thing instead.',
  oppositeOrNextIntensified:
    'The NPC does the opposite, or the next most expected thing with more intensity.',
};

const DISCOVERY_HINTS: Readonly<Record<string, string>> = {
  progress: 'a real step toward the thread',
  flashpoint: 'a Flashpoint: make the find dramatic and important',
  track: 'a small lead that moves the track',
  strengthenProgress: 'a find that strengthens what the PCs already know',
};

const KEYED_UPDATE_HINTS: Readonly<
  Record<'trigger' | 'done' | 'remove', (event: string) => string>
> = {
  trigger: (e) => `Keyed Scene triggered by hand: "${e}" happens at the start of the next scene.`,
  done: (e) => `Keyed Scene retired: "${e}" already happened on its own.`,
  remove: (e) => `Keyed Scene removed: "${e}" will not happen.`,
};

type KeyedCreateInput = Extract<
  Extract<OracleEvent, { kind: 'keyedUpdate' }>['input'],
  { op: 'create' }
>;

/** Qué hacer con una escena programada recién creada, según cómo se comprueba. */
function keyedCreateHint(input: KeyedCreateInput) {
  const check =
    input.threshold !== undefined
      ? input.everyScene
        ? 'Its counter adds 1 by itself at every scene close: do not raise it in mythic_end_scene.'
        : 'Raise its counter in mythic_end_scene (keyedCounters) when its condition happens in a scene; counters are checked at every scene close.'
      : input.diceCheck
        ? 'Its die is rolled at every scene close.'
        : 'When its condition is met, trigger it with mythic_keyed_scene (op "trigger").';
  return `Keyed Scene armed: "${input.event}". ${check}`;
}

const thread = (names: Map<string, string>, id: string) => `"${names.get(id) ?? 'the thread'}"`;

/** Pistas en inglés para que el modelo interprete cada evento. */
export function interpretationHint(event: OracleEvent, names: Map<string, string>): string | null {
  switch (event.kind) {
    case 'fateQuestion':
      return [
        ANSWER_HINTS[event.value.answer],
        event.value.randomEvent.triggered && !event.value.randomEvent.suppressed
          ? 'A random event was also triggered (see the next event): weave it into the answer.'
          : null,
      ]
        .filter(Boolean)
        .join(' ');
    case 'randomEvent': {
      const pick =
        event.value.listPick?.kind === 'element'
          ? `Picked: "${names.get(event.value.listPick.elementId) ?? 'a list item'}".`
          : event.value.listPick?.kind === 'choose'
            ? 'The list line said "choose": pick the most interesting item yourself.'
            : null;
      const words = event.value.meaning
        ? `Inspiration words: "${event.value.meaning.words.join(' / ')}" — read them as a clue, not literally.`
        : null;
      const cause =
        event.input.cause === 'flashpoint'
          ? `Flashpoint of the progress track for "${event.input.context ?? 'the thread'}": a dramatic, important event tied to that thread that does NOT resolve it yet.`
          : event.input.cause === 'conclusion'
            ? `Conclusion of the progress track for "${event.input.context ?? 'the thread'}": this event is the thread's chance to be resolved (well or badly); after it the thread can be closed.`
            : event.input.cause === 'keyedScene'
              ? `Keyed Scene "${event.input.context ?? 'the keyed event'}": that event happens now; use this random event to shape how it shows up.`
              : null;
      return [cause, FOCUS_HINTS[event.value.focus], pick, words]
        .filter(Boolean)
        .join(' ')
        .concat(
          ' Combine focus, picked item, words and the current context into ONE concrete development.',
        );
    }
    case 'meaning':
      return `Inspiration words: "${event.value.words.join(' / ')}". Interpret them in the current context; the first suggests an action or quality, the second a subject.`;
    case 'fourW':
      return 'Who/What/Where/Why seed for the opening scene: combine the four answers into one situation.';
    case 'sceneTest':
      return event.value.roll === null
        ? 'Not tested: a progress track reached its Conclusion at the end of the last scene, so the expected scene happens and the Conclusion random event follows. Build the scene around resolving that thread.'
        : event.value.type === 'expected' && event.value.startsWithRandomEvent
          ? 'Prepared adventure: the expected scene from the book happens, and the random event that follows is added to it as an extra, at its start or a little later.'
          : (SCENE_HINTS[event.value.type] ?? null);
    case 'trackUpdate':
      return event.value.op === 'create'
        ? `Progress track opened for ${thread(names, event.value.threadId)} (${String(event.value.length)} points). Record meaningful steps with mythic_track_progress; when the players are stuck on it, use mythic_discovery_check. The thread cannot be crossed out before its Conclusion.`
        : `Progress track removed: ${thread(names, event.value.threadId)} is an ordinary thread again.`;
    case 'trackProgress': {
      const v = event.value;
      const later = event.input.atSceneEnd === true;
      return [
        `Track ${thread(names, v.threadId)}: ${String(v.before)} → ${String(v.after)} of ${String(v.length)}.`,
        v.triggeredFlashpointPhases.length > 0
          ? later
            ? 'A phase ended without a Flashpoint: the track causes one at the start of the next scene.'
            : 'A phase ended without a Flashpoint: the track causes one now (the next random event).'
          : null,
        v.concluded
          ? later
            ? 'The track is full: the next scene is not tested and opens with the Conclusion.'
            : 'The track is full: the Conclusion follows (a random event to resolve the thread).'
          : null,
      ]
        .filter(Boolean)
        .join(' ');
    }
    case 'discoveryCheck': {
      const v = event.value;
      if (v.discoveries.length === 0) {
        return v.fate.answer === 'exceptionalNo'
          ? 'Exceptional No: a dead end. No more discovery checks on this track this scene.'
          : 'Nothing useful is found. The PCs may try another approach.';
      }
      const finds = v.discoveries.map((d) => DISCOVERY_HINTS[d.kind] ?? d.kind).join('; and ');
      return `Something is discovered: ${finds}. Track ${String(v.before)} → ${String(v.track.points)} of ${String(v.track.length)}. Interpret the find with the meaning words that follow${v.discoveries.length > 1 ? ', combining both results' : ''}.`;
    }
    case 'keyedUpdate':
      if (event.input.op === 'create') return keyedCreateHint(event.input);
      return event.value.op === 'create'
        ? null
        : KEYED_UPDATE_HINTS[event.value.op](event.value.event);
    case 'keyedTrigger': {
      const v = event.value;
      if (v.phase === 'occurs') {
        return [
          `Keyed Scene: "${v.event}" happens in this scene. Put it on stage, whatever the scene type.`,
          v.randomEvent ? 'The random event that follows shapes it.' : null,
          v.repeatable ? 'It is repeatable: it is armed again with its counter at 0.' : null,
        ]
          .filter(Boolean)
          .join(' ');
      }
      const fired = v.checks.filter((c) => c.triggered).map((c) => `"${c.event}"`);
      return fired.length > 0
        ? `Triggered: ${fired.join(', ')}. It happens at the start of the next scene.`
        : 'No keyed scene triggered yet.';
    }
    case 'perilSpent':
      return `Peril Point spent (${String(event.value.remaining)} of ${String(event.value.quantity)} left): change what was about to happen into something less serious that does not end the adventure${event.input.note ? ` (${event.input.note})` : ''}. Narrate it as a dramatic stroke of luck, not a cheat.`;
    case 'playSession':
      return event.input.op === 'start'
        ? [
            `Session ${String(event.value.number)} begins.`,
            event.value.peril
              ? `Peril Points restored: ${String(event.value.peril.before)} → ${String(event.value.peril.after)}.`
              : null,
            'Recap where the story stands (the last scenes and open threads) before playing.',
          ]
            .filter(Boolean)
            .join(' ')
        : `Session ${String(event.value.number)} ends. Offer a short recap of what happened and where the story stands; next time, start with mythic_session (op "start").`;
    case 'listSet':
      return listSetHint(event);
    case 'sceneAdjustment':
      return `Apply these changes to the expected scene: ${event.value.adjustments.join(', ')}.`;
    case 'sceneEnd':
      return `Chaos Factor ${event.value.chaos.before} → ${event.value.chaos.after}. Higher chaos means more surprises and more "yes" answers.`;
    case 'listRoll':
      return event.value.kind === 'element'
        ? `Picked: "${names.get(event.value.elementId) ?? 'a list item'}".`
        : event.value.kind === 'choose'
          ? 'Choose the most interesting item yourself.'
          : 'The list is empty.';
    case 'npcBehavior':
      return NPC_HINTS[event.value.guidance] ?? null;
    case 'npcStatistic':
      return [
        `Suggested value: ${String(Math.round(event.value.suggestedValue * 100) / 100)} (expected × ${String(event.value.multiplier)}); round it the way that statistic is usually written.`,
        event.value.specialCondition
          ? 'A random event came with it: the NPC has a special condition tied to this statistic.'
          : null,
      ]
        .filter(Boolean)
        .join(' ');
    case 'chaosOverride':
      return `Chaos Factor set by hand: ${String(event.value.before)} → ${String(event.value.after)}.`;
    case 'retcon':
      return 'The targeted event no longer counts: narrate as if it never happened.';
    case 'backtrack': {
      const { undone, fromSeq, scene } = event.value;
      return `${String(undone)} event(s) undone, from #${String(fromSeq)} on: they never happened. The adventure is ${scene ? `at scene ${String(scene.number)} (${scene.open ? 'open' : 'closed'})` : 'not started'}.${event.input.reason ? ` The players said: "${event.input.reason}".` : ''}`;
    }
    case 'gmCorrection':
      return event.input.op === 'add'
        ? 'The table has the last word on the story: accept it without arguing and tell that part again.'
        : 'Settled.';
    case 'dice':
      return `Total: ${event.value.total}.`;
    default:
      return null;
  }
}

const LIST_SET_HINTS: Readonly<
  Record<Extract<OracleEvent, { kind: 'listSet' }>['value']['op'], string>
> = {
  create:
    'New empty lists. Move or copy the elements that belong there (op "move" or "copy"), then put them in use (op "use") when the story goes there.',
  use: 'From now on random events, list rolls and the end of the scene use these lists.',
  rename: 'Only the name changed.',
  remove: 'The list is gone; if it was in use, the main one is in use again.',
  move: 'The element is now only on the other list.',
  copy: 'The element is on both lists: each one counts on its own.',
};
const listSetHint = (event: Extract<OracleEvent, { kind: 'listSet' }>): string =>
  `${event.value.lists.map((l) => `${l.kind} list "${l.label ?? 'main'}"`).join(', ')}. ${LIST_SET_HINTS[event.value.op]}`;

/** Eventos de una jugada, explicados para el usuario y con pistas para el modelo. */
export function explainEvents(
  events: readonly OracleEvent[],
  state: Pick<State, 'elements'>,
  locale: 'es' | 'en',
) {
  const names = elementNames(state);
  return events.map((event) => ({
    id: event.id,
    seq: event.seq,
    kind: event.kind,
    ...(event.retconnedBy && { retconned: event.retconnedBy.reason }),
    explanation: explainEvent(event, locale, { elementName: (id) => names.get(id) }),
    interpretation: interpretationHint(event, names),
    value: event.value,
  }));
}

// ── Estado ─────────────────────────────────────────────────────────────────

function listLines(state: State, kind: 'threads' | 'characters' | 'features') {
  const byId = new Map(state.elements.map((e) => [e.id, e]));
  return state.lists[kind].slots
    .map((slot, index) => ({ slot, line: index + 1 }))
    .filter(({ slot }) => slot.elementId !== null)
    .map(({ slot, line }) => {
      const element = byId.get(slot.elementId ?? '');
      return {
        line,
        elementId: slot.elementId,
        name: element?.name ?? '?',
        ...(element?.notes && { notes: element.notes }),
        crossedOut: slot.crossedOut,
      };
    });
}

/** Con más de una lista de algún tipo: cuáles hay, cuál está en uso y qué tienen las demás. */
function namedLists(state: State) {
  const several = state.allLists.filter((l) => !l.main);
  if (several.length === 0) return null;
  const names = elementNames(state);
  return state.allLists
    .filter((l) => several.some((other) => other.kind === l.kind))
    .map((l) => ({
      listId: l.id,
      kind: l.kind,
      name: l.label ?? 'main',
      main: l.main,
      inUse: l.inUse,
      // Las que están en uso ya salen completas en threads, characters y features.
      ...(!l.inUse && {
        elements: [
          ...new Set(
            l.slots.flatMap((s) => (s.elementId !== null && !s.crossedOut ? [s.elementId] : [])),
          ),
        ].map((elementId) => ({ elementId, name: names.get(elementId) ?? '?' })),
      }),
    }));
}

function keyedScenes(state: State) {
  return state.keyedScenes.map((k) => ({
    keyedId: k.id,
    event: k.event,
    trigger: k.trigger,
    status: k.status,
    ...(k.counter && { counter: `${String(k.counter.value)}/${String(k.counter.threshold)}` }),
    ...(k.everyScene && { everyScene: true }),
    ...(k.diceCheck && {
      diceCheck: `1-${String(k.diceCheck.atMost)} on 1d${String(k.diceCheck.sides)}`,
    }),
    ...(k.repeatable && { repeatable: true }),
    ...(!k.randomEvent && { randomEvent: false }),
  }));
}

function progressTracks(state: State) {
  const names = elementNames(state);
  return state.tracks.map((t) => ({
    trackId: t.id,
    threadId: t.threadId,
    thread: names.get(t.threadId) ?? '?',
    points: t.points,
    length: t.length,
    status: t.status,
    /** ¿Hubo Punto crítico en cada fase (de 5 puntos) antes de la última? */
    flashpointInPhase: t.flashpointInPhase,
    ...(t.discoveryBlockedThisScene && { discoveryBlockedThisScene: true }),
    ...(t.pendingFlashpoints.length > 0 && { pendingFlashpoints: t.pendingFlashpoints.length }),
    ...(t.pendingConclusion && { pendingConclusion: true }),
  }));
}

const NEXT_STEP: Readonly<Record<State['phase'], string>> = {
  needsFirstScene:
    'No scene yet. Ask the players how the story should open, then call mythic_start_first_scene.',
  inScene:
    'A scene is open. Narrate, let the players act, and use mythic_ask_fate_question whenever the outcome is uncertain. When the scene reaches a natural end, call mythic_end_scene.',
  betweenScenes:
    'The last scene is closed. Ask the players what they expect next and call mythic_test_scene with that expectation.',
  completed:
    'This adventure is finished. Start the next one with start_adventure, or reopen this one with update_adventure (status "active").',
};

/**
 * Lo que la mesa corrigió y el GM aún no ha atendido (D24). Va en la respuesta de cada jugada: el
 * modelo no se entera de otra forma de lo que se escribe en la web.
 */
export function pendingCorrections(state: State) {
  if (state.corrections.length === 0) return {};
  return {
    corrections: state.corrections.map((c) => ({
      correctionId: c.id,
      kind: c.kind,
      text: c.text,
      ...(c.targetEventId && { eventId: c.targetEventId }),
      by: c.by,
    })),
    correctionsHint: state.corrections.some((c) => c.kind === 'backtrack')
      ? 'The players went back to an earlier point in the web app: what came after it no longer counts, whatever you remember. Call get_adventure_state, then narrate from there with gm_narrate.'
      : 'The players corrected you. Deal with this before anything else: tell that part again the way they want (gm_narrate with replaces = eventId if it is a narration), or go back with gm_backtrack if the story already built on it. If it does not change the narration, settle it with gm_correction (op "resolve").',
  };
}

/** Vista compacta del estado para el modelo. */
export function summarizeState(state: State) {
  const several = namedLists(state);
  return {
    adventure: {
      id: state.adventure.id,
      title: state.adventure.title,
      number: state.adventure.number,
      status: state.adventure.status,
      chaosFactor: state.adventure.chaosFactor,
      phase: state.phase,
    },
    campaign: {
      id: state.campaign.id,
      title: state.campaign.title,
      rpgSystem: state.campaign.rpgSystem,
      genres: state.campaign.genres,
      kind: state.campaign.kind,
    },
    currentScene: state.currentScene
      ? {
          number: state.currentScene.number,
          type: state.currentScene.type,
          expected: state.currentScene.expectedText,
        }
      : null,
    previousScenes: state.scenes
      .filter((s) => s.endedAt !== null)
      .slice(-5)
      .map((s) => ({ number: s.number, type: s.type, summary: s.summary })),
    threads: listLines(state, 'threads'),
    characters: listLines(state, 'characters'),
    features: listLines(state, 'features'),
    ...(several && { lists: several }),
    ...(state.ruleSettings.preparedAdventure.enabled && {
      preparedAdventure: { diminisher: state.ruleSettings.preparedAdventure.diminisher },
    }),
    ...(state.tracks.length > 0 && { progressTracks: progressTracks(state) }),
    ...(state.keyedScenes.length > 0 && { keyedScenes: keyedScenes(state) }),
    ...(state.perilPoints && { perilPoints: state.perilPoints }),
    session: {
      number: state.session.number,
      active: state.session.active,
      ...(state.session.startedAt && { startedAt: state.session.startedAt }),
    },
    playerCharacters: state.characters.map((c) => ({
      id: c.id,
      name: c.name,
      concept: c.concept,
      ...(c.notes && { notes: c.notes }),
    })),
    ...(state.book && {
      book: 'This adventure comes from the library: book_outline has the plan and book_scene the current scene. Follow the book, but the players’ rolls and decisions come first.',
    }),
    ...pendingCorrections(state),
    nextStep: NEXT_STEP[state.phase],
  };
}

/** Jugadas que solo consultan: no abren ni cierran escenas ni tocan las listas. */
const LOOKUPS: ReadonlySet<OracleEvent['kind']> = new Set([
  'fateQuestion',
  'randomEvent',
  'meaning',
  'sceneAdjustment',
  'listRoll',
  'npcBehavior',
  'npcStatistic',
  'dice',
  'narration',
] as const);

/**
 * El estado tras una jugada: sin lo que Claude ya sabe (la campaña, los personajes, las escenas
 * cerradas), y sin las listas si la jugada no las toca. Entero, con `get_adventure_state`.
 */
function stateNow(state: State, events: readonly OracleEvent[]) {
  const known = ['campaign', 'previousScenes', 'playerCharacters'];
  const lists = events.every((e) => LOOKUPS.has(e.kind))
    ? ['threads', 'characters', 'features']
    : [];
  return Object.fromEntries(
    Object.entries(summarizeState(state)).filter(([key]) => ![...known, ...lists].includes(key)),
  );
}

/** Respuesta común de una jugada: eventos explicados + estado resumido. */
export function playResult(ctx: McpToolContext, raw: unknown, lead?: string): CallToolResult {
  const { events, state } = PlayResponse.parse(raw);
  const explained = explainEvents(events, state, ctx.locale);
  const summary = [lead, ...explained.map((e) => e.explanation)].filter(Boolean).join('\n');
  return ok(summary, { events: explained, state: stateNow(state, events) });
}
