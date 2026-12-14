/**
 * Envoltorios de los textos de @gme/content para el feed. Un evento guardado puede venir de una
 * versión más nueva del motor (p. ej. una acción `systemRoll` que esta web aún no conoce): en vez de
 * romper la Mesa, la tarjeta muestra el nombre del tipo de evento y la línea factual si existe.
 */
import {
  explainEvent,
  label,
  type Locale,
  nextOf,
  type PlainContext,
  type PlainStory,
  storyOf,
  whyOf,
} from '@gme/content';
import type { OracleEvent } from './types.ts';

const kindName = (event: OracleEvent, locale: Locale): string =>
  label('eventKind', event.kind, locale);

export function safeExplain(
  event: OracleEvent,
  locale: Locale,
  ctx: Parameters<typeof explainEvent>[2] = {},
): string {
  try {
    const text = explainEvent(event, locale, ctx) as string | undefined;
    if (typeof text === 'string' && text) return text;
  } catch {
    // Acción desconocida: se usa el respaldo.
  }
  return kindName(event, locale);
}

export function safeStory(event: OracleEvent, locale: Locale, ctx: PlainContext = {}): PlainStory {
  try {
    const story = storyOf(event, locale, ctx) as PlainStory | undefined;
    if (story && typeof story.headline === 'string' && story.headline) return story;
  } catch {
    // Acción desconocida: se usa el respaldo.
  }
  return { headline: kindName(event, locale), hint: null };
}

export function safeWhy(event: OracleEvent, locale: Locale, ctx: PlainContext = {}): string[] {
  try {
    const reasons = whyOf(event, locale, ctx) as string[] | undefined;
    if (Array.isArray(reasons) && reasons.length > 0) return reasons;
  } catch {
    // Acción desconocida: se usa el respaldo.
  }
  return [safeExplain(event, locale)];
}

export function safeNext(
  event: OracleEvent,
  locale: Locale,
  ctx: PlainContext = {},
): string | null {
  try {
    const next = nextOf(event, locale, ctx) as string | null | undefined;
    return typeof next === 'string' && next ? next : null;
  } catch {
    return null;
  }
}
