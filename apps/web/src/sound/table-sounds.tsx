/**
 * Lo que suena en la Mesa y no es un efecto ni un golpe de los dados 3D (docs/09 §8): sin dados 3D,
 * un puñado que cae con cada tirada. También enciende el audio con el primer gesto y baja los
 * sonidos mientras habla el GM. No pinta nada.
 */
import { useEffect, useRef } from 'react';
import type { OracleEvent } from '../lib/types.ts';
import { useGmVoice } from '../table/voice/gm-voice.tsx';
import { topSeq } from '../three/reveal.ts';
import { armSound, duckSound, playSound } from './engine.ts';

export function TableSounds({
  scope,
  events,
  ready,
  dice3d,
}: {
  /** Aventura: al cambiar, lo que ya estaba es historia. */
  scope: string;
  events: readonly OracleEvent[];
  ready: boolean;
  /** Los dados 3D ya suenan al chocar. */
  dice3d: boolean;
}) {
  const speaking = (useGmVoice()?.speaking ?? null) !== null;
  const seen = useRef<{ scope: string; seq: number } | null>(null);

  useEffect(() => armSound(), []);

  useEffect(() => {
    duckSound(speaking);
    return () => {
      duckSound(false);
    };
  }, [speaking]);

  useEffect(() => {
    if (!ready) return;
    const last = seen.current;
    const seq = topSeq(events);
    if (last?.scope === scope && seq <= last.seq) return;
    seen.current = { scope, seq };
    if (last?.scope !== scope || dice3d) return;
    const dice = events.reduce((n, e) => (e.seq > last.seq ? n + e.rolls.length : n), 0);
    if (dice > 0) playSound({ kind: 'rattle', dice });
  }, [scope, events, ready, dice3d]);

  return null;
}
