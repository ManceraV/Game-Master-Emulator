import { describe, expect, it } from 'vitest';
import { parseNarration, plainNarration, taggedNarration } from '../src/narration.ts';

const SAMPLE =
  '[suave] La puerta cede con un crujido largo… [pausa] Huele a tierra mojada.\n\n[susurro] Nadie la tocó. [pausa larga] [dramático] ¿Qué hacen?';

describe('marcado de la narración', () => {
  it('la tarjeta lo muestra sin marcas y con sus párrafos', () => {
    expect(plainNarration(SAMPLE)).toBe(
      'La puerta cede con un crujido largo… Huele a tierra mojada.\n\nNadie la tocó. ¿Qué hacen?',
    );
  });

  it('quita lo que no es una marca y admite tildes, mayúsculas y el inglés', () => {
    expect(plainNarration('Hola [sic] amigo [PAUSA] [Dramatico] , ¿sí?')).toBe('Hola amigo, ¿sí?');
    expect(taggedNarration('[Dramatico] Hola [whispers] amigo [inventada]', true)).toBe(
      '[dramatically] Hola [whispers] amigo',
    );
  });

  it('ElevenLabs con etiquetas: cada marca a su etiqueta en inglés', () => {
    expect(taggedNarration(SAMPLE, true)).toBe(
      '[softly] La puerta cede con un crujido largo… [pause] Huele a tierra mojada.\n\n[whispers] Nadie la tocó. [long pause] [dramatically] ¿Qué hacen?',
    );
  });

  it('un modelo sin etiquetas recibe pausas <break> y ningún estilo', () => {
    expect(taggedNarration('Uno [pausa larga] dos [susurro] tres', false)).toBe(
      'Uno <break time="1s" /> dos tres',
    );
  });

  it('la voz del navegador: frases con su estilo y las pausas', () => {
    expect(parseNarration(SAMPLE)).toEqual([
      { text: 'La puerta cede con un crujido largo…', style: 'soft', pauseAfterMs: 500 },
      { text: 'Huele a tierra mojada.', style: 'soft', pauseAfterMs: 600 },
      { text: 'Nadie la tocó.', style: 'whisper', pauseAfterMs: 1000 },
      { text: '¿Qué hacen?', style: 'dramatic', pauseAfterMs: 0 },
    ]);
  });

  it('una marca a mitad de frase la parte; [normal] vuelve a la voz de siempre', () => {
    expect(parseNarration('Nadie la [susurro] tocó. [normal] Fin')).toEqual([
      { text: 'Nadie la', style: 'normal', pauseAfterMs: 0 },
      { text: 'tocó.', style: 'whisper', pauseAfterMs: 0 },
      { text: 'Fin', style: 'normal', pauseAfterMs: 0 },
    ]);
  });

  it('una pausa al principio queda como silencio', () => {
    expect(parseNarration('[pausa larga] Hola.')).toEqual([
      { text: '', style: 'normal', pauseAfterMs: 1000 },
      { text: 'Hola.', style: 'normal', pauseAfterMs: 0 },
    ]);
  });
});
