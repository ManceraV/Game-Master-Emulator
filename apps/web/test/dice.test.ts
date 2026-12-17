import { Quaternion } from 'three';
import { describe, expect, it } from 'vitest';
import { FPS, throwDice } from '../src/three/dice/physics.ts';
import {
  DIE_FACES,
  type DieKind,
  dieLabels,
  diceFor,
  MAX_DICE,
  planDice,
} from '../src/three/dice/plan.ts';
import { dieShape, symmetryBetween, upReadout } from '../src/three/dice/shapes.ts';

const KINDS = Object.keys(DIE_FACES) as DieKind[];

/** PRNG con semilla para que la física de los tests sea reproducible. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('plan de dados', () => {
  it('parte un d100 en decenas y unidades (00 + 0 = 100)', () => {
    const at = (result: number) =>
      diceFor({ sides: 100, result, purpose: 'fate.chart' })?.map((d) => d.value);
    expect(at(47)).toEqual([4, 7]);
    expect(at(5)).toEqual([0, 5]);
    expect(at(10)).toEqual([1, 0]);
    expect(at(100)).toEqual([0, 0]);
  });

  it('reconoce los dados de The One Ring por el propósito', () => {
    expect(diceFor({ sides: 12, result: 11, purpose: 'tor.feat' })).toEqual([
      { kind: 'feat', value: 10 },
    ]);
    expect(dieLabels('feat')[10]).toBe('eye');
    expect(dieLabels('feat')[11]).toBe('rune');
    expect(diceFor({ sides: 6, result: 6, purpose: 'tor.success' })).toEqual([
      { kind: 'success', value: 5 },
    ]);
    // Un d6 de tabla de The One Ring no lleva el icono de éxito.
    expect(diceFor({ sides: 6, result: 2, purpose: 'tor.lore.row' })).toEqual([
      { kind: 'd6', value: 1 },
    ]);
  });

  it('agrupa por propósito y cuenta lo que no se puede mostrar', () => {
    const plan = planDice([
      { sides: 12, result: 3, purpose: 'tor.feat' },
      { sides: 6, result: 6, purpose: 'tor.success' },
      { sides: 6, result: 2, purpose: 'tor.success' },
      { sides: 3, result: 2, purpose: 'dice.expression' },
    ]);
    expect(plan.groups.map((g) => [g.purpose, g.results, g.tor])).toEqual([
      ['tor.feat', [3], 'feat'],
      ['tor.success', [6, 2], 'success'],
      ['dice.expression', [2], null],
    ]);
    expect(plan.dice.map((d) => d.group)).toEqual([0, 1, 1]);
    expect(plan.hidden).toBe(1);
  });

  it(`no pone más de ${MAX_DICE} dados en la bandeja`, () => {
    const rolls = Array.from({ length: 20 }, () => ({
      sides: 6,
      result: 4,
      purpose: 'dice.expression',
    }));
    const plan = planDice(rolls);
    expect(plan.dice).toHaveLength(MAX_DICE);
    expect(plan.hidden).toBe(8);
  });
});

describe('formas de los dados', () => {
  it.each(KINDS)('%s: caras, lecturas y valores opuestos', (kind) => {
    const shape = dieShape(kind);
    const n = DIE_FACES[kind];
    expect(shape.readouts).toHaveLength(n);
    expect([...shape.valueAt].sort((a, b) => a - b)).toEqual(
      Array.from({ length: n }, (_, i) => i),
    );
    if (shape.readAt === 'face') {
      // Las caras opuestas suman n + 1 (en índices: n − 1).
      shape.readouts.forEach((r, i) => {
        const j = shape.readouts.findIndex((o) => o.dot(r) < -0.999);
        expect(j).toBeGreaterThanOrEqual(0);
        expect((shape.valueAt[i] ?? 0) + (shape.valueAt[j] ?? 0)).toBe(n - 1);
      });
    }
  });

  it.each(KINDS)('%s: hay una simetría entre cualquier par de lecturas', (kind) => {
    const shape = dieShape(kind);
    const n = shape.readouts.length;
    for (let from = 0; from < n; from += 1) {
      for (let to = 0; to < n; to += 1) {
        const q = symmetryBetween(shape, from, to);
        const moved = shape.readouts[from]?.clone().applyQuaternion(q);
        expect(moved?.distanceTo(shape.readouts[to] ?? moved)).toBeLessThan(1e-6);
        // Deja el poliedro igual: cada vértice cae sobre otro.
        for (const p of shape.vertices) {
          const image = p.clone().applyQuaternion(q);
          expect(Math.min(...shape.vertices.map((x) => x.distanceTo(image)))).toBeLessThan(1e-4);
        }
      }
    }
  });
});

describe('física de la tirada', () => {
  it.each(KINDS)('%s: siempre queda arriba la cara que pidió el servidor', (kind) => {
    const random = mulberry32(KINDS.indexOf(kind) + 1);
    const shape = dieShape(kind);
    const n = DIE_FACES[kind];
    // Tres dados del mismo tipo con valores distintos, varias tiradas.
    for (let round = 0; round < 3; round += 1) {
      const values = [round % n, (round + 3) % n, (round * 5 + 1) % n];
      const shapes = values.map(() => shape);
      const targets = values.map((value) => shape.readoutOf[value] ?? 0);
      const result = throwDice(shapes, targets, random);
      const last = result.frames.at(-1);
      expect(last).toBeDefined();
      values.forEach((value, i) => {
        const o = i * 7;
        const body = new Quaternion(last?.[o + 3], last?.[o + 4], last?.[o + 5], last?.[o + 6]);
        const shown = body.multiply(result.corrections[i] ?? new Quaternion());
        const { index } = upReadout(shape, shown);
        expect(shape.valueAt[index]).toBe(value);
      });
      // Los dados quedan dentro de la bandeja y en reposo, no flotando.
      for (let i = 0; i < values.length; i += 1) {
        expect(Math.abs(last?.[i * 7] ?? 99)).toBeLessThan(4.4);
        expect(last?.[i * 7 + 1] ?? 99).toBeLessThan(1.2);
      }
    }
  });

  it('apunta los golpes que se oyen: en orden, mientras se ve la tirada y de más a menos', () => {
    const throwSome = (count: number, seed: number) => {
      const shape = dieShape('d6');
      const shapes = Array.from({ length: count }, () => shape);
      return throwDice(
        shapes,
        shapes.map(() => 0),
        mulberry32(seed),
      );
    };
    const strongest = (hits: readonly { force: number }[]) =>
      Math.max(0, ...hits.map((h) => h.force));
    const alone = [1, 2, 3, 4].map((seed) => throwSome(1, seed));
    const many = [5, 6, 7].map((seed) => throwSome(8, seed));
    for (const { hits, frames } of [...alone, ...many]) {
      expect(hits.length).toBeGreaterThan(1);
      expect(hits.length).toBeLessThanOrEqual(60);
      expect(hits.map((h) => h.at)).toEqual(hits.map((h) => h.at).sort((a, b) => a - b));
      expect(hits.at(-1)?.at ?? Infinity).toBeLessThan(frames.length / FPS);
      for (const { force } of hits) {
        expect(force).toBeGreaterThan(0);
        expect(force).toBeLessThanOrEqual(1);
      }
      // Cae fuerte y se va apagando.
      expect(strongest(hits)).toBeGreaterThan(0.5);
      expect(strongest(hits.slice(-2))).toBeLessThan(strongest(hits));
    }
    // Un dado solo no choca con otro; ocho, sí.
    expect(alone.flatMap((r) => r.hits).some((h) => h.surface === 'dice')).toBe(false);
    expect(many.every((r) => r.hits.some((h) => h.surface === 'dice'))).toBe(true);
    // Uno solo suena menos veces que un puñado.
    expect(Math.max(...alone.map((r) => r.hits.length))).toBeLessThan(
      Math.min(...many.map((r) => r.hits.length)),
    );
  });
});
