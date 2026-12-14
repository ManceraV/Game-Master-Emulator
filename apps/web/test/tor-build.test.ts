import { validateTorBuild } from '@gme/engine';
import { describe, expect, it } from 'vitest';
import {
  defaultBuild,
  problemsForStep,
  rewardTargets,
  withCulture,
  withReward,
  withValidRewardTarget,
} from '../src/tor/build.ts';

describe('borrador del creador de héroes', () => {
  it('por defecto solo faltan las elecciones del jugador', () => {
    const codes = validateTorBuild(defaultBuild('bardings'), 'solo').map((p) => p.code);
    expect(codes).toEqual(
      expect.arrayContaining(['nameRequired', 'featuresCount', 'callingFavouredCount']),
    );
    expect(codes).not.toContain('combatSecondaryDiffers');
    expect(codes).not.toContain('experienceOverBudget');
  });

  it('cambiar de cultura reinicia lo que depende de ella', () => {
    const build = { ...defaultBuild('bardings'), features: ['bold' as const, 'eager' as const] };
    const elves = withCulture(build, 'elves-of-lindon');
    expect(elves.features).toEqual([]);
    expect(elves.cultureFavoured).not.toBe(build.cultureFavoured);
    expect(withCulture(build, 'rangers-of-the-north').kingsOfMen).toBe('strength');
  });

  it('la Recompensa se coloca en un objeto que la admite', () => {
    const build = { ...defaultBuild(), weapons: ['dagger' as const], helm: true };
    expect(rewardTargets(build, 'keen')).toEqual(['dagger']);
    expect(withReward(build, 'close-fitting').rewardTarget).toBe('helm');
    expect(
      withValidRewardTarget({ ...build, reward: 'keen', rewardTarget: 'armour' }),
    ).toMatchObject({ rewardTarget: 'dagger' });
  });

  it('cada paso muestra solo sus problemas', () => {
    const problems = validateTorBuild(defaultBuild(), 'solo');
    expect(problemsForStep('features', problems).map((p) => p.code)).toEqual(['featuresCount']);
    expect(problemsForStep('culture', problems)).toEqual([]);
    expect(problemsForStep('review', problems)).toHaveLength(problems.length);
  });
});
