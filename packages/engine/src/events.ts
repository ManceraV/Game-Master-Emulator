import { EngineError } from './errors.ts';
import {
  type AdventureList,
  type EmptyLinePolicy,
  hasLiveElements,
  type ListKind,
  type ListRollResult,
  rollOnList,
} from './lists.ts';
import { type MeaningResult, type MeaningTable, rollMeaning } from './meaning.ts';
import { Resolver } from './resolver.ts';
import type { Rng } from './rng.ts';
import type { Outcome } from './types.ts';

export const EVENT_FOCI = [
  'remoteEvent',
  'ambiguousEvent',
  'newNpc',
  'npcAction',
  'npcNegative',
  'npcPositive',
  'moveTowardThread',
  'moveAwayFromThread',
  'closeThread',
  'pcNegative',
  'pcPositive',
  'currentContext',
  /** Solo en la tabla de aventuras preparadas (p. 164). */
  'adventureFeature',
] as const;
export type EventFocus = (typeof EVENT_FOCI)[number];

export const FOCUS_TABLES = ['standard', 'preparedAdventure'] as const;
export type FocusTableId = (typeof FOCUS_TABLES)[number];

interface FocusRange {
  max: number;
  focus: EventFocus;
}

/** Random Event Focus Table (p. 37) y Prepared Adventure Event Focus Table (p. 164). */
export const FOCUS_TABLE_RANGES: Readonly<Record<FocusTableId, readonly FocusRange[]>> = {
  standard: [
    { max: 5, focus: 'remoteEvent' },
    { max: 10, focus: 'ambiguousEvent' },
    { max: 20, focus: 'newNpc' },
    { max: 40, focus: 'npcAction' },
    { max: 45, focus: 'npcNegative' },
    { max: 50, focus: 'npcPositive' },
    { max: 55, focus: 'moveTowardThread' },
    { max: 65, focus: 'moveAwayFromThread' },
    { max: 70, focus: 'closeThread' },
    { max: 80, focus: 'pcNegative' },
    { max: 85, focus: 'pcPositive' },
    { max: 100, focus: 'currentContext' },
  ],
  preparedAdventure: [
    { max: 20, focus: 'adventureFeature' },
    { max: 40, focus: 'npcAction' },
    { max: 50, focus: 'npcNegative' },
    { max: 55, focus: 'npcPositive' },
    { max: 70, focus: 'pcNegative' },
    { max: 80, focus: 'pcPositive' },
    { max: 100, focus: 'currentContext' },
  ],
};

/** Lista en la que hay que tirar para cada foco. */
export const FOCUS_LIST: Readonly<Partial<Record<EventFocus, ListKind>>> = {
  npcAction: 'characters',
  npcNegative: 'characters',
  npcPositive: 'characters',
  moveTowardThread: 'threads',
  moveAwayFromThread: 'threads',
  closeThread: 'threads',
  adventureFeature: 'features',
};

export function lookupFocus(table: FocusTableId, roll: number): EventFocus {
  const range = FOCUS_TABLE_RANGES[table].find((entry) => roll <= entry.max);
  if (!range || roll < 1)
    throw new EngineError('INVALID_ROLL', `Tirada de foco fuera de rango: ${roll}.`, { roll });
  return range.focus;
}

/** Cuándo puede el jugador elegir el foco en lugar de tirarlo (p. 42–43). */
export const EVENT_FOCUS_POLICIES = ['alwaysRoll', 'freeChoice', 'onePerFiveScenes'] as const;
export type EventFocusPolicy = (typeof EVENT_FOCUS_POLICIES)[number];

/** Bloque de cinco escenas: 1–5 → 0, 6–10 → 1… */
export const focusChoiceWindow = (sceneNumber: number): number => Math.floor((sceneNumber - 1) / 5);

export function canChooseFocus(
  policy: EventFocusPolicy,
  sceneNumber: number,
  /** Bloque en el que se usó la última elección, o `null` si nunca se usó. */
  lastChoiceWindow: number | null,
): boolean {
  if (policy === 'freeChoice') return true;
  if (policy === 'alwaysRoll') return false;
  return lastChoiceWindow !== focusChoiceWindow(sceneNumber);
}

export interface RandomEventInput {
  focusTable?: FocusTableId;
  /** Foco elegido por el jugador; la aplicación valida antes la política con `canChooseFocus`. */
  chosenFocus?: EventFocus;
  lists?: Partial<Record<ListKind, AdventureList>>;
  onEmptyListLine?: EmptyLinePolicy;
  /** Si se indica, se tira también el significado. Si no, se pide después con `rollMeaning`. */
  meaningTable?: MeaningTable;
  /** Hilos con un Thread Progress Track activo (no se pueden cerrar, p. 135). */
  plotArmorThreadIds?: readonly string[];
}

export interface RandomEventResult {
  focus: EventFocus;
  /** Foco que salió en la tabla antes del cambio por lista vacía; `null` si se eligió. */
  rolledFocus: EventFocus | null;
  focusRoll: number | null;
  chosen: boolean;
  /** El foco pedía una lista vacía y pasó a Current Context (p. 44). */
  emptyListFallback: boolean;
  listKind: ListKind | null;
  listPick: ListRollResult | null;
  meaning: MeaningResult | null;
  /** Salió "cerrar hilo" sobre un hilo protegido: interpretarlo sin cerrarlo. */
  plotArmor: boolean;
}

/** Genera un Evento Aleatorio: foco, elemento de lista si procede y significado opcional (p. 36). */
export function generateRandomEvent(
  rng: Rng,
  input: RandomEventInput = {},
): Outcome<RandomEventResult> {
  const table = input.focusTable ?? 'standard';
  const r = new Resolver(rng);

  let focus: EventFocus;
  let rolledFocus: EventFocus | null = null;
  let focusRoll: number | null = null;
  const chosen = input.chosenFocus !== undefined;

  if (input.chosenFocus !== undefined) {
    if (input.chosenFocus === 'adventureFeature' && table !== 'preparedAdventure') {
      throw new EngineError(
        'INVALID_INPUT',
        'El foco Adventure Feature solo existe en aventuras preparadas.',
      );
    }
    focus = input.chosenFocus;
    r.step('EVENT.FOCUS.CHOSEN', { focus });
  } else {
    focusRoll = r.roll(100, 'event.focus');
    focus = lookupFocus(table, focusRoll);
    rolledFocus = focus;
    r.step(table === 'standard' ? 'EVENT.FOCUS.ROLL' : 'EVENT.FOCUS.PREPARED', {
      roll: focusRoll,
      focus,
    });
  }

  let emptyListFallback = false;
  let listKind: ListKind | null = FOCUS_LIST[focus] ?? null;
  let listPick: ListRollResult | null = null;

  if (listKind !== null) {
    const list = input.lists?.[listKind];
    if (!list || !hasLiveElements(list)) {
      r.step('EVENT.FOCUS.EMPTY_LIST_FALLBACK', { focus, list: listKind });
      focus = 'currentContext';
      listKind = null;
      emptyListFallback = true;
    } else {
      listPick = r.absorb(rollOnList(rng, list, input.onEmptyListLine ?? 'ask'));
    }
  }

  const plotArmor =
    focus === 'closeThread' &&
    listPick?.kind === 'element' &&
    (input.plotArmorThreadIds ?? []).includes(listPick.elementId);
  if (plotArmor && listPick?.kind === 'element')
    r.step('TRACK.PLOT_ARMOR', { threadId: listPick.elementId });

  const meaning = input.meaningTable ? r.absorb(rollMeaning(rng, input.meaningTable)) : null;

  return r.done({
    focus,
    rolledFocus,
    focusRoll,
    chosen,
    emptyListFallback,
    listKind,
    listPick,
    meaning,
    plotArmor,
  });
}
