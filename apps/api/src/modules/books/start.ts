/** Empezar una aventura de la biblioteca (D35): lo que pone al crear la campaña o la aventura. */
import { BookContent, type BookStart } from '@gme/contracts';
import {
  type AdventureAdvanced,
  adventureBooks,
  adventureReveals,
  type Executor,
  playerCharacters,
} from '@gme/db';
import type { RuleSettings } from '@gme/engine';
import { and, eq } from 'drizzle-orm';
import type { z } from 'zod';
import { badRequest, conflict, notFound } from '../../http/errors.ts';
import type { Actor } from '../identity/actor.ts';
import { addTorPregens } from '../tor/pregens.ts';
import { byKey, sceneText } from './scene.ts';

export interface StartingBook {
  bookId: string;
  title: string;
  seeds: BookContent['seeds'];
  prepared: RuleSettings['preparedAdventure'];
  advanced: Pick<AdventureAdvanced, 'book'>;
  /** Con la aventura ya creada: apunta los héroes elegidos y enseña la primera escena. */
  begin(tx: Executor, campaignId: string, adventureId: string): Promise<void>;
}

const RULESET_NAMES: Readonly<Record<string, string>> = { 'tor-strider': 'The One Ring' };

/** La aventura elegida, si es de quien la pide y va con las reglas de la campaña. */
export async function startingBook(
  db: Executor,
  actor: Actor,
  start: z.output<typeof BookStart>,
  ruleset: string,
): Promise<StartingBook> {
  const [row] = await db
    .select({ content: adventureBooks.content })
    .from(adventureBooks)
    .where(and(eq(adventureBooks.id, start.bookId), eq(adventureBooks.ownerId, actor.userId)))
    .limit(1);
  if (!row) throw notFound('La aventura');
  const book = BookContent.parse(row.content);
  if (book.ruleset !== ruleset) {
    const name = RULESET_NAMES[book.ruleset];
    throw conflict(
      name
        ? `«${book.title}» es de ${name}: empiécenla en una campaña de ese juego.`
        : `«${book.title}» no es de ${RULESET_NAMES[ruleset] ?? ruleset}: empiécenla en otra campaña.`,
    );
  }
  const first = byKey(book.scenes, book.start);
  if (!first) throw new Error('La aventura no tiene primera escena.');
  const pregens = [...new Set(start.pregens)].map((key) => {
    const hero = byKey(book.pregens, key);
    if (!hero) throw badRequest('Ese héroe no está en la aventura.');
    return hero;
  });

  return {
    bookId: start.bookId,
    title: book.title,
    seeds: book.seeds,
    prepared: book.prepared,
    advanced: { book: { scene: first.key, visited: [first.key] } },
    async begin(tx, campaignId, adventureId) {
      if (book.ruleset === 'tor-strider') {
        await addTorPregens(
          tx,
          campaignId,
          pregens.flatMap(({ tor, notes }) => (tor ? [{ ...tor, notes }] : [])),
        );
      } else if (pregens.length > 0) {
        await tx
          .insert(playerCharacters)
          .values(
            pregens.map(({ name, concept, notes }) => ({ campaignId, name, concept, notes })),
          );
      }
      await tx.insert(adventureReveals).values({
        adventureId,
        source: actor.type,
        kind: 'scene',
        key: first.key,
        title: first.label,
        text: sceneText(first),
      });
    },
  };
}
