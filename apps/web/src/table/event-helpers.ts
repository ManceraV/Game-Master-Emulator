import { label, type Locale } from '@gme/content';
import { safeStory } from '../lib/plain-safe.ts';
import type { TFunction } from 'i18next';
import type {
  AdventureList,
  AdventureState,
  BookReveal,
  Illustration,
  JournalEntry,
  ListKind,
  OracleEvent,
} from '../lib/types.ts';

export type ElementName = (elementId: string) => string | undefined;

export function elementNameLookup(state: AdventureState | undefined): ElementName {
  const names = new Map(state?.elements.map((e) => [e.id, e.name]) ?? []);
  return (id) => names.get(id);
}

/** Entradas vivas (no tachadas) de un elemento en una lista. */
export const entryCount = (list: AdventureList, elementId: string): number =>
  list.slots.filter((s) => s.elementId === elementId && !s.crossedOut).length;

/** Elementos vivos de una lista, sin repetir, en orden de aparición. */
export function liveElements(list: AdventureList): string[] {
  const seen = new Set<string>();
  for (const slot of list.slots) if (slot.elementId && !slot.crossedOut) seen.add(slot.elementId);
  return [...seen];
}

export function listOfElement(state: AdventureState, elementId: string): ListKind | null {
  for (const kind of ['threads', 'characters', 'features'] as const) {
    if (state.lists[kind].slots.some((s) => s.elementId === elementId)) return kind;
  }
  const element = state.elements.find((e) => e.id === elementId);
  if (!element) return null;
  return element.kind === 'thread'
    ? 'threads'
    : element.kind === 'character'
      ? 'characters'
      : 'features';
}

/** Elementos de lista que aparecen en una tarjeta (para el cierre de escena). */
export function elementIdsInEvent(event: OracleEvent): string[] {
  switch (event.kind) {
    case 'randomEvent':
      return event.value.listPick?.kind === 'element' ? [event.value.listPick.elementId] : [];
    case 'listRoll':
      return event.value.kind === 'element' ? [event.value.elementId] : [];
    case 'npcBehavior':
    case 'npcStatistic':
      return event.input.npcElementId ? [event.input.npcElementId] : [];
    case 'listUpdate':
      return event.value.elementId ? [event.value.elementId] : [];
    case 'trackUpdate':
    case 'trackProgress':
    case 'discoveryCheck':
      return [event.value.threadId];
    default:
      return [];
  }
}

/** Título corto de una tarjeta: para el resumen de escena, el diario y "crear hilo". */
export function cardTitle(
  event: OracleEvent,
  t: TFunction,
  locale: Locale,
  elementName: ElementName,
): string {
  switch (event.kind) {
    case 'fateQuestion':
      return `${event.input.question} → ${t(`table.answers.${event.value.answer}`)}`;
    case 'randomEvent': {
      const words = event.value.meaning?.words.join(' · ');
      const pick =
        event.value.listPick?.kind === 'element'
          ? elementName(event.value.listPick.elementId)
          : undefined;
      return [label('focus', event.value.focus, locale), pick, words].filter(Boolean).join(': ');
    }
    case 'meaning':
      return event.value.words.join(' · ');
    case 'fourW':
      return (['who', 'what', 'where', 'why'] as const)
        .map((k) => event.value[k].words.join(' '))
        .join(' / ');
    case 'firstScene':
      return event.input.idea ?? t('table.cards.firstScene');
    case 'sceneTest':
      return event.input.expectedScene;
    case 'sceneAdjustment':
      return event.value.adjustments.map((a) => label('adjustment', a, locale)).join(', ');
    case 'sceneEnd':
      return t('table.cards.sceneEnd', { number: event.value.sceneNumber });
    case 'chaosOverride':
      return t('table.cards.chaosChange', { before: event.value.before, after: event.value.after });
    case 'listRoll':
      return event.value.kind === 'element'
        ? (elementName(event.value.elementId) ?? t('table.cards.unknownElement'))
        : t('table.cards.listRoll', { list: label('list', event.input.list, locale) });
    case 'listUpdate':
      return event.input.op === 'create'
        ? event.input.name
        : (elementName(event.input.elementId) ?? t('table.cards.unknownElement'));
    case 'npcBehavior':
      return `${event.input.expectedAction} → ${t(`table.answers.${event.value.fate.answer}`)}`;
    case 'npcStatistic':
      return `${event.input.statistic}: ${String(event.value.suggestedValue)}`;
    case 'dice':
      return `${event.input.label ?? event.value.expression} = ${String(event.value.total)}`;
    case 'retcon':
      return event.input.reason;
    case 'gmCorrection':
      return event.value.text;
    case 'systemRoll':
      return safeStory(event, locale, { elementName }).headline;
    case 'narration': {
      const text = event.value.plain.replace(/\s+/g, ' ');
      return text.length > 80 ? `${text.slice(0, 79)}…` : text;
    }
    case 'trackUpdate':
    case 'trackProgress':
    case 'discoveryCheck':
    case 'keyedUpdate':
    case 'keyedTrigger':
    case 'perilSpent':
    case 'playSession':
    case 'listSet':
    case 'backtrack':
      return safeStory(event, locale, { elementName }).headline;
  }
}

/** Lo que se propone pintar de una tarjeta: lo narrado entero o, si no, de qué trata. */
export function momentOf(
  event: OracleEvent,
  t: TFunction,
  locale: Locale,
  elementName: ElementName,
): string {
  switch (event.kind) {
    case 'narration':
      return event.value.plain;
    case 'sceneEnd':
      return event.input.summary;
    case 'fateQuestion':
      return event.input.question;
    case 'npcBehavior':
      return event.input.expectedAction;
    default:
      return cardTitle(event, t, locale, elementName);
  }
}

export type FeedItem =
  | { type: 'event'; id: string; at: string; event: OracleEvent }
  | { type: 'note'; id: string; at: string; entry: JournalEntry }
  | { type: 'illustration'; id: string; at: string; illustration: Illustration }
  /** Lo descubierto de una aventura de la biblioteca (D35). */
  | { type: 'reveal'; id: string; at: string; reveal: BookReveal };

/** Las jugadas que deshizo una misma vuelta atrás, juntas y plegadas (D24). */
export interface UndoneItem {
  type: 'undone';
  id: string;
  reason: string;
  items: Extract<FeedItem, { type: 'event' }>[];
}

/** Recoge lo deshecho donde empezó: las notas y las ilustraciones quedan fuera, siguen valiendo. */
export function foldUndone(feed: readonly FeedItem[]): (FeedItem | UndoneItem)[] {
  const groups = new Map<string, UndoneItem>();
  const out: (FeedItem | UndoneItem)[] = [];
  for (const item of feed) {
    const by = item.type === 'event' ? item.event.retconnedBy : null;
    if (item.type !== 'event' || !by?.backtrack) {
      out.push(item);
      continue;
    }
    const group = groups.get(by.eventId);
    if (group) {
      group.items.push(item);
      continue;
    }
    const started: UndoneItem = {
      type: 'undone',
      id: `undone-${by.eventId}`,
      reason: by.reason,
      items: [item],
    };
    groups.set(by.eventId, started);
    out.push(started);
  }
  return out;
}

/**
 * Eventos, notas, ilustraciones y lo descubierto del libro por fecha (en el mismo instante, los
 * eventos van primero).
 */
export function buildFeed(
  events: readonly OracleEvent[],
  notes: readonly JournalEntry[],
  illustrations: readonly Illustration[] = [],
  reveals: readonly BookReveal[] = [],
): FeedItem[] {
  const items: FeedItem[] = [
    ...events.map((event): FeedItem => ({
      type: 'event',
      id: event.id,
      at: event.createdAt,
      event,
    })),
    ...notes.map((entry): FeedItem => ({ type: 'note', id: entry.id, at: entry.createdAt, entry })),
    ...illustrations.map((illustration): FeedItem => ({
      type: 'illustration',
      id: illustration.id,
      at: illustration.createdAt,
      illustration,
    })),
    ...reveals.map((reveal): FeedItem => ({
      type: 'reveal',
      id: reveal.id,
      at: reveal.createdAt,
      reveal,
    })),
  ];
  return items.sort((a, b) => {
    if (a.at !== b.at) return a.at < b.at ? -1 : 1;
    if (a.type === 'event' && b.type === 'event') return a.event.seq - b.event.seq;
    return a.type === 'event' ? -1 : b.type === 'event' ? 1 : 0;
  });
}

/** Eventos de una escena, sin los anulados ni los retcon. */
export const sceneEvents = (events: readonly OracleEvent[], sceneId: string): OracleEvent[] =>
  events.filter((e) => e.sceneId === sceneId && e.retconnedBy === null && e.kind !== 'retcon');
