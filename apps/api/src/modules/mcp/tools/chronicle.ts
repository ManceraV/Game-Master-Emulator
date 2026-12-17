/**
 * Crónica (D33, docs/14): Claude lee lo que se jugó en cada escena y, si la mesa lo pide, escribe su
 * versión de novela. La mesa elige en la web cuál de las dos se lee.
 */
import {
  CHAPTER_BODY_MAX,
  CHAPTER_TITLE_MAX,
  Chronicle,
  type ChronicleChapter,
} from '@gme/contracts';
import { z } from 'zod';
import { badRequest } from '../../../http/errors.ts';
import { getChronicle, writeChapter } from '../../chronicle/service.ts';
import { type McpToolModule, ok, PLAY, READ_ONLY, run } from './kit.ts';

const adventureId = z.uuid().describe('Adventure id (from list_campaigns or get_adventure_state).');
const scene = z.int().min(0).max(999);

/** Cuánto del capítulo anterior se enseña, para que el siguiente suene igual. */
const ENDING_CHARS = 600;

const numberOf = (chapter: ChronicleChapter): number => chapter.number ?? 0;

/** El índice: qué capítulos hay y cuáles están escritos. */
const entry = (chapter: ChronicleChapter) => ({
  scene: numberOf(chapter),
  ...(chapter.sceneId === null && { prologue: true }),
  ...(chapter.summary && { summary: chapter.summary }),
  ...(chapter.endedAt === null && chapter.sceneId !== null && { open: true }),
  narrations: chapter.blocks.filter((b) => b.type === 'narration').length,
  ...(chapter.polished && {
    written: {
      title: chapter.polished.title,
      by: chapter.polished.source === 'mcpClient' ? 'you' : 'the players',
      ...(chapter.polished.stale && { outdated: true }),
      ...(chapter.version === 'played' && { playersReadTheOriginal: true }),
    },
  }),
});

/** Lo jugado en una escena, en orden y sin ids: es para leerlo. */
function material(chapter: ChronicleChapter) {
  let pictures = 0;
  return chapter.blocks.map((block) => {
    switch (block.type) {
      case 'narration':
        return {
          told: block.lines
            .map(({ speaker, text }) => (speaker === null ? text : `[${speaker}] ${text}`))
            .join('\n'),
        };
      case 'note':
        return { note: block.text, ...(block.authorName && { by: block.authorName }) };
      case 'illustration':
        pictures += 1;
        return { picture: pictures, caption: block.caption };
      case 'moment':
        return { dice: block.text };
    }
  });
}

export const chronicleTools: McpToolModule = (server, { deps, actor, locale }) => {
  const load = async (id: string) =>
    Chronicle.parse(await getChronicle(deps.db, actor, id, locale));
  const chapterOf = (chronicle: Chronicle, number: number) => {
    const index = chronicle.chapters.findIndex((c) => numberOf(c) === number);
    const chapter = chronicle.chapters[index];
    if (chapter) return { chapter, previous: chronicle.chapters[index - 1] };
    throw badRequest('Esa escena no tiene nada que contar todavía.', {
      scenes: chronicle.chapters.map(numberOf),
    });
  };

  server.registerTool(
    'read_chronicle',
    {
      title: 'Read the chronicle',
      description:
        'The adventure as a book: one chapter per scene, built from your narrations, the players’ notes, the pictures and the key dice moments. Without scene, the list of chapters and which ones have a written version. With scene, everything that was played in it, in order, plus its written version if there is one: read it right before writing that chapter with gm_write_chapter.',
      inputSchema: {
        adventureId,
        scene: scene
          .optional()
          .describe('Scene number. 0 is the prologue (what was told before the first scene).'),
      },
      annotations: READ_ONLY,
    },
    (args) =>
      run(async () => {
        const chronicle = await load(args.adventureId);
        if (args.scene === undefined) {
          return ok(`${String(chronicle.chapters.length)} chapters.`, {
            adventure: chronicle.adventure.title,
            heroes: chronicle.heroes.map((h) => h.name),
            chapters: chronicle.chapters.map(entry),
          });
        }
        const { chapter, previous } = chapterOf(chronicle, args.scene);
        const before = previous?.polished;
        return ok(`Chapter ${String(args.scene)}, as it was played.`, {
          ...entry(chapter),
          played: material(chapter),
          ...(chapter.polished && { text: chapter.polished.body }),
          ...(before && {
            previousChapter: { title: before.title, ending: before.body.slice(-ENDING_CHARS) },
          }),
        });
      }),
  );

  server.registerTool(
    'gm_write_chapter',
    {
      title: 'Write a chapter of the chronicle',
      description:
        'Rewrite one scene as a chapter of a novel, only when the players ask for it. It appears at once in the chronicle (the web page they read and print); what was played is kept, and they choose which version stays. Call read_chronicle with that scene first and follow it: same events, same order, same outcomes, same words when a character was quoted. Never add a fact, a decision of a player character or a result that did not happen, and leave out rules, dice and numbers.',
      inputSchema: {
        adventureId,
        scene: scene.min(1).describe('Scene number. The prologue cannot be rewritten.'),
        title: z
          .string()
          .trim()
          .min(1)
          .max(CHAPTER_TITLE_MAX)
          .describe('Chapter title in the players’ language, without the number.'),
        text: z
          .string()
          .trim()
          .min(1)
          .max(CHAPTER_BODY_MAX)
          .describe(
            'The chapter in the players’ language, as plain text: a blank line between paragraphs, no markdown and no voice marks. "* * *" on its own line is a break. "[ilustración 1]" on its own line places the first picture of the chapter; the ones you do not place go at the end.',
          ),
        overwrite: z
          .boolean()
          .default(false)
          .describe(
            'true only if the players asked to replace a chapter that one of them wrote or corrected by hand.',
          ),
      },
      annotations: { ...PLAY, idempotentHint: true },
    },
    (args) =>
      run(async () => {
        const { chapter } = chapterOf(await load(args.adventureId), args.scene);
        if (chapter.sceneId === null) throw badRequest('El prólogo no tiene versión pulida.');
        await writeChapter(
          deps.db,
          actor,
          {
            adventureId: args.adventureId,
            sceneId: chapter.sceneId,
            title: args.title,
            body: args.text,
            overwrite: args.overwrite,
          },
          deps.now,
        );
        return ok('Written: the players can already read it in the chronicle.', {
          scene: args.scene,
          title: args.title,
        });
      }),
  );
};
