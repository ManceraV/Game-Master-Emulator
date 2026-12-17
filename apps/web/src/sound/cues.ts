/** Qué puede sonar en la Mesa (docs/09 §8). Solo tipos y datos: no hace ningún ruido. */
import type { Evocation } from '@gme/content';
import type { FxCue, Sign } from '../fx/cues.ts';

/** Contra qué choca un dado: el fieltro del fondo, la madera de los bordes u otro dado. */
export type DiceSurface = 'felt' | 'wood' | 'dice';

export type SoundCue =
  | { kind: 'hit'; surface: DiceSurface; /** De 0 a 1. */ force: number }
  /** Dados sin 3D: un puñado que cae. */
  | { kind: 'rattle'; dice: number }
  | { kind: 'sign'; sign: Sign }
  | { kind: 'words'; themes: readonly (Evocation | null)[] };

/** El sonido de un efecto especial. */
export const soundOf = (cue: FxCue): SoundCue =>
  cue.kind === 'sign'
    ? { kind: 'sign', sign: cue.sign }
    : { kind: 'words', themes: cue.words.map((w) => w.theme) };
