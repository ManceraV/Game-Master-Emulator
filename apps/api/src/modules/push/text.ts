/** Qué dice cada aviso, en el idioma de quien lo recibe. El título es siempre el de la campaña. */
import type { PlayResponse } from '@gme/contracts';
import type { z } from 'zod';

type Events = z.input<typeof PlayResponse>['events'];

/** Lo que cabe en la pantalla de bloqueo, más o menos. */
const EXCERPT_MAX = 160;

/** El principio de un texto, en una línea y sin partir palabras. */
export function excerpt(text: string, max = EXCERPT_MAX): string {
  const line = text.replace(/\s+/g, ' ').trim();
  if (line.length <= max) return line;
  const cut = line.slice(0, max - 1);
  const space = cut.lastIndexOf(' ');
  // Sin espacios cerca se corta donde toque, pero nunca un emoji por la mitad.
  const end = space > max / 2 ? cut.slice(0, space) : cut.replace(/[\uD800-\uDBFF]$/, '');
  return `${end.replace(/[\s,;:.…]+$/, '')}…`;
}

export const noticeText = {
  es: {
    narration: (text: string) => `El GM: ${excerpt(text)}`,
    asked: (who: string, question: string) => `${who} preguntó: «${excerpt(question, 120)}»`,
    played: (who: string) => `${who} jugó en la Mesa.`,
    someone: 'Alguien',
    illustration: (caption: string) => `Ilustración lista: ${excerpt(caption, 120)}`,
    test: 'Así llegarán los avisos a este dispositivo.',
  },
  en: {
    narration: (text: string) => `The GM: ${excerpt(text)}`,
    asked: (who: string, question: string) => `${who} asked: “${excerpt(question, 120)}”`,
    played: (who: string) => `${who} played at the table.`,
    someone: 'Someone',
    illustration: (caption: string) => `Illustration ready: ${excerpt(caption, 120)}`,
    test: 'This is how notifications will look on this device.',
  },
} as const;

/** Lo que hizo alguien en la web: si preguntó algo al oráculo, la pregunta. */
export function playText(events: Events, locale: 'es' | 'en'): string {
  const text = noticeText[locale];
  const who = events[0]?.actorName ?? text.someone;
  for (const event of events) {
    const { question } = event.input as { question?: unknown };
    // En The One Ring, la pregunta va a la Tabla de Respuestas y puede no llevar texto.
    const asked = event.kind === 'fateQuestion' || event.kind === 'systemRoll';
    if (asked && typeof question === 'string' && question) return text.asked(who, question);
  }
  return text.played(who);
}
