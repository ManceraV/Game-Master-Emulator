/**
 * Marcado neutro de la narración del GM (D15, docs/08 §4): Claude escribe `[pausa]`, `[susurro]`…
 * en el texto; cada voz lo traduce (la del navegador, con pausas, velocidad y volumen; ElevenLabs,
 * con sus etiquetas en inglés) y la tarjeta lo quita.
 *
 * Una marca de estilo vale hasta la siguiente; `[normal]` vuelve a la voz de siempre. Las pausas y
 * los suspiros son instantáneos. `[voz: Nombre]` dice quién habla (D27): vale hasta `[narrador]`,
 * otra voz o el final del párrafo, y empieza siempre con el estilo normal. Las marcas se escriben en español o en inglés, con o sin tildes;
 * lo que va entre corchetes y no es una marca se quita.
 */

export const NARRATION_STYLES = [
  'normal',
  'whisper',
  'shout',
  'slow',
  'dramatic',
  'tense',
  'soft',
] as const;
export type NarrationStyle = (typeof NARRATION_STYLES)[number];

type Mark =
  | { kind: 'pause'; ms: number; tag: string }
  | { kind: 'style'; style: NarrationStyle; tag: string };
type Speaker = { kind: 'speaker'; name: string | null };

const PAUSE_SHORT: Mark = { kind: 'pause', ms: 250, tag: '[short pause]' };
const PAUSE: Mark = { kind: 'pause', ms: 500, tag: '[pause]' };
const PAUSE_LONG: Mark = { kind: 'pause', ms: 1000, tag: '[long pause]' };
const SIGH: Mark = { kind: 'pause', ms: 400, tag: '[sighs]' };
const style = (s: NarrationStyle, tag: string): Mark => ({ kind: 'style', style: s, tag });

/** Marcas admitidas, ya normalizadas (minúsculas, sin tildes, un espacio entre palabras). */
const MARKS: Readonly<Record<string, Mark>> = {
  'pausa corta': PAUSE_SHORT,
  pausa: PAUSE,
  'pausa larga': PAUSE_LONG,
  suspiro: SIGH,
  'short pause': PAUSE_SHORT,
  pause: PAUSE,
  'long pause': PAUSE_LONG,
  sighs: SIGH,
  normal: style('normal', '[normal voice]'),
  susurro: style('whisper', '[whispers]'),
  whispers: style('whisper', '[whispers]'),
  grito: style('shout', '[shouting]'),
  shouting: style('shout', '[shouting]'),
  lento: style('slow', '[slowly]'),
  slowly: style('slow', '[slowly]'),
  dramatico: style('dramatic', '[dramatically]'),
  dramatically: style('dramatic', '[dramatically]'),
  tenso: style('tense', '[nervous]'),
  nervous: style('tense', '[nervous]'),
  suave: style('soft', '[softly]'),
  softly: style('soft', '[softly]'),
};

/** Las marcas en español que enseña la guía de Claude. */
export const NARRATION_MARKS = [
  '[pausa corta]',
  '[pausa]',
  '[pausa larga]',
  '[suspiro]',
  '[susurro]',
  '[grito]',
  '[lento]',
  '[dramático]',
  '[tenso]',
  '[suave]',
  '[normal]',
] as const;

const BRACKET = /\[([^\]\n]{1,80})\]/g;
const SPEAKER = /^\s*(?:voz|voice|habla|speaks)\s*:\s*(\S.*?)\s*$/i;
const NARRATOR = /^\s*(?:narrador|narradora|narrator)\s*$/i;

function speakerOf(inside: string): Speaker | null {
  if (NARRATOR.test(inside)) return { kind: 'speaker', name: null };
  const name = SPEAKER.exec(inside)?.[1];
  if (!name) return null;
  return { kind: 'speaker', name: NARRATOR.test(name) ? null : name };
}

function markOf(inside: string): Mark | null {
  const key = inside
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
  return MARKS[key] ?? null;
}

/** Espacios de más que deja quitar una marca, línea a línea; conserva los párrafos. */
function tidy(text: string): string {
  return text
    .split('\n')
    .map((line) =>
      line
        .replace(/[ \t]+/g, ' ')
        .replace(/ ([,.;:!?…»)])/g, '$1')
        .trim(),
    )
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** El texto que se ve: sin marcas. */
export function plainNarration(raw: string): string {
  return tidy(raw.replace(BRACKET, ' '));
}

/**
 * El texto para una voz en el servidor. Con etiquetas (`eleven_v4`, `eleven_v3`…), cada marca pasa
 * a su etiqueta en inglés; sin ellas, las pausas pasan a `<break>` y los estilos se quitan.
 */
export function taggedNarration(raw: string, tags: boolean): string {
  return tidy(
    raw.replace(BRACKET, (_whole, inside: string) => {
      const mark = markOf(inside);
      if (!mark) return ' ';
      if (tags) return ` ${mark.tag} `;
      return mark.kind === 'pause' ? ` <break time="${String(mark.ms / 1000)}s" /> ` : ' ';
    }),
  );
}

/** Lo que dice de seguido una misma voz, con las demás marcas aún puestas. */
export interface NarrationLine {
  /** El personaje que habla; `null`, el narrador. */
  speaker: string | null;
  raw: string;
}

/** Reparte la narración por voces, en orden. Los párrafos seguidos de una misma voz van juntos. */
export function narrationLines(raw: string): NarrationLine[] {
  const lines: NarrationLine[] = [];
  const add = (speaker: string | null, text: string) => {
    const last = lines.at(-1);
    if (last?.speaker === speaker) last.raw += text;
    else if (plainNarration(text)) lines.push({ speaker, raw: text });
    // Una pausa suelta antes de que hable otro: cierra lo anterior.
    else if (last) last.raw += text;
  };
  for (const [index, paragraph] of raw.split('\n').entries()) {
    let speaker: string | null = null;
    let from = 0;
    if (index > 0) add(lines.at(-1)?.speaker ?? null, '\n');
    for (const match of paragraph.matchAll(BRACKET)) {
      const change = speakerOf(match[1] ?? '');
      if (!change) continue;
      add(speaker, paragraph.slice(from, match.index));
      from = match.index + match[0].length;
      speaker = change.name;
    }
    add(speaker, paragraph.slice(from));
  }
  return lines;
}

/** Los personajes que hablan, una vez cada uno, en orden. */
export function narrationSpeakers(raw: string): string[] {
  return [...new Set(narrationLines(raw).flatMap((line) => line.speaker ?? []))];
}

/** Un trozo que la voz del navegador dice de una vez: una frase, con su estilo y la pausa tras ella. */
export interface NarrationPiece {
  /** El personaje que la dice; sin él, el narrador. */
  speaker?: string;
  text: string;
  style: NarrationStyle;
  pauseAfterMs: number;
}

/** Pausa al cambiar de párrafo. */
const PARAGRAPH_MS = 600;
/** Final de frase: punto, exclamación, interrogación o puntos suspensivos (y comillas de cierre). */
const SENTENCE = /[^.!?…]*[.!?…]+[»"”')]*\s*|[^.!?…]+$/g;

/**
 * Parte la narración en frases para la voz del navegador (las voces de Google en Chrome se cortan
 * a los ~14 s), con el estilo vigente y las pausas de las marcas y de los párrafos.
 */
export function parseNarration(raw: string): NarrationPiece[] {
  const pieces: NarrationPiece[] = [];
  let current: NarrationStyle = 'normal';
  let speaker: string | null = null;
  const addPause = (ms: number) => {
    const last = pieces.at(-1);
    if (last) last.pauseAfterMs = Math.max(last.pauseAfterMs, ms);
    else if (ms > 0) pieces.push({ text: '', style: current, pauseAfterMs: ms });
  };
  const addText = (text: string) => {
    for (const sentence of text.match(SENTENCE) ?? []) {
      const clean = tidy(sentence);
      if (!clean) continue;
      pieces.push({ ...(speaker && { speaker }), text: clean, style: current, pauseAfterMs: 0 });
    }
  };
  for (const [index, paragraph] of raw.split(/\n+/).entries()) {
    if (index > 0) addPause(PARAGRAPH_MS);
    if (speaker) current = 'normal';
    speaker = null;
    let from = 0;
    for (const match of paragraph.matchAll(BRACKET)) {
      addText(paragraph.slice(from, match.index));
      from = match.index + match[0].length;
      const change = speakerOf(match[1] ?? '');
      if (change) {
        if (change.name !== speaker) current = 'normal';
        speaker = change.name;
        continue;
      }
      const mark = markOf(match[1] ?? '');
      if (mark?.kind === 'pause') addPause(mark.ms);
      else if (mark?.kind === 'style') current = mark.style;
    }
    addText(paragraph.slice(from));
  }
  return pieces;
}
