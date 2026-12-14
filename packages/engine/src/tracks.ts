import { EngineError } from './errors.ts';
import { askFateQuestion, type FateQuestionInput, type FateQuestionResult } from './fate.ts';
import { NO_DICE, Resolver } from './resolver.ts';
import type { Rng } from './rng.ts';
import { oddsIndex, type Outcome } from './types.ts';

export const TRACK_LENGTHS = [10, 15, 20] as const;
export type TrackLength = (typeof TRACK_LENGTHS)[number];
export const PHASE_SIZE = 5;

export interface ProgressTrack {
  length: TrackLength;
  points: number;
  /** "¿Hubo Flashpoint?" por fase con casilla: `length / 5 − 1` (la última termina en Conclusión). */
  flashpointInPhase: readonly boolean[];
  /** Tras un No excepcional en un Discovery Check, no hay más intentos esta escena. */
  discoveryBlockedThisScene: boolean;
  status: 'active' | 'concluded';
}

export function createProgressTrack(length: TrackLength): ProgressTrack {
  if (!TRACK_LENGTHS.includes(length)) {
    throw new EngineError('INVALID_INPUT', 'Un Progress Track mide 10, 15 o 20 puntos.', {
      length,
    });
  }
  return {
    length,
    points: 0,
    flashpointInPhase: Array.from({ length: length / PHASE_SIZE - 1 }, () => false),
    discoveryBlockedThisScene: false,
    status: 'active',
  };
}

/**
 * - `progress`: avance normal (+2) o "Strengthen Progress" (+1/+2).
 * - `flashpoint`: momento dramático (+2/+3) que marca la fase actual.
 * - `track`: el intento de descubrir avanza el marcador (+1/+2).
 * - `triggeredFlashpoint`: el Flashpoint disparado por el propio Track, al ocurrir (+2, ya marcado).
 */
export const PROGRESS_KINDS = ['progress', 'flashpoint', 'track', 'triggeredFlashpoint'] as const;
export type ProgressKind = (typeof PROGRESS_KINDS)[number];

export interface ProgressUpdate {
  track: ProgressTrack;
  /** Fases (0-based) cuyo Flashpoint dispara el Track: Evento Aleatorio con foco Current Context. */
  triggeredFlashpointPhases: number[];
  /** Se alcanzó el final: Conclusión (Evento Aleatorio, Current Context, para resolver el hilo). */
  concluded: boolean;
}

export function addProgress(
  track: ProgressTrack,
  change: { kind: ProgressKind; points: number },
): Outcome<ProgressUpdate> {
  if (track.status === 'concluded') {
    throw new EngineError('NOT_ALLOWED', 'El Progress Track ya concluyó.');
  }
  if (!Number.isInteger(change.points) || change.points < 1) {
    throw new EngineError('INVALID_INPUT', 'Los puntos de progreso deben ser un entero positivo.', {
      points: change.points,
    });
  }
  const r = new Resolver(NO_DICE);
  const flashpoints = [...track.flashpointInPhase];
  const currentPhase = Math.floor(track.points / PHASE_SIZE);

  if (change.kind === 'flashpoint') {
    if (currentPhase < flashpoints.length) flashpoints[currentPhase] = true;
    r.step('TRACK.FLASHPOINT', { phase: currentPhase + 1, points: change.points });
  } else {
    r.step('TRACK.PROGRESS', { kind: change.kind, points: change.points });
  }

  const before = track.points;
  const after = Math.min(track.length, before + change.points);
  const triggeredFlashpointPhases: number[] = [];
  flashpoints.forEach((happened, phase) => {
    const threshold = (phase + 1) * PHASE_SIZE;
    if (before < threshold && after >= threshold && !happened) {
      flashpoints[phase] = true;
      triggeredFlashpointPhases.push(phase);
      r.step('TRACK.PHASE_FLASHPOINT', { phase: phase + 1, threshold });
    }
  });

  const concluded = after >= track.length;
  if (concluded) r.step('TRACK.CONCLUSION', { points: after, length: track.length });

  return r.done({
    track: {
      ...track,
      points: after,
      flashpointInPhase: flashpoints,
      status: concluded ? 'concluded' : 'active',
    },
    triggeredFlashpointPhases,
    concluded,
  });
}

/** Al empezar una escena se puede volver a intentar un Discovery Check. */
export const startSceneForTrack = (track: ProgressTrack): ProgressTrack => ({
  ...track,
  discoveryBlockedThisScene: false,
});

export type DiscoveryKind = 'progress' | 'flashpoint' | 'track' | 'strengthenProgress';

interface DiscoveryRange {
  max: number;
  kind: DiscoveryKind;
  points: number;
}

/** Thread Discovery Check Table, 1d10 + puntos de progreso (p. 137, 219). */
export const DISCOVERY_TABLE: readonly DiscoveryRange[] = [
  { max: 9, kind: 'progress', points: 2 },
  { max: 10, kind: 'flashpoint', points: 2 },
  { max: 14, kind: 'track', points: 1 },
  { max: 17, kind: 'progress', points: 3 },
  { max: 18, kind: 'flashpoint', points: 3 },
  { max: 19, kind: 'track', points: 2 },
  { max: 24, kind: 'strengthenProgress', points: 1 },
  { max: Number.POSITIVE_INFINITY, kind: 'strengthenProgress', points: 2 },
];

export function lookupDiscovery(total: number): { kind: DiscoveryKind; points: number } {
  const range = DISCOVERY_TABLE.find((entry) => total <= entry.max);
  return { kind: range?.kind ?? 'strengthenProgress', points: range?.points ?? 2 };
}

export interface Discovery {
  roll: number;
  total: number;
  kind: DiscoveryKind;
  points: number;
}

export interface DiscoveryCheckResult {
  fate: FateQuestionResult;
  discoveries: Discovery[];
  track: ProgressTrack;
  triggeredFlashpointPhases: number[];
  concluded: boolean;
}

const TRACK_KIND: Readonly<Record<DiscoveryKind, ProgressKind>> = {
  progress: 'progress',
  flashpoint: 'flashpoint',
  track: 'track',
  strengthenProgress: 'progress',
};

/**
 * "¿Se descubre algo?" (p. 136–138). Probabilidad mínima 50/50. Sí → una tirada en la tabla;
 * Sí excepcional → dos, sumadas; No excepcional → sin más intentos esta escena.
 * Después hay que tirar en una Meaning Table para interpretar el hallazgo.
 */
export function discoveryCheck(
  rng: Rng,
  track: ProgressTrack,
  question: FateQuestionInput,
): Outcome<DiscoveryCheckResult> {
  if (track.status === 'concluded')
    throw new EngineError('NOT_ALLOWED', 'El Progress Track ya concluyó.');
  if (track.discoveryBlockedThisScene) {
    throw new EngineError(
      'NOT_ALLOWED',
      'Tras un No excepcional no hay más Discovery Checks en esta escena.',
    );
  }
  if (oddsIndex(question.odds) < oddsIndex('fiftyFifty')) {
    throw new EngineError(
      'RULE_VIOLATION',
      'Un Discovery Check no puede tener probabilidad menor que 50/50.',
      {
        odds: question.odds,
      },
    );
  }

  const r = new Resolver(rng);
  r.step('TRACK.DISCOVERY.QUESTION', { odds: question.odds });
  const fate = r.absorb(askFateQuestion(rng, question));

  const rollsWanted = fate.answer === 'exceptionalYes' ? 2 : fate.answer === 'yes' ? 1 : 0;
  const discoveries: Discovery[] = [];
  for (let i = 0; i < rollsWanted; i++) {
    const roll = r.roll(10, 'track.discovery');
    const total = roll + track.points;
    const found = lookupDiscovery(total);
    r.step('TRACK.DISCOVERY.TABLE', {
      roll,
      progressPoints: track.points,
      total,
      kind: found.kind,
      points: found.points,
    });
    discoveries.push({ roll, total, ...found });
  }

  let current: ProgressTrack = track;
  const triggeredFlashpointPhases: number[] = [];
  let concluded = false;
  for (const discovery of discoveries) {
    if (current.status === 'concluded') break;
    const update = r.absorb(
      addProgress(current, { kind: TRACK_KIND[discovery.kind], points: discovery.points }),
    );
    current = update.track;
    triggeredFlashpointPhases.push(...update.triggeredFlashpointPhases);
    concluded ||= update.concluded;
  }

  if (fate.answer === 'exceptionalNo') {
    current = { ...current, discoveryBlockedThisScene: true };
    r.step('TRACK.DISCOVERY.BLOCKED', {});
  }

  return r.done({ fate, discoveries, track: current, triggeredFlashpointPhases, concluded });
}
