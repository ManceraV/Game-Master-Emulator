/**
 * Virtudes de The One Ring en las tiradas de la web (docs/07 §7): cuáles puede elegir el jugador en
 * cada momento y qué lo deja Inspirado. Las reglas las aplica el motor en la API; aquí solo se
 * adelanta lo justo para no ofrecer una Virtud que no sirve. Puro, sin React.
 */
import {
  heroVirtueIds,
  passiveVirtues,
  type TorCombatTask,
  type TorPassiveRoll,
  type TorRollVirtue,
  type TorVirtue,
  type TorVirtueHero,
  type TorVirtueMoment,
  secondaryTaskVirtue,
  usableRollVirtues,
  virtueNeedsHope,
} from '@gme/engine';
import type { TorCompany, TorHero } from '../../lib/types.ts';

/** Lo que el motor necesita saber de las Virtudes del héroe. */
export const virtueHero = (hero: TorHero): TorVirtueHero => ({
  virtues: heroVirtueIds(hero.build, hero.advancement, hero.state),
  wisdom: hero.state.wisdom,
  uses: hero.state.virtueUses,
  brokenSpells: hero.state.brokenSpells,
});

export const hasVirtue = (hero: TorHero, virtue: TorVirtue): boolean =>
  heroVirtueIds(hero.build, hero.advancement, hero.state).includes(virtue);

/** Van de viaje: aún no han llegado o queda un suceso por resolver (la misma regla que la API). */
export function isTravelling(company: Pick<TorCompany, 'journey'>): boolean {
  const { journey } = company;
  return (
    journey !== null &&
    (journey.hexes === 0 || journey.progress < journey.hexes || journey.pending !== null)
  );
}

/** Las Virtudes que puede elegir ahora; sin Esperanza, solo las que no la gastan. */
export function virtueChoices(hero: TorHero, moment: TorVirtueMoment): TorRollVirtue[] {
  return usableRollVirtues(virtueHero(hero), moment).filter(
    (v) => hero.state.hope > 0 || !virtueNeedsHope(v),
  );
}

/** La Virtud que deja Inspirado al héroe en esta tirada sin elegirla, o `null`. */
export function inspiringVirtue(
  hero: TorHero,
  roll: { kind: TorPassiveRoll['kind']; dark?: boolean },
): TorVirtue | null {
  return passiveVirtues(heroVirtueIds(hero.build, hero.advancement, hero.state), {
    ...roll,
    weary: hero.conditions.weary,
    miserable: hero.conditions.miserable,
    wounded: hero.state.wounded,
  }).inspiredBy;
}

/** Con qué Virtud puede hacer esa tarea de combate además de atacar, o `null`. */
export function secondaryVirtue(
  company: TorCompany,
  heroId: string,
  task: TorCombatTask,
  targetHeroId?: string,
): TorVirtue | null {
  if (!company.combat) return null;
  return secondaryTaskVirtue(
    company.combat,
    company.heroes.map((h) => ({
      id: h.id,
      culture: h.build.culture,
      virtues: heroVirtueIds(h.build, h.advancement, h.state),
      virtueUses: h.state.virtueUses,
      weapons: h.build.weapons,
      focus: h.state.fellowshipFocus,
    })),
    heroId,
    task,
    targetHeroId,
  );
}
