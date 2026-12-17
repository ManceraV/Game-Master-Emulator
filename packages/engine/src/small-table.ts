/**
 * Mesas pequeñas (D35, docs/13 §5): los combates de una aventura publicada cuentan con un grupo de
 * cierto tamaño. Aquí se calcula cuántos adversarios hay según los héroes y, si son menos de los que
 * pide el libro, cuántos se quedan. No hay tiradas: la misma mesa da siempre el mismo combate.
 */

/** Cuántos adversarios de un grupo: «2», «uno por héroe» o «uno menos que los héroes». */
export interface FoeCount {
  base: number;
  perHero: number;
  min: number;
  max: number | null;
}

export interface FoeGroupSize {
  count: FoeCount;
  /** Quien manda o el monstruo de la escena: no se quita nunca, se debilita. */
  leader: boolean;
}

export interface FoeFit {
  /** Lo que dice el libro para estos héroes. */
  booked: number[];
  /** Lo que se prepara. */
  counts: number[];
  /** Hay menos héroes de los que pide el libro: se han quitado adversarios o debilitado al jefe. */
  adjusted: boolean;
}

export function foeCount({ base, perHero, min, max }: FoeCount, heroes: number): number {
  const n = Math.max(min, base + perHero * heroes);
  return Math.max(0, max === null ? n : Math.min(n, max));
}

/** Un combate sin nadie no es un combate: queda al menos uno del primer grupo. */
const atLeastOne = (counts: number[]): number[] =>
  counts.some((n) => n > 0) ? counts : counts.map((n, i) => (i === 0 ? 1 : n));

/**
 * Reparte los adversarios que el libro pone para su mesa más pequeña (`table`) entre los héroes que
 * hay: con 1 de 3 queda un tercio, con 2 de 3 dos tercios, redondeando. Los jefes se quedan siempre;
 * los demás sitios se reparten por igual entre los grupos, sin pasar de lo que dice el libro.
 */
export function fitFoes(groups: readonly FoeGroupSize[], heroes: number, table: number): FoeFit {
  const booked = atLeastOne(groups.map((g) => foeCount(g.count, heroes)));
  if (heroes >= table) return { booked, counts: booked, adjusted: false };

  const share = Math.max(1, heroes) / table;
  const full = atLeastOne(groups.map((g) => foeCount(g.count, table)));
  const counts = groups.map((g, i) => (g.leader ? (full[i] ?? 0) : 0));
  const leaders = counts.reduce((a, b) => a + b, 0);
  const target = Math.max(1, Math.round(full.reduce((a, b) => a + b, 0) * share));
  let free = Math.max(leaders > 0 ? 0 : 1, target - leaders);

  const others = groups.flatMap((g, i) => {
    if (g.leader) return [];
    const ideal = (full[i] ?? 0) * share;
    return [{ i, ideal, most: Math.min(full[i] ?? 0, booked[i] ?? 0) }];
  });
  for (const o of others) {
    const n = Math.min(Math.floor(o.ideal), o.most, free);
    counts[o.i] = n;
    free -= n;
  }
  // Lo que sobra, a los grupos que más se quedaron cortos.
  const left = (o: (typeof others)[number]) => o.ideal - (counts[o.i] ?? 0);
  while (free > 0) {
    const next = others
      .filter((o) => (counts[o.i] ?? 0) < o.most)
      .reduce<(typeof others)[number] | null>((a, b) => (a && left(a) >= left(b) ? a : b), null);
    if (!next) break;
    counts[next.i] = (counts[next.i] ?? 0) + 1;
    free -= 1;
  }
  const fitted = atLeastOne(counts);
  const adjusted = leaders > 0 || fitted.some((n, i) => n < (booked[i] ?? 0));
  return { booked, counts: fitted, adjusted };
}
