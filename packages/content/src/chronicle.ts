/**
 * El texto de un capítulo pulido de la crónica (D33): párrafos, cortes y el sitio de cada
 * ilustración. Lo escribe Claude o la mesa, así que se lee con manga ancha.
 */
export type ChapterPart =
  | { type: 'text'; text: string }
  /** Cambio de lugar o de momento dentro del capítulo. */
  | { type: 'break' }
  /** La ilustración número `index` del capítulo, contando desde 0. */
  | { type: 'picture'; index: number };

const BREAK = /^(?:\*\s*\*\s*\*|\*{3,}|-{3,}|⁂|#)$/;
const PICTURE = /^\[\s*(?:ilustraci[oó]n|imagen|illustration|picture)\s*:?\s*(\d{1,2})\s*\]$/i;

/**
 * Parte el texto en párrafos (separados por una línea en blanco). Las ilustraciones que no existen
 * o se repiten se quitan; las que no se colocan, quedan para el final.
 */
export function chapterParts(body: string, pictures: number): ChapterPart[] {
  const parts: ChapterPart[] = [];
  const left = new Set(Array.from({ length: pictures }, (_, index) => index));
  const text: string[] = [];
  const flush = () => {
    const paragraph = text.splice(0).join('\n').trim();
    if (paragraph) parts.push({ type: 'text', text: paragraph });
  };
  for (const raw of body.split(/\r?\n/)) {
    const line = raw.trim();
    const picture = PICTURE.exec(line);
    if (picture) {
      flush();
      const index = Number(picture[1]) - 1;
      if (left.delete(index)) parts.push({ type: 'picture', index });
    } else if (BREAK.test(line)) {
      flush();
      // Dos cortes seguidos, o uno al principio, no separan nada.
      if (parts.some((p) => p.type === 'text') && parts.at(-1)?.type !== 'break')
        parts.push({ type: 'break' });
    } else if (line === '') flush();
    else text.push(line);
  }
  flush();
  while (parts.at(-1)?.type === 'break') parts.pop();
  return [...parts, ...[...left].map((index) => ({ type: 'picture', index }) as const)];
}
