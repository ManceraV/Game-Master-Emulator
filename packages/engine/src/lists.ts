import { EngineError } from './errors.ts';
import { NO_DICE, Resolver } from './resolver.ts';
import type { Rng } from './rng.ts';
import type { Outcome } from './types.ts';

/** 25 renglones en 5 secciones de 5 (p. 44). */
export const LIST_SIZE = 25;
export const SECTION_SIZE = 5;
export const SECTION_COUNT = LIST_SIZE / SECTION_SIZE;
/** Un elemento no puede ocupar más de 3 renglones (p. 111). */
export const MAX_ENTRIES_PER_ELEMENT = 3;

export const LIST_KINDS = ['threads', 'characters', 'features'] as const;
export type ListKind = (typeof LIST_KINDS)[number];

export interface ListSlot {
  elementId: string | null;
  /** Tachado: el elemento se quitó pero el renglón no se reutiliza hasta la limpieza. */
  crossedOut: boolean;
}

export interface AdventureList {
  kind: ListKind;
  slots: readonly ListSlot[];
}

export type EmptyLinePolicy = 'ask' | 'reroll';

const EMPTY_SLOT: ListSlot = { elementId: null, crossedOut: false };

const isLive = (slot: ListSlot | undefined): slot is ListSlot & { elementId: string } =>
  slot !== undefined && slot.elementId !== null && !slot.crossedOut;

export function createList(kind: ListKind, initialEntries: readonly string[] = []): AdventureList {
  let list: AdventureList = { kind, slots: Array.from({ length: LIST_SIZE }, () => EMPTY_SLOT) };
  for (const id of initialEntries) list = addEntry(list, id).value.list;
  return list;
}

function assertListShape(list: AdventureList): void {
  if (list.slots.length !== LIST_SIZE) {
    throw new EngineError('INVALID_INPUT', `Una lista debe tener ${LIST_SIZE} renglones.`, {
      length: list.slots.length,
    });
  }
}

/** Entradas vivas (no tachadas) de un elemento. */
export function entryCount(list: AdventureList, elementId: string): number {
  return list.slots.filter((s) => isLive(s) && s.elementId === elementId).length;
}

/** Elementos vivos, sin repetir, en orden de primera aparición. */
export function activeElements(list: AdventureList): string[] {
  const seen = new Set<string>();
  for (const slot of list.slots) if (isLive(slot)) seen.add(slot.elementId);
  return [...seen];
}

export const hasLiveElements = (list: AdventureList): boolean => list.slots.some(isLive);

/** Sin renglones libres: toca limpiar la lista (p. 113). */
export const isFull = (list: AdventureList): boolean =>
  list.slots.every((s) => s.elementId !== null || s.crossedOut);

export interface AddEntryResult {
  list: AdventureList;
  added: boolean;
  /** Renglón usado (1–25) o `null` si no se añadió. */
  line: number | null;
  reason: 'added' | 'maxEntries' | 'full';
}

/** Añade una entrada en el siguiente renglón libre, de arriba abajo (p. 44, 111). */
export function addEntry(list: AdventureList, elementId: string): Outcome<AddEntryResult> {
  assertListShape(list);
  if (elementId.length === 0)
    throw new EngineError('INVALID_INPUT', 'El id del elemento está vacío.');
  const r = new Resolver(NO_DICE);
  const count = entryCount(list, elementId);
  if (count >= MAX_ENTRIES_PER_ELEMENT) {
    r.step('LIST.MAX_WEIGHT', { elementId, entries: count, max: MAX_ENTRIES_PER_ELEMENT });
    return r.done({ list, added: false, line: null, reason: 'maxEntries' });
  }
  const index = list.slots.findIndex((s) => s.elementId === null && !s.crossedOut);
  if (index === -1) {
    r.step('LIST.FULL', { list: list.kind });
    return r.done({ list, added: false, line: null, reason: 'full' });
  }
  const slots = list.slots.map((s, i) => (i === index ? { elementId, crossedOut: false } : s));
  r.step('LIST.ADD', { list: list.kind, elementId, line: index + 1, entries: count + 1 });
  return r.done({ list: { ...list, slots }, added: true, line: index + 1, reason: 'added' });
}

/** Tacha todas las entradas de un elemento (p. 113). */
export function removeElement(
  list: AdventureList,
  elementId: string,
): Outcome<{ list: AdventureList; removedEntries: number }> {
  assertListShape(list);
  const r = new Resolver(NO_DICE);
  let removedEntries = 0;
  const slots = list.slots.map((s) => {
    if (isLive(s) && s.elementId === elementId) {
      removedEntries++;
      return { ...s, crossedOut: true };
    }
    return s;
  });
  r.step('LIST.REMOVE', { list: list.kind, elementId, removedEntries });
  return r.done({ list: { ...list, slots }, removedEntries });
}

export type ListRollResult =
  | { kind: 'element'; elementId: string; line: number }
  /** Renglón vacío o tachado: el jugador elige un elemento de la lista (p. 45). */
  | { kind: 'choose'; line: number }
  | { kind: 'emptyList' };

/** Dado de sección según la sección activa más baja: ninguno, d4, d6, d8, d10 (p. 45). */
const SECTION_DIE = [null, 4, 6, 8, 10] as const;
const MAX_REROLLS = 1000;

function deepestActiveSection(list: AdventureList): number {
  let deepest = 0;
  list.slots.forEach((slot, i) => {
    if (isLive(slot)) deepest = Math.max(deepest, Math.floor(i / SECTION_SIZE) + 1);
  });
  return deepest;
}

function rollOnce(r: Resolver, list: AdventureList, deepest: number): ListRollResult {
  const die = SECTION_DIE[deepest - 1] ?? null;
  let section = 1;
  if (die !== null) {
    const roll = r.roll(die, 'list.section');
    section = Math.ceil(roll / 2);
    r.step('LIST.ROLL.SECTION', { die, roll, section });
  }
  const lineRoll = r.roll(10, 'list.line');
  const line = (section - 1) * SECTION_SIZE + Math.ceil(lineRoll / 2);
  const slot = list.slots[line - 1];
  if (isLive(slot)) {
    r.step('LIST.ROLL.LINE', { roll: lineRoll, line, elementId: slot.elementId });
    return { kind: 'element', elementId: slot.elementId, line };
  }
  r.step('LIST.ROLL.CHOOSE', { roll: lineRoll, line });
  return { kind: 'choose', line };
}

/** Elige un elemento al azar respetando secciones y pesos (p. 44–45, 187). */
export function rollOnList(
  rng: Rng,
  list: AdventureList,
  onEmptyLine: EmptyLinePolicy = 'ask',
): Outcome<ListRollResult> {
  assertListShape(list);
  const r = new Resolver(rng);
  const deepest = deepestActiveSection(list);
  if (deepest === 0) {
    r.step('LIST.ROLL.EMPTY', { list: list.kind });
    return r.done({ kind: 'emptyList' });
  }
  let result = rollOnce(r, list, deepest);
  for (let i = 0; onEmptyLine === 'reroll' && result.kind === 'choose'; i++) {
    if (i >= MAX_REROLLS)
      throw new EngineError('NOT_ALLOWED', 'Demasiadas repeticiones al tirar en la lista.');
    result = rollOnce(r, list, deepest);
  }
  return r.done(result);
}

export interface TransferResult {
  from: AdventureList;
  to: AdventureList;
  /** Entradas nuevas en la lista de destino. */
  entries: number;
}

/**
 * Lleva un elemento a otra lista del mismo tipo (Multiple Lists, p. 169). Al mover conserva sus
 * entradas (con el máximo de 3 en el destino) y se tacha en el origen; al copiar, está en las dos:
 * en la nueva entra con una sola entrada, como cualquier elemento recién anotado. Si el destino
 * está lleno, se limpia antes.
 */
export function transferElement(
  from: AdventureList,
  to: AdventureList,
  elementId: string,
  options: { copy?: boolean } = {},
): Outcome<TransferResult> {
  assertListShape(from);
  assertListShape(to);
  if (from.kind !== to.kind) {
    throw new EngineError('INVALID_INPUT', 'Las dos listas deben ser del mismo tipo.', {
      from: from.kind,
      to: to.kind,
    });
  }
  const entries = entryCount(from, elementId);
  if (entries === 0) {
    throw new EngineError('NOT_ALLOWED', 'El elemento no está en la lista de origen.', {
      elementId,
    });
  }
  const r = new Resolver(NO_DICE);
  const already = entryCount(to, elementId);
  const wanted = options.copy
    ? already > 0
      ? 0
      : 1
    : Math.min(entries, MAX_ENTRIES_PER_ELEMENT - already);
  let target = to;
  let added = 0;
  for (let i = 0; i < wanted; i++) {
    if (isFull(target)) target = r.absorb(cleanupList(target)).list;
    const result = r.absorb(addEntry(target, elementId));
    target = result.list;
    if (result.added) added++;
  }
  const source = options.copy ? from : r.absorb(removeElement(from, elementId)).list;
  return r.done({ from: source, to: target, entries: added });
}

/**
 * Limpieza de una lista llena (p. 113): una entrada por elemento, dos para los que tenían tres.
 * `remove` quita elementos a la vez.
 */
export function cleanupList(
  list: AdventureList,
  options: { remove?: readonly string[] } = {},
): Outcome<{ list: AdventureList }> {
  assertListShape(list);
  const r = new Resolver(NO_DICE);
  const removed = new Set(options.remove ?? []);
  const entries: string[] = [];
  for (const id of activeElements(list)) {
    if (removed.has(id)) continue;
    const keep = entryCount(list, id) >= MAX_ENTRIES_PER_ELEMENT ? 2 : 1;
    for (let i = 0; i < keep; i++) entries.push(id);
  }
  const slots: ListSlot[] = Array.from({ length: LIST_SIZE }, (_, i) => {
    const elementId = entries[i];
    return elementId === undefined ? EMPTY_SLOT : { elementId, crossedOut: false };
  });
  r.step('LIST.CLEANUP', {
    list: list.kind,
    before: list.slots.filter(isLive).length,
    after: entries.length,
  });
  return r.done({ list: { ...list, slots } });
}
