/**
 * Qué sucesos agitan el ambiente de mesa (docs/09 §4). Sin Three.js: va en el paquete principal.
 *
 * - Ráfaga (`gust`): pasa algo inesperado. Evento aleatorio, escena interrumpida, suceso de viaje.
 * - Brasa (`ember`): el peligro se acerca. «No» excepcional, el Ojo se fija en la Compañía,
 *   Revelación, Mala Fortuna.
 * - Brillo (`glow`): la suerte sonríe. «Sí» excepcional, éxito grande o extraordinario, Fortuna.
 */
import type { OracleEvent, SystemRollEventT } from '../../lib/types.ts';

export type PulseKind = 'gust' | 'ember' | 'glow';

/** Si llegan varios a la vez, gana el más serio. */
const WEIGHT: Readonly<Record<PulseKind, number>> = { glow: 1, gust: 2, ember: 3 };

function torPulse(value: SystemRollEventT['value']): PulseKind | null {
  switch (value.action) {
    case 'roll': {
      if ((value.eye && value.eye.to > value.eye.from) || value.automatic === 'eyeMiserable') {
        return 'ember';
      }
      const great = value.degree === 'great' || value.degree === 'extraordinary';
      return value.success && (great || value.automatic === 'rune') ? 'glow' : null;
    }
    case 'telling':
      return value.extreme ? (value.answer === 'yes' ? 'glow' : 'ember') : null;
    case 'fortune':
      if (value.eye && value.eye.to > value.eye.from) return 'ember';
      return value.table === 'fortune' ? 'glow' : 'ember';
    case 'journeyEvent':
      return 'gust';
    case 'eye':
      return value.eye.to > value.eye.from ? 'ember' : null;
    case 'revelation':
      return 'ember';
    default:
      return null;
  }
}

export function pulseOf(event: OracleEvent): PulseKind | null {
  if (event.retconnedBy) return null;
  switch (event.kind) {
    case 'fateQuestion': {
      const v = event.value;
      if (v.randomEvent.triggered) return 'gust';
      if (v.answer === 'exceptionalNo') return 'ember';
      if (v.answer === 'exceptionalYes') return 'glow';
      return null;
    }
    case 'randomEvent':
      return 'gust';
    case 'sceneTest':
      return event.value.type === 'interrupt' || event.value.startsWithRandomEvent ? 'gust' : null;
    case 'systemRoll':
      return torPulse(event.value);
    default:
      return null;
  }
}

/** El pulso de un grupo de eventos que llegan juntos (p. ej., una pregunta y su evento). */
export function strongestPulse(events: readonly OracleEvent[]): PulseKind | null {
  let best: PulseKind | null = null;
  for (const event of events) {
    const pulse = pulseOf(event);
    if (pulse && (!best || WEIGHT[pulse] > WEIGHT[best])) best = pulse;
  }
  return best;
}
