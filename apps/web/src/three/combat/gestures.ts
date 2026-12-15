/**
 * Gestos de las miniaturas (docs/09 §5): un ataque es una embestida (o un disparo) y el golpe o el
 * esquive del otro; una habilidad terrible, un rugido que estremece a los héroes; una tarea, un
 * salto; huir, un paso atrás. Los cambios de sitio (posturas, caídos) no son gestos: los hace el
 * tablero al moverse a la nueva disposición, después de los gestos.
 *
 * Sin Three.js: va en el paquete principal.
 */
import { TOR_WEAPON_DATA } from '@gme/engine';
import { useState } from 'react';
import type { OracleEvent } from '../../lib/types.ts';
import type { CombatStageState } from '../../table/tor/combat-state.ts';
import { revealedSince, topSeq } from '../reveal.ts';

export type Gesture =
  | { kind: 'strike'; actor: string; target: string; hit: boolean; ranged: boolean }
  | { kind: 'fell'; actor: string; targets: string[] }
  | { kind: 'task'; actor: string }
  | { kind: 'flee'; actor: string };

export interface GestureBatch {
  gestures: Gesture[];
  /** Contador: cada tanda nueva lo sube. */
  n: number;
}

const rangedWeapon = (weapon: string | null): boolean =>
  weapon !== null &&
  weapon in TOR_WEAPON_DATA &&
  TOR_WEAPON_DATA[weapon as keyof typeof TOR_WEAPON_DATA].ranged;

/** Los gestos que cuenta un evento del registro (ninguno si no es del combate). */
export function gesturesOf(event: OracleEvent): Gesture[] {
  if (event.kind !== 'systemRoll' || event.retconnedBy !== null) return [];
  const v = event.value;
  switch (v.action) {
    case 'combatAttack':
      if (v.escape) return [{ kind: 'flee', actor: v.heroId }];
      if (!v.foe) return [];
      return [
        {
          kind: 'strike',
          actor: v.heroId,
          target: v.foe.id,
          hit: v.damage > 0 || (v.change !== null && v.change.status !== 'active'),
          ranged: rangedWeapon(v.weapon),
        },
      ];
    case 'combatFoeAttack':
      return [
        {
          kind: 'strike',
          actor: v.foe.id,
          target: v.heroId,
          hit: v.damage > 0 || v.wound !== null,
          ranged: v.ranged,
        },
      ];
    case 'combatFell':
      return [{ kind: 'fell', actor: v.foe.id, targets: v.heroes.map((h) => h.heroId) }];
    case 'combatTask':
      return [{ kind: 'task', actor: v.heroId }];
    default:
      return [];
  }
}

interface Tracked {
  maxSeq: number;
  /** Lo que enseña el tablero: el estado de antes mientras los dados de lo nuevo ruedan. */
  shown: CombatStageState;
  batch: GestureBatch | null;
}

export interface Playback {
  shown: CombatStageState;
  batch: GestureBatch | null;
  /** Hay jugadas nuevas con los dados aún rodando: el tablero espera. */
  holding: boolean;
}

/**
 * Lo que el tablero enseña y anima. Mientras ruedan los dados de una jugada, el tablero se queda
 * como estaba (no adelanta quién cae); cuando paran, llegan juntos los gestos y el estado nuevo.
 * Lo que ya había al abrir el combate es historia y no se anima. Se calcula al pintar, sin efectos.
 */
export function useCombatPlayback({
  state,
  events,
  veiled,
}: {
  state: CombatStageState;
  events: readonly OracleEvent[];
  veiled: ReadonlySet<string>;
}): Playback {
  const [tracked, setTracked] = useState<Tracked>(() => ({
    maxSeq: topSeq(events),
    shown: state,
    batch: null,
  }));
  const visible = revealedSince(events, tracked.maxSeq, veiled);
  const maxSeq = visible.at(-1)?.seq ?? tracked.maxSeq;
  const holding = events.some((e) => e.seq > maxSeq && veiled.has(e.id));
  const shown = holding ? tracked.shown : state;
  const gestures = visible.flatMap(gesturesOf);
  const batch = gestures.length > 0 ? { gestures, n: (tracked.batch?.n ?? 0) + 1 } : tracked.batch;
  if (maxSeq !== tracked.maxSeq || shown !== tracked.shown) {
    setTracked({ maxSeq, shown, batch });
  }
  return { shown, batch, holding };
}
