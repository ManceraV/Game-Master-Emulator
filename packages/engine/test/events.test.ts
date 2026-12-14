import { describe, expect, it } from 'vitest';
import {
  canChooseFocus,
  createList,
  EVENT_FOCI,
  focusChoiceWindow,
  FOCUS_TABLE_RANGES,
  generateRandomEvent,
  lookupFocus,
  type MeaningTable,
  rollFourW,
  rollMeaning,
  scriptedRng,
  validateMeaningTable,
} from '../src/index.ts';

const column = (prefix: string) => Array.from({ length: 100 }, (_, i) => `${prefix}${i + 1}`);
const actions: MeaningTable = {
  id: 'test.actions',
  family: 'actions',
  columns: [column('verb'), column('noun')],
};
const locations: MeaningTable = {
  id: 'test.locations',
  family: 'elements',
  columns: [column('loc')],
};

describe('Tablas de foco', () => {
  it('estándar (p. 37): límites de cada rango', () => {
    expect(
      [
        1, 5, 6, 10, 11, 20, 21, 40, 41, 45, 46, 50, 51, 55, 56, 65, 66, 70, 71, 80, 81, 85, 86,
        100,
      ].map((r) => lookupFocus('standard', r)),
    ).toEqual([
      'remoteEvent',
      'remoteEvent',
      'ambiguousEvent',
      'ambiguousEvent',
      'newNpc',
      'newNpc',
      'npcAction',
      'npcAction',
      'npcNegative',
      'npcNegative',
      'npcPositive',
      'npcPositive',
      'moveTowardThread',
      'moveTowardThread',
      'moveAwayFromThread',
      'moveAwayFromThread',
      'closeThread',
      'closeThread',
      'pcNegative',
      'pcNegative',
      'pcPositive',
      'pcPositive',
      'currentContext',
      'currentContext',
    ]);
  });

  it('aventura preparada (p. 164)', () => {
    expect([20, 21, 41, 51, 56, 71, 81].map((r) => lookupFocus('preparedAdventure', r))).toEqual([
      'adventureFeature',
      'npcAction',
      'npcNegative',
      'npcPositive',
      'pcNegative',
      'pcPositive',
      'currentContext',
    ]);
  });

  it('las tablas cubren 1–100 y solo usan focos conocidos', () => {
    for (const ranges of Object.values(FOCUS_TABLE_RANGES)) {
      expect(ranges.at(-1)?.max).toBe(100);
      for (const { focus } of ranges) expect(EVENT_FOCI).toContain(focus);
    }
    expect(() => lookupFocus('standard', 0)).toThrow();
    expect(() => lookupFocus('standard', 101)).toThrow();
  });
});

describe('Generar un Evento Aleatorio', () => {
  it('lista vacía → Current Context (ejemplo de Weyland, p. 65)', () => {
    const { value, trace } = generateRandomEvent(scriptedRng([42]), {
      lists: { characters: createList('characters') },
    });
    expect(value).toMatchObject({
      rolledFocus: 'npcNegative',
      focus: 'currentContext',
      emptyListFallback: true,
    });
    expect(trace.map((s) => s.rule)).toContain('EVENT.FOCUS.EMPTY_LIST_FALLBACK');
  });

  it('NPC Action tira en la lista de personajes', () => {
    const characters = createList('characters', ['dillard-gang']);
    const { value } = generateRandomEvent(scriptedRng([30, 1]), { lists: { characters } });
    expect(value.focus).toBe('npcAction');
    expect(value.listPick).toEqual({ kind: 'element', elementId: 'dillard-gang', line: 1 });
  });

  it('con tabla de significado, añade el par de palabras', () => {
    const { value } = generateRandomEvent(scriptedRng([90, 7, 42]), { meaningTable: actions });
    expect(value.focus).toBe('currentContext');
    expect(value.meaning?.words).toEqual(['verb7', 'noun42']);
  });

  it('el foco elegido no se tira', () => {
    const { value, rolls } = generateRandomEvent(scriptedRng([]), { chosenFocus: 'pcPositive' });
    expect(value).toMatchObject({ focus: 'pcPositive', chosen: true, focusRoll: null });
    expect(rolls).toHaveLength(0);
  });

  it('Adventure Feature solo existe en aventuras preparadas', () => {
    expect(() =>
      generateRandomEvent(scriptedRng([]), { chosenFocus: 'adventureFeature' }),
    ).toThrow();
    const features = createList('features', ['trapped-altar']);
    const { value } = generateRandomEvent(scriptedRng([5, 1]), {
      focusTable: 'preparedAdventure',
      lists: { features },
    });
    expect(value.listPick).toMatchObject({ elementId: 'trapped-altar' });
  });

  it('cerrar un hilo protegido por un Progress Track activa Plot Armor', () => {
    const threads = createList('threads', ['rescue']);
    const { value } = generateRandomEvent(scriptedRng([68, 1]), {
      lists: { threads },
      plotArmorThreadIds: ['rescue'],
    });
    expect(value).toMatchObject({ focus: 'closeThread', plotArmor: true });
  });
});

describe('Elegir el foco (p. 43)', () => {
  it('una elección por bloque de cinco escenas', () => {
    expect(focusChoiceWindow(4)).toBe(0);
    expect(focusChoiceWindow(6)).toBe(1);
    expect(canChooseFocus('onePerFiveScenes', 4, null)).toBe(true);
    expect(canChooseFocus('onePerFiveScenes', 5, 0)).toBe(false);
    expect(canChooseFocus('onePerFiveScenes', 6, 0)).toBe(true);
    expect(canChooseFocus('alwaysRoll', 1, null)).toBe(false);
    expect(canChooseFocus('freeChoice', 3, 0)).toBe(true);
  });
});

describe('Meaning Tables', () => {
  it('Elements tira dos veces en la misma tabla y detecta el doble', () => {
    const { value, trace } = rollMeaning(scriptedRng([12, 12]), locations);
    expect(value).toMatchObject({ words: ['loc12', 'loc12'], doubled: true });
    expect(trace.map((s) => s.rule)).toContain('MEANING.DOUBLED');
  });

  it('Actions tira en cada columna y no considera doble', () => {
    expect(rollMeaning(scriptedRng([12, 12]), actions).value).toMatchObject({
      words: ['verb12', 'noun12'],
      doubled: false,
    });
  });

  it('valida la forma de la tabla', () => {
    expect(() => {
      validateMeaningTable({ id: 'x', family: 'elements', columns: [column('a'), column('b')] });
    }).toThrow();
    expect(() => {
      validateMeaningTable({
        id: 'x',
        family: 'actions',
        columns: [column('a'), column('b').slice(1)],
      });
    }).toThrow();
    expect(() => {
      validateMeaningTable({
        id: 'x',
        family: 'elements',
        columns: [[...column('a').slice(1), ' ']],
      });
    }).toThrow();
  });

  it('4W hace cuatro pares en orden', () => {
    const { value, rolls } = rollFourW(scriptedRng([1, 2, 3, 4, 5, 6, 7, 8]), {
      who: locations,
      what: actions,
      where: locations,
      why: actions,
    });
    expect(rolls).toHaveLength(8);
    expect(value.who.words).toEqual(['loc1', 'loc2']);
    expect(value.why.words).toEqual(['verb7', 'noun8']);
  });
});
