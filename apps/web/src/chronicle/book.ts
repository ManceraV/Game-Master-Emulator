/** Lo que el libro calcula sin pintar nada (D33). */
import type { Chronicle, ChronicleBlock, ChronicleChapter } from '../lib/types.ts';

type BlockOf<T extends ChronicleBlock['type']> = Extract<ChronicleBlock, { type: T }>;
export type Picture = BlockOf<'illustration'>;
export type Moment = BlockOf<'moment'>;

export const picturesOf = (chapter: ChronicleChapter): Picture[] =>
  chapter.blocks.filter((b) => b.type === 'illustration');
export const momentsOf = (chapter: ChronicleChapter): Moment[] =>
  chapter.blocks.filter((b) => b.type === 'moment');

/** ¿Hay algo contado, aparte del resumen? Si no, el resumen es el texto del capítulo. */
export const isTold = (chapter: ChronicleChapter): boolean =>
  chapter.blocks.some((b) => b.type === 'narration');

/** La escena que cuenta un capítulo; el prólogo no tiene, y no se puede pulir. */
export interface ChapterScene {
  id: string;
  number: number;
}
export const sceneOf = ({ sceneId, number }: ChronicleChapter): ChapterScene | null =>
  sceneId !== null && number !== null ? { id: sceneId, number } : null;

/** Párrafos de un texto: cada línea es uno. */
export const paragraphs = (text: string): string[] =>
  text
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

/** Dirección de un capítulo dentro de la página. */
export const chapterAnchor = ({ number }: ChronicleChapter): string =>
  `capitulo-${String(number ?? 0)}`;

/** La portada lleva la primera ilustración apaisada del libro. */
export function coverPicture({ chapters }: Chronicle): Picture | undefined {
  const all = chapters.flatMap(picturesOf);
  return all.find((p) => p.width !== null && p.height !== null && p.width > p.height);
}

/** Lo jugado como texto corrido: de ahí se parte para pulir un capítulo a mano. */
export function playedText(chapter: ChronicleChapter): string {
  let pictures = 0;
  const parts = chapter.blocks.flatMap((block) => {
    switch (block.type) {
      case 'narration':
        return block.lines.flatMap(({ speaker, text }) =>
          speaker === null ? paragraphs(text) : paragraphs(text).map((p) => `—${p}`),
        );
      case 'illustration':
        pictures += 1;
        return [`[ilustración ${String(pictures)}]`];
      default:
        return [];
    }
  });
  if (!isTold(chapter) && chapter.summary) parts.unshift(...paragraphs(chapter.summary));
  return parts.join('\n\n');
}
