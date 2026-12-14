import { OracleEvent } from '@gme/contracts';
import { generateRandomEvent, scriptedRng } from '@gme/engine';
import { describe, expect, it } from 'vitest';
import { explainEvent, LOCALES } from '../src/index.ts';
import { uuid } from './fixtures.ts';
import { ALL, event, QUEEN, SAMPLES } from './samples.ts';

const BROKEN = /[{}]|undefined|NaN|null|\[object Object\]/;

describe('explainEvent', () => {
  it('hay muestras de todos los tipos de evento', () => {
    const kinds = OracleEvent.options.map((o) => o.shape.kind.value);
    expect(Object.keys(SAMPLES).sort()).toEqual([...kinds].sort());
  });

  for (const locale of LOCALES) {
    it(`da una línea limpia para cada evento en ${locale}`, () => {
      for (const e of ALL) {
        const text = explainEvent(e, locale);
        expect(text.trim(), e.kind).not.toBe('');
        expect(text, `${e.kind}: ${text}`).not.toMatch(BROKEN);
        expect(text, `${e.kind}: ${text}`).not.toContain('\n');
        expect(text, `${e.kind}: ${text}`).toMatch(/[.!]$/);
        // Ninguna clave de enumeración sin traducir.
        expect(text, `${e.kind}: ${text}`).not.toMatch(/\b[a-z]+[A-Z][a-zA-Z]*\b/);
      }
    });
  }

  it('reproduce el ejemplo de la especificación', () => {
    const [chart] = SAMPLES.fateQuestion;
    expect(chart && explainEvent(chart, 'es')).toBe('Probable con Caos 5 da 65 %; salió 42 → Sí.');
    expect(chart && explainEvent(chart, 'en')).toBe(
      'Likely at Chaos 5 gives 65%; rolled 42 → Yes.',
    );
  });

  it('explica el Fate Check con sus modificadores y el evento', () => {
    const check = SAMPLES.fateQuestion[1];
    expect(check && explainEvent(check, 'es')).toMatch(
      /^2d10 = 4 \+ 4 \(−1 probabilidad, \+1 caos\) = 8 → No\. ¡Evento Aleatorio!$/,
    );
  });

  it('marca la regla del juego, los excepcionales ignorados y el evento suprimido', () => {
    const [, , ignored, suppressed, flavored] = SAMPLES.fateQuestion;
    expect(ignored && explainEvent(ignored, 'es')).toContain('(regla del juego)');
    expect(ignored && explainEvent(ignored, 'es')).toContain('Sí excepcional, que cuenta como Sí');
    expect(suppressed && explainEvent(suppressed, 'es')).toContain('se ignora');
    expect(flavored && explainEvent(flavored, 'es')).toContain('Caos 7 (cuenta como');
  });

  it('usa el nombre del elemento si el contexto lo conoce', () => {
    const context = { elementName: (id: string) => (id === QUEEN ? 'La reina' : undefined) };
    const [withList] = SAMPLES.randomEvent;
    const [element, choose, empty] = SAMPLES.listRoll;
    expect(withList && explainEvent(withList, 'es', context)).toMatch(
      /^Foco: Acción de un PNJ → La reina\. Significado: .+ · .+ \(doble\)\.$/,
    );
    expect(element && explainEvent(element, 'es', context)).toBe(
      'Lista de Personajes: renglón 1 → La reina.',
    );
    expect(element && explainEvent(element, 'en')).toBe('Characters List: line 1 → a list item.');
    expect(choose && explainEvent(choose, 'es')).toContain('renglón 5 está vacío');
    expect(empty && explainEvent(empty, 'en')).toBe('Threads List: empty, nothing to roll.');
  });

  it('explica el cambio a Contexto actual por lista vacía y el foco elegido', () => {
    const [, context, chosen] = SAMPLES.randomEvent;
    expect(context && explainEvent(context, 'es')).toBe('Foco: Contexto actual.');
    expect(chosen && explainEvent(chosen, 'es')).toMatch(/^Foco elegido: Acción de un PNJ → /);
    const empty = generateRandomEvent(scriptedRng([30]));
    const e = event(
      'randomEvent',
      { context: null, focus: null, meaningTableId: 'x', cause: 'manual', causeEventId: null },
      empty,
    );
    expect(explainEvent(e, 'es')).toBe(
      'Foco: Acción de un PNJ, pero la lista está vacía → Contexto actual.',
    );
  });

  it('explica las escenas', () => {
    const [expected, altered, interrupt] = SAMPLES.sceneTest;
    expect(expected && explainEvent(expected, 'es')).toBe(
      'Escena 2: 1d10 = 8 > Caos 5 → Esperada.',
    );
    expect(altered && explainEvent(altered, 'es')).toBe(
      'Escena 2: 1d10 = 3 ≤ Caos 5 e impar → Alterada.',
    );
    expect(interrupt && explainEvent(interrupt, 'en')).toBe(
      'Scene 2: 1d10 = 4 ≤ Chaos 5 and even → Interrupt.',
    );
    const [idea, fourW] = SAMPLES.firstScene;
    expect(idea && explainEvent(idea, 'es')).toContain('«Una boda que sale muy mal»');
    expect(fourW && explainEvent(fourW, 'es')).toMatch(/^Escena 1: .+\.$/);
  });

  it('explica el cierre de escena y el Caos', () => {
    const [standard, random, clamped] = SAMPLES.sceneEnd;
    expect(standard && explainEvent(standard, 'es')).toBe(
      'Escena 3 cerrada: el Caos sube de 5 a 6 porque tu PJ no tuvo el control; 1 cambio en las listas.',
    );
    expect(random && explainEvent(random, 'en')).toBe(
      'Scene 3 closed: Chaos goes down from 5 to 4 from the random roll (d10 = 3).',
    );
    expect(clamped && explainEvent(clamped, 'es')).toContain('se queda en 1');
  });

  it('explica los cambios de lista, incluidos los que la regla impide', () => {
    const name = (id: string) => (id === uuid(600) ? 'Vengar al maestro' : undefined);
    const [create, reinforce, max, full, remove] = SAMPLES.listUpdate;
    expect(create && explainEvent(create, 'es')).toBe(
      'Encontrar al traidor entra en la Lista de Hilos (renglón 4).',
    );
    expect(reinforce && explainEvent(reinforce, 'es', { elementName: name })).toBe(
      'Vengar al maestro gana otra entrada en la Lista de Hilos (renglón 7).',
    );
    expect(max && explainEvent(max, 'en', { elementName: name })).toBe(
      'Vengar al maestro already has 3 entries on the Threads List: no more are added.',
    );
    expect(full && explainEvent(full, 'es')).toContain('está llena');
    expect(remove && explainEvent(remove, 'es', { elementName: name })).toBe(
      'Vengar al maestro se tacha de la Lista de Hilos.',
    );
  });

  it('explica PNJ, dados, significados y retcon', () => {
    const [extra] = SAMPLES.npcBehavior;
    expect(extra && explainEvent(extra, 'es')).toContain('acción extra del PNJ');
    const [stat] = SAMPLES.npcStatistic;
    expect(stat && explainEvent(stat, 'es')).toBe('Fuerza: Sí excepcional → 7 × 1,25 = 8,75.');
    expect(stat && explainEvent(stat, 'en')).toBe('Fuerza: Exceptional Yes → 7 × 1.25 = 8.75.');
    const [labelled, single] = SAMPLES.dice;
    expect(labelled && explainEvent(labelled, 'es')).toBe('Ataque: 2d6+3 = 11 (dados: 3, 5).');
    expect(single && explainEvent(single, 'en')).toBe('1d20 = 17.');
    const [actions, doubled] = SAMPLES.meaning;
    expect(actions && explainEvent(actions, 'es')).toMatch(/^Acciones: .+ · .+\.$/);
    expect(doubled && explainEvent(doubled, 'es')).toContain('(doble: más intensidad)');
    const [retcon] = SAMPLES.retcon;
    expect(retcon && explainEvent(retcon, 'en')).toBe(
      'Retcon of an earlier play: Me equivoqué de probabilidad.',
    );
  });

  it('acorta los textos largos del jugador', () => {
    const e = event(
      'chaosOverride',
      { chaosFactor: 2, reason: 'a'.repeat(200) },
      { value: { before: 3, after: 2 } },
    );
    const text = explainEvent(e, 'es');
    expect(text.length).toBeLessThan(140);
    expect(text).toContain('…');
  });
});
