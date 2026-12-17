/** El jefe de un combate del libro, a la medida de una mesa pequeña (D35, docs/13 §5). */
import type { TorFoeStats } from './adversaries.ts';

/**
 * Aguante y Odio a medio camino entre lo que dice el libro y la parte que toca: con 1 héroe de 3
 * quedan dos tercios; con 2, cinco sextos. Con la mitad de héroes o menos, además pierde 1 de Poder:
 * actúa menos veces y hace falta una Herida menos. No cambia lo que hace ni lo que sabe hacer.
 */
export function weakenFoe(stats: TorFoeStats, heroes: number, table: number): TorFoeStats {
  if (heroes >= table) return stats;
  const share = Math.max(1, heroes) / table;
  const keep = (1 + share) / 2;
  return {
    ...stats,
    endurance: Math.max(1, Math.ceil(stats.endurance * keep)),
    poolMax: Math.ceil(stats.poolMax * keep),
    might: share <= 0.5 ? Math.max(1, stats.might - 1) : stats.might,
  };
}
