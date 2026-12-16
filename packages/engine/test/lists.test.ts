import { describe, expect, it } from 'vitest';
import {
  activeElements,
  addEntry,
  cleanupList,
  createList,
  entryCount,
  isFull,
  LIST_SIZE,
  removeElement,
  rollOnList,
  scriptedRng,
  transferElement,
} from '../src/index.ts';

const ids = (n: number, prefix = 'e') => Array.from({ length: n }, (_, i) => `${prefix}${i + 1}`);

describe('Añadir y quitar', () => {
  it('rellena de arriba abajo y limita a 3 entradas por elemento', () => {
    let list = createList('characters');
    for (let i = 0; i < 3; i++) list = addEntry(list, 'ogberd').value.list;
    const fourth = addEntry(list, 'ogberd');
    expect(fourth.value).toMatchObject({ added: false, reason: 'maxEntries' });
    expect(fourth.trace[0]?.rule).toBe('LIST.MAX_WEIGHT');
    expect(entryCount(list, 'ogberd')).toBe(3);
    expect(addEntry(list, 'ra').value.line).toBe(4);
  });

  it('al quitar se tachan todas las entradas y el renglón no se reutiliza', () => {
    let list = createList('threads', ['a', 'b', 'a']);
    const removal = removeElement(list, 'a');
    list = removal.value.list;
    expect(removal.value.removedEntries).toBe(2);
    expect(activeElements(list)).toEqual(['b']);
    expect(addEntry(list, 'c').value.line).toBe(4);
  });

  it('una lista llena lo indica', () => {
    const list = createList('threads', ids(LIST_SIZE));
    expect(isFull(list)).toBe(true);
    expect(addEntry(list, 'extra').value.reason).toBe('full');
  });

  it('rechaza ids vacíos y listas mal formadas', () => {
    expect(() => addEntry(createList('threads'), '')).toThrow();
    expect(() => addEntry({ kind: 'threads', slots: [] }, 'x')).toThrow(/25 renglones/);
  });
});

describe('Tirar en una lista (p. 44–45)', () => {
  it('con una sola sección no tira dado de sección', () => {
    const list = createList('characters', ['tocky', 'bertha', 'jungle']);
    const { value, rolls } = rollOnList(scriptedRng([6]), list);
    expect(rolls.map((r) => r.sides)).toEqual([10]);
    expect(value).toEqual({ kind: 'element', elementId: 'jungle', line: 3 });
  });

  it('ejemplo del libro: 7 elementos → d4; d4 = 3 y d10 = 1 → renglón 6', () => {
    const list = createList('characters', ids(7));
    const { value, rolls } = rollOnList(scriptedRng([3, 1]), list);
    expect(rolls.map((r) => r.sides)).toEqual([4, 10]);
    expect(value).toEqual({ kind: 'element', elementId: 'e6', line: 6 });
  });

  it.each([
    [11, 6],
    [16, 8],
    [21, 10],
  ])('con %i elementos el dado de sección es d%i', (count, die) => {
    const { rolls } = rollOnList(scriptedRng([1, 1]), createList('threads', ids(count)));
    expect(rolls[0]?.sides).toBe(die);
  });

  it('un renglón vacío da "Choose"', () => {
    const list = createList('threads', ['a', 'b']);
    expect(rollOnList(scriptedRng([10]), list).value).toEqual({ kind: 'choose', line: 5 });
  });

  it('con la política "reroll" vuelve a tirar hasta dar con un elemento', () => {
    const list = createList('threads', ['a', 'b']);
    const { value, rolls } = rollOnList(scriptedRng([10, 9, 3]), list, 'reroll');
    expect(value).toEqual({ kind: 'element', elementId: 'b', line: 2 });
    expect(rolls).toHaveLength(3);
  });

  it('un renglón tachado también da "Choose"', () => {
    const list = removeElement(createList('threads', ['a', 'b']), 'a').value.list;
    expect(rollOnList(scriptedRng([1]), list).value.kind).toBe('choose');
  });

  it('una lista sin elementos vivos no tira', () => {
    const { value, rolls } = rollOnList(scriptedRng([]), createList('threads'));
    expect(value).toEqual({ kind: 'emptyList' });
    expect(rolls).toHaveLength(0);
  });
});

describe('Limpieza (p. 113)', () => {
  it('3 entradas → 2, el resto → 1, y quita lo pedido', () => {
    const list = createList('characters', ['rat', 'rat', 'rat', 'cult', 'cult', 'frog', 'dungeon']);
    const cleaned = cleanupList(list, { remove: ['dungeon'] }).value.list;
    expect(cleaned.slots.slice(0, 5).map((s) => s.elementId)).toEqual([
      'rat',
      'rat',
      'cult',
      'frog',
      null,
    ]);
    expect(cleaned.slots.every((s) => !s.crossedOut)).toBe(true);
  });
});

describe('Pasar elementos de una lista a otra (p. 169)', () => {
  it('mover conserva las entradas y tacha el origen', () => {
    const city = createList('threads', ['ojo', 'ojo', 'deuda']);
    const { value, trace } = transferElement(city, createList('threads', ['puerta']), 'ojo');
    expect(value.entries).toBe(2);
    expect(activeElements(value.from)).toEqual(['deuda']);
    expect(entryCount(value.to, 'ojo')).toBe(2);
    expect(trace.map((s) => s.rule)).toEqual(['LIST.ADD', 'LIST.ADD', 'LIST.REMOVE']);
  });

  it('copiar lo deja en las dos, con una sola entrada en la nueva', () => {
    const city = createList('threads', ['ojo', 'ojo']);
    const { value } = transferElement(city, createList('threads'), 'ojo', { copy: true });
    expect(value.from).toBe(city);
    expect(entryCount(value.to, 'ojo')).toBe(1);
    const again = transferElement(city, value.to, 'ojo', { copy: true });
    expect(again.value.entries).toBe(0);
  });

  it('nunca pasa de 3 entradas y limpia el destino si está lleno', () => {
    const from = createList('characters', ['rata', 'rata', 'rata']);
    const some = transferElement(from, createList('characters', ['rata', 'rata']), 'rata');
    expect(entryCount(some.value.to, 'rata')).toBe(3);
    const full = createList('characters', ids(LIST_SIZE - 2).concat('e1', 'e1'));
    expect(isFull(full)).toBe(true);
    const moved = transferElement(from, full, 'rata');
    expect(entryCount(moved.value.to, 'rata')).toBeGreaterThan(0);
    expect(moved.trace.some((s) => s.rule === 'LIST.CLEANUP')).toBe(true);
  });

  it('rechaza listas de otro tipo y elementos que no están', () => {
    const threads = createList('threads', ['ojo']);
    expect(() => transferElement(threads, createList('characters'), 'ojo')).toThrow();
    expect(() => transferElement(threads, createList('threads'), 'nadie')).toThrow();
  });
});
