import { EVENT_FOCI, FATE_ANSWERS, generateRandomEvent, scriptedRng } from '@gme/engine';
import { describe, expect, it } from 'vitest';
import {
  answerGuide,
  explainEvent,
  focusGuide,
  LOCALES,
  nextOf,
  storyOf,
  whyOf,
} from '../src/index.ts';
import { uuid } from './fixtures.ts';
import { ALL, event, QUEEN, SAMPLES } from './samples.ts';

const BROKEN = /[{}]|undefined|NaN|null|\[object Object\]/;
/** Claves de enumeración sin traducir ("currentContext", "fiftyFifty"…). */
const RAW_KEY = /\b[a-z]+[A-Z][a-zA-Z]*\b/;

describe('lenguaje llano', () => {
  for (const locale of LOCALES) {
    it(`cada evento tiene historia, porqué y siguiente paso limpios en ${locale}`, () => {
      for (const e of ALL) {
        const story = storyOf(e, locale);
        expect(story.headline.trim(), e.kind).not.toBe('');
        const texts = [
          story.headline,
          story.hint ?? '',
          ...whyOf(e, locale),
          nextOf(e, locale) ?? '',
        ];
        for (const text of texts) {
          expect(text, `${e.kind}: ${text}`).not.toMatch(BROKEN);
          expect(text, `${e.kind}: ${text}`).not.toMatch(RAW_KEY);
        }
        expect(whyOf(e, locale).length, e.kind).toBeGreaterThan(0);
      }
    });

    it(`todos los focos y respuestas tienen guía en ${locale}`, () => {
      for (const focus of EVENT_FOCI) {
        const guide = focusGuide(focus, locale);
        expect(guide.what.length).toBeGreaterThan(5);
        expect(guide.hint.length).toBeGreaterThan(20);
      }
      for (const answer of FATE_ANSWERS) expect(answerGuide(answer, locale).title).not.toBe('');
    });
  }

  it('explica una pregunta como lo haría un GM, sin jerga', () => {
    const [chart] = SAMPLES.fateQuestion;
    if (!chart) throw new Error('falta la muestra');
    expect(storyOf(chart, 'es').headline).toBe('Sí');
    const why = whyOf(chart, 'es');
    expect(why[0]).toBe(
      'Preguntaste algo «Probable» con el Caos en 5. Con eso, un Sí necesitaba sacar 65 o menos en un dado de 100 caras.',
    );
    expect(why[1]).toBe('Salió 42, así que la respuesta es Sí.');
  });

  it('dice "Sí, y además" y "No, y encima"', () => {
    expect(answerGuide('exceptionalYes', 'es').title).toBe('Sí, y además…');
    expect(answerGuide('exceptionalNo', 'es').title).toBe('No, y encima…');
    expect(answerGuide('exceptionalNo', 'en').title).toBe('No, and…');
  });

  it('cuenta el evento doble de una pregunta y la regla del juego', () => {
    const check = SAMPLES.fateQuestion[1];
    const suppressed = SAMPLES.fateQuestion[3];
    if (!check || !suppressed) throw new Error('faltan muestras');
    expect(whyOf(check, 'es').join(' ')).toContain('salta un evento sorpresa');
    expect(nextOf(check, 'es')).toContain('evento sorpresa');
    const text = whyOf(suppressed, 'es').join(' ');
    expect(text).toContain('regla de tu juego');
    expect(text).toContain('se ignora');
  });

  it('un evento sorpresa sin personajes explica que pasa a la situación actual', () => {
    const e = event(
      'randomEvent',
      { context: null, focus: null, meaningTableId: 'x', cause: 'manual', causeEventId: null },
      generateRandomEvent(scriptedRng([30])),
    );
    expect(storyOf(e, 'es').headline).toBe('Algo cambia en la situación actual.');
    const why = whyOf(e, 'es').join(' ');
    expect(why).toContain('«un personaje hace algo por su cuenta»');
    expect(why).toContain('tu lista de Personajes está vacía');
    expect(why).toContain('algo cambia en la situación actual');
    // Sin la jerga del libro.
    expect(why).not.toContain('Contexto actual');
  });

  it('nombra al personaje elegido de la lista', () => {
    const [withList] = SAMPLES.randomEvent;
    if (!withList) throw new Error('falta la muestra');
    const story = storyOf(withList, 'es', {
      elementName: (id) => (id === QUEEN ? 'La reina' : undefined),
    });
    expect(story.headline).toBe('Un personaje hace algo por su cuenta: La reina.');
  });

  it('el arranque de la aventura dice qué ha pasado', () => {
    const e = event(
      'firstScene',
      { strategy: 'randomEvent' },
      {
        value: { sceneId: '00000000-0000-4000-8000-000000000384', sceneNumber: 1 },
      },
    );
    expect(storyOf(e, 'es').hint).toBe(
      'Has pedido que el GM te sorprenda: abajo tienes el evento con el que arranca la historia.',
    );
  });

  it('usa el nombre de tabla que le da la web (incluye packs privados)', () => {
    const [meaning] = SAMPLES.meaning;
    if (!meaning) throw new Error('falta la muestra');
    const why = whyOf(meaning, 'es', { tableName: () => 'Acciones del libro' });
    expect(why[0]).toContain('«Acciones del libro»');
  });
});

describe('marcadores de progreso', () => {
  const names = {
    elementName: (id: string) => (id === uuid(600) ? 'Encontrar al traidor' : undefined),
  };

  it('nombran el hilo y avisan de lo que provoca el marcador', () => {
    const [, crossed] = SAMPLES.trackProgress;
    if (!crossed) throw new Error('falta la muestra');
    expect(explainEvent(crossed, 'es', names)).toBe(
      'Progreso en «Encontrar al traidor»: avance +2 → 5 de 10; el marcador provoca un Punto crítico al empezar la escena siguiente.',
    );
    expect(storyOf(crossed, 'es', names).headline).toBe('Encontrar al traidor: 5 de 10 puntos');
    expect(whyOf(crossed, 'es', names).at(-1)).toContain('ocurre al empezar la siguiente');
  });

  it('el Punto crítico y la Conclusión dicen qué hacer con el hilo', () => {
    const [flashpoint, conclusion] = SAMPLES.randomEvent.filter(
      (e) =>
        e.kind === 'randomEvent' && e.input.cause !== 'manual' && e.input.cause !== 'fateQuestion',
    );
    if (!flashpoint || !conclusion) throw new Error('faltan las muestras');
    expect(nextOf(flashpoint, 'es')).toContain('todavía no lo resuelvas');
    expect(nextOf(conclusion, 'es')).toContain('Juega la Conclusión');
    expect(whyOf(conclusion, 'es')).toContain(
      'La regla fija hacia dónde va el evento: algo cambia en la situación actual.',
    );
  });

  it('la escena de la Conclusión no se prueba', () => {
    const conclusionScene = SAMPLES.sceneTest.at(-1);
    if (!conclusionScene) throw new Error('falta la muestra');
    expect(storyOf(conclusionScene, 'es').headline).toBe(
      'La escena 3 es la Conclusión del marcador',
    );
    expect(explainEvent(conclusionScene, 'es')).toContain('sin prueba');
  });
});

describe('escenas programadas', () => {
  it('la que cuenta cada escena no pide sumar al contador', () => {
    const [counted, everyScene] = SAMPLES.keyedUpdate;
    if (!counted || !everyScene) throw new Error('faltan las muestras');
    expect(nextOf(counted, 'es')).toContain('suma al contador');
    expect(nextOf(everyScene, 'es')).toBe(
      'Juega como siempre: el contador suma 1 solo al cerrar cada escena.',
    );
  });
});

describe('listas múltiples', () => {
  it('cada cambio dice de qué lista habla', () => {
    const lines = SAMPLES.listSet.map((event) =>
      explainEvent(event, 'es', { elementName: () => 'Encontrar el Ojo' }),
    );
    expect(lines).toEqual([
      'Lista nueva: Lista de Hilos «Mazmorra» y Lista de Personajes «Mazmorra».',
      'Nombre nuevo: Lista de Hilos «Ciudad».',
      'En uso: Lista de Hilos «Mazmorra» y Lista de Personajes principal.',
      'Encontrar el Ojo pasa de la Lista de Hilos principal a la Lista de Hilos «Mazmorra».',
      'Encontrar el Ojo está también en la Lista de Hilos «Mazmorra».',
      'Se quita la Lista de Personajes «Mazmorra».',
    ]);
    const using = SAMPLES.listSet[2];
    if (!using) throw new Error('faltan las muestras');
    expect(storyOf(using, 'es').hint).toContain('eventos al azar');
    const headlines = SAMPLES.listSet.map(
      (event) => storyOf(event, 'es', { elementName: () => 'Encontrar el Ojo' }).headline,
    );
    expect(headlines).toEqual([
      'Lista nueva: «Mazmorra»',
      'La lista ahora se llama «Ciudad»',
      'Ahora usas la lista «Mazmorra» y la principal',
      'Encontrar el Ojo pasa a «Mazmorra»',
      'Encontrar el Ojo también está en «Mazmorra»',
      'Ya no está la lista «Mazmorra»',
    ]);
  });

  it('un cambio en una lista con nombre lo dice; uno en todas, también', () => {
    const [create, , , , remove] = SAMPLES.listUpdate;
    if (create?.kind !== 'listUpdate' || remove?.kind !== 'listUpdate')
      throw new Error('faltan las muestras');
    const named = { ...create, value: { ...create.value, listLabel: 'Mazmorra' } };
    expect(explainEvent(named, 'es')).toBe(
      'Encontrar al traidor entra en la Lista de Hilos «Mazmorra» (renglón 4).',
    );
    const everywhere = {
      ...remove,
      input: {
        op: 'remove' as const,
        list: 'threads' as const,
        elementId: uuid(600),
        everywhere: true,
      },
    };
    expect(explainEvent(everywhere, 'es', { elementName: () => 'El herrero' })).toBe(
      'El herrero se tacha de todas las listas.',
    );
  });
});

describe('Puntos de Peligro y sesiones', () => {
  it('el Punto de Peligro cuenta lo que cambia y cuántos quedan', () => {
    const [withNote, last] = SAMPLES.perilSpent;
    if (!withNote || !last) throw new Error('faltan las muestras');
    expect(explainEvent(withNote, 'es')).toBe(
      'Punto de Peligro gastado «El puente cede y caigo al río»: queda 1 de 2.',
    );
    expect(storyOf(withNote, 'es').hint).toBe('Lo que cambia: El puente cede y caigo al río.');
    expect(whyOf(last, 'es').at(-1)).toContain('Ya no te quedan');
  });

  it('la sesión avisa si repone los Puntos de Peligro', () => {
    const [replenished, plain, ended] = SAMPLES.playSession;
    if (!replenished || !plain || !ended) throw new Error('faltan las muestras');
    expect(explainEvent(replenished, 'es')).toBe(
      'Empieza la sesión 3. Los Puntos de Peligro se reponen: 0 → 2.',
    );
    expect(storyOf(plain, 'es')).toEqual({ headline: 'Empieza la sesión 1', hint: null });
    expect(storyOf(ended, 'en').headline).toBe('Session 3 ends');
  });
});
