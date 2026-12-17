import type { OracleEvent } from '@gme/contracts';
import { describe, expect, it } from 'vitest';
import { chapterParts } from '../src/chronicle.ts';
import { keyMoment, MOMENT_SIGNS } from '../src/moments.ts';
import { ALL, SAMPLES } from './samples.ts';

const base = SAMPLES.fateQuestion[0] as OracleEvent;
/** Suceso con solo lo que mira la regla. */
const eventOf = (kind: string, input: object, value: object) =>
  ({ ...base, kind, input, value }) as unknown as OracleEvent;
const tor = (input: object, value: object) => eventOf('systemRoll', input, value);
const ask = (answer: string) => eventOf('fateQuestion', { question: '¿Hay guardias?' }, { answer });
const foe = { id: 'f1', adversary: 'orc-soldier', name: '', ordinal: 2 };

describe('los momentos clave de la crónica', () => {
  it('una respuesta corriente no lo es; una excepcional, sí, con su pregunta', () => {
    expect(keyMoment(ask('yes'), 'es')).toBeNull();
    expect(keyMoment(ask('no'), 'es')).toBeNull();
    expect(keyMoment(ask('exceptionalNo'), 'es')).toEqual({
      sign: 'disaster',
      text: '¿Hay guardias? No, y encima…',
    });
    expect(keyMoment(ask('exceptionalYes'), 'en')?.text).toBe('¿Hay guardias? Yes, and…');
  });

  it('una tirada de un héroe, por la runa, el Ojo o un gran éxito, sin cifras', () => {
    const roll = (kept: unknown, success: boolean, degree: string | null) =>
      keyMoment(
        tor(
          { action: 'roll', kind: 'skill', skill: 'hunting' },
          { action: 'roll', heroName: 'Dorin', feat: { kept }, success, degree, march: null },
        ),
        'es',
      );
    expect(roll(6, true, 'success')).toBeNull();
    expect(roll(6, false, null)).toBeNull();
    expect(roll('eye', false, null)).toEqual({ sign: 'eye', text: 'Dorin, Caza: fallo' });
    expect(roll('rune', true, 'success')?.sign).toBe('rune');
    expect(roll(8, true, 'great')).toEqual({ sign: 'triumph', text: 'Dorin, Caza: gran éxito' });
  });

  it('un enemigo que cae manda sobre el dado', () => {
    const attack = (status: string, kept: unknown = 6) =>
      keyMoment(
        tor(
          { action: 'combatAttack' },
          {
            action: 'combatAttack',
            heroName: 'Dorin',
            foe,
            escape: false,
            roll: { feat: { kept }, success: true, degree: 'success' },
            change: { status },
          },
        ),
        'es',
      );
    expect(attack('active')).toBeNull();
    expect(attack('active', 'rune')).toMatchObject({ sign: 'rune' });
    expect(attack('slain', 'rune')).toMatchObject({ sign: 'fallen' });
    expect(attack('slain')?.text).toMatch(/ 2 muere a manos de Dorin$/);
    expect(attack('surrendered')?.text).toMatch(/ 2 se rinde ante Dorin$/);
  });

  it('un enemigo que hiere a un héroe', () => {
    const hit = keyMoment(
      tor(
        { action: 'combatFoeAttack' },
        {
          action: 'combatFoeAttack',
          heroName: 'Lila',
          foe: { ...foe, name: 'Garra Negra', ordinal: 0 },
          roll: { feat: { kept: 9 }, success: true },
          wound: 'severe',
        },
      ),
      'es',
    );
    expect(hit).toEqual({ sign: 'disaster', text: 'Garra Negra hiere a Lila (herida grave)' });
  });

  it('con cualquier suceso da una línea corta o nada', () => {
    const found = ALL.flatMap((event) => [
      keyMoment(event, 'es') ?? [],
      keyMoment(event, 'en') ?? [],
    ]).flat();
    expect(found.length).toBeGreaterThan(10);
    for (const { sign, text } of found) {
      expect(MOMENT_SIGNS).toContain(sign);
      expect(text).not.toMatch(/undefined|null|\.$|^\s*$/);
      expect(text.length).toBeLessThan(220);
    }
  });
});

describe('el texto de un capítulo pulido', () => {
  const text = (value: string) => ({ type: 'text', text: value });

  it('párrafos, cortes e ilustraciones en su sitio; las demás, al final', () => {
    const body = 'Uno.\n\nDos,\nsigue.\n\n[ilustración 2]\n\n* * *\n\nTres.';
    expect(chapterParts(body, 3)).toEqual([
      text('Uno.'),
      text('Dos,\nsigue.'),
      { type: 'picture', index: 1 },
      { type: 'break' },
      text('Tres.'),
      { type: 'picture', index: 0 },
      { type: 'picture', index: 2 },
    ]);
  });

  it('quita las que no existen o se repiten y los cortes que no separan nada', () => {
    const body =
      '***\n\nUno.\n[Illustration 1]\nDos.\n\n[imagen: 1]\n\n[ilustracion 9]\n\n---\n***';
    expect(chapterParts(body, 1)).toEqual([
      text('Uno.'),
      { type: 'picture', index: 0 },
      text('Dos.'),
    ]);
  });

  it('un corchete cualquiera es texto', () => {
    expect(chapterParts('[susurra]', 0)).toEqual([text('[susurra]')]);
  });
});
