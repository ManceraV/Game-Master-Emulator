import type { ChaosAdjustmentMode } from './chaos.ts';
import type { EventFocusPolicy } from './events.ts';
import type { ChaosFlavor, FateMethod } from './fate.ts';
import type { EmptyLinePolicy } from './lists.ts';
import type { ChaosFactor } from './types.ts';

/** Cómo decide el jugador dónde empieza y acaba una escena (p. 188). Solo guía la UI. */
export type SceneBoundaryStyle = 'interest' | 'timeOrLocation' | 'narrativeShift' | 'mood';

/** Variantes de reglas elegidas por campaña o aventura (docs/02-motor-de-reglas.md §2.0). */
export interface RuleSettings {
  fateMethod: FateMethod;
  chaosFlavor: ChaosFlavor;
  chaosAdjustment: ChaosAdjustmentMode;
  eventFocusPolicy: EventFocusPolicy;
  onEmptyListLine: EmptyLinePolicy;
  sceneBoundaries: SceneBoundaryStyle;
  perilPoints: { enabled: boolean; quantity: number; replenishEachSession: boolean };
  preparedAdventure: { enabled: boolean; diminisher: string | null };
  startingChaosFactor: ChaosFactor;
}

export const DEFAULT_RULE_SETTINGS: Readonly<RuleSettings> = Object.freeze({
  fateMethod: 'chart',
  chaosFlavor: 'standard',
  chaosAdjustment: 'standard',
  eventFocusPolicy: 'alwaysRoll',
  onEmptyListLine: 'ask',
  sceneBoundaries: 'interest',
  perilPoints: { enabled: false, quantity: 2, replenishEachSession: false },
  preparedAdventure: { enabled: false, diminisher: null },
  startingChaosFactor: 5,
});

export const RULE_PRESETS = ['classic', 'narrative', 'unpredictable'] as const;
export type RulePreset = (typeof RULE_PRESETS)[number];

/** Preajustes del onboarding (docs/03-experiencia-de-usuario.md §3.3). */
export function presetSettings(preset: RulePreset): RuleSettings {
  const base: RuleSettings = {
    ...DEFAULT_RULE_SETTINGS,
    perilPoints: { ...DEFAULT_RULE_SETTINGS.perilPoints },
    preparedAdventure: { ...DEFAULT_RULE_SETTINGS.preparedAdventure },
  };
  switch (preset) {
    case 'classic':
      return base;
    case 'narrative':
      return {
        ...base,
        eventFocusPolicy: 'onePerFiveScenes',
        chaosFlavor: 'mid',
        perilPoints: { enabled: true, quantity: 2, replenishEachSession: false },
      };
    case 'unpredictable':
      return { ...base, eventFocusPolicy: 'alwaysRoll', chaosAdjustment: 'random' };
  }
}

type DeepPartial<T> = { [K in keyof T]?: T[K] extends object ? Partial<T[K]> : T[K] };

/** Ajustes de la campaña con los de la aventura encima. */
export function mergeSettings(
  base: RuleSettings,
  overrides: DeepPartial<RuleSettings> = {},
): RuleSettings {
  return {
    ...base,
    ...overrides,
    perilPoints: { ...base.perilPoints, ...overrides.perilPoints },
    preparedAdventure: { ...base.preparedAdventure, ...overrides.preparedAdventure },
  };
}
