/**
 * Lo que ya se puede contar de los eventos nuevos (docs/09): la tarjeta de una tirada espera a que
 * paren sus dados 3D, y lo que reacciona a ella (la vela del ambiente, las miniaturas del combate)
 * espera lo mismo para no adelantar el resultado.
 */
import type { OracleEvent } from '../lib/types.ts';

/** Eventos nuevos desde `since`, en orden, cuya tarjeta ya se ve (se para en el primero tapado). */
export function revealedSince(
  events: readonly OracleEvent[],
  since: number,
  veiled: ReadonlySet<string>,
): OracleEvent[] {
  const fresh = events.filter((e) => e.seq > since).sort((a, b) => a.seq - b.seq);
  const visible: OracleEvent[] = [];
  for (const event of fresh) {
    if (veiled.has(event.id)) break;
    visible.push(event);
  }
  return visible;
}

/** El número de orden más alto del registro (−1 si está vacío). */
export const topSeq = (events: readonly OracleEvent[]): number =>
  events.reduce((max, e) => Math.max(max, e.seq), -1);
