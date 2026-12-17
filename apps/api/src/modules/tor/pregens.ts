/** Héroes pregenerados de una aventura pre-hecha (D35) que entran en la Compañía. */
import { torName } from '@gme/content';
import { TorAdvancement, type TorHeroBuild } from '@gme/contracts';
import { type Executor, playerCharacters } from '@gme/db';
import * as engine from '@gme/engine';
import { eq } from 'drizzle-orm';
import type { z } from 'zod';
import { conflict } from '../../http/errors.ts';

type Build = z.output<typeof TorHeroBuild>;

/** Lo que ven de un héroe Claude y los servicios de imágenes, que trabajan en inglés. */
export const heroConcept = ({ culture, calling }: Build): string =>
  `${torName('cultures', culture, 'en')} · ${torName('callings', calling, 'en')}`;

export interface TorPregen {
  build: Build;
  advancement?: Partial<z.output<typeof TorAdvancement>> | undefined;
  notes: string;
}

/**
 * Se apuntan tal como los trae el libro, sin pasar la revisión del creador: pueden traer algo que un
 * héroe nuevo no tendría (una Virtud de su pueblo). Si algo no encaja, su hoja lo avisa.
 */
export async function addTorPregens(
  tx: Executor,
  campaignId: string,
  pregens: readonly TorPregen[],
): Promise<void> {
  if (pregens.length === 0) return;
  const there = await tx
    .select({ sheet: playerCharacters.sheet })
    .from(playerCharacters)
    .where(eq(playerCharacters.campaignId, campaignId));
  const total = there.length + pregens.length;
  if (total > engine.MAX_COMPANY_HEROES) {
    throw conflict(
      `La Compañía tiene como mucho ${String(engine.MAX_COMPANY_HEROES)} héroes, y con los del libro serían ${String(total)}.`,
    );
  }
  const mode = engine.torModeFor(total);
  await tx.insert(playerCharacters).values(
    pregens.map(({ build, advancement: gained, notes }, i) => {
      const advancement = TorAdvancement.parse(gained ?? {});
      const state = engine.initialTorState(engine.computeTorSheet(build, mode, advancement));
      return {
        campaignId,
        name: build.name,
        concept: heroConcept(build),
        sortOrder: there.length + i,
        sheet: { build: { ...build, heir: null }, state: { ...state, notes }, advancement },
      };
    }),
  );
}
