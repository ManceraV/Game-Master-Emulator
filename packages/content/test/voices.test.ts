import { describe, expect, it } from 'vitest';
import { narrationLines, narrationSpeakers, parseNarration } from '../src/narration.ts';
import { speakerKey, suggestVoice, voiceFor } from '../src/voices.ts';

const SCENE =
  'La puerta cede. [voz: Gandalf] [grito] ¡Atrás! [narrador] El viejo alza el bastón.\n[susurro] Silencio. [voz: guardia] ¿Quién va?\nNadie responde.';

describe('quién habla en una narración', () => {
  it('se reparte por voces; el párrafo siguiente vuelve al narrador', () => {
    expect(narrationLines(SCENE).map((l) => [l.speaker, l.raw.trim()])).toEqual([
      [null, 'La puerta cede.'],
      ['Gandalf', '[grito] ¡Atrás!'],
      [null, 'El viejo alza el bastón.\n[susurro] Silencio.'],
      ['guardia', '¿Quién va?'],
      [null, 'Nadie responde.'],
    ]);
    expect(narrationSpeakers(SCENE)).toEqual(['Gandalf', 'guardia']);
  });

  it('sin marcas de voz, todo es del narrador', () => {
    expect(narrationLines('Llueve.\n\n[pausa] Mucho.')).toEqual([
      { speaker: null, raw: 'Llueve.\n\n[pausa] Mucho.' },
    ]);
    expect(narrationSpeakers('Llueve. «¿Quién va?»')).toEqual([]);
  });

  it('la marca vale en inglés, con nombres largos, y «[voz: narrador]» es el narrador', () => {
    const raw =
      '[voice: Bilbo Baggins of Bag End, the one in the waistcoat] Good morning! [voz: Narrador] Dijo.';
    expect(narrationLines(raw).map((l) => l.speaker)).toEqual([
      'Bilbo Baggins of Bag End, the one in the waistcoat',
      null,
    ]);
  });

  it('una marca sin nada que decir no cuenta', () => {
    expect(narrationLines('[voz: Nadie] [narrador] Hola.')).toEqual([
      { speaker: null, raw: ' Hola.' },
    ]);
  });

  it('el navegador: cada frase sabe quién la dice y el estilo no se contagia', () => {
    expect(parseNarration(SCENE)).toEqual([
      { text: 'La puerta cede.', style: 'normal', pauseAfterMs: 0 },
      { speaker: 'Gandalf', text: '¡Atrás!', style: 'shout', pauseAfterMs: 0 },
      { text: 'El viejo alza el bastón.', style: 'normal', pauseAfterMs: 600 },
      { text: 'Silencio.', style: 'whisper', pauseAfterMs: 0 },
      { speaker: 'guardia', text: '¿Quién va?', style: 'normal', pauseAfterMs: 600 },
      { text: 'Nadie responde.', style: 'normal', pauseAfterMs: 0 },
    ]);
  });
});

describe('qué voz va', () => {
  it('por lo que se dice del personaje, en español o en inglés', () => {
    const voices = (
      [
        ['La Reina Pálida', ''],
        ['Durin', 'enano herrero, gruñón'],
        ['Iorveth', 'anciana sabia de las casas de curación'],
        ['Anciano del molino', ''],
        ['Grik', 'goblin cobarde'],
        ['Smaug', 'dragón de la montaña'],
        ['Guardia de la reina', ''],
        ['Halbarad', 'elfo que busca a su madre'],
        ['Mara', 'old woman with a limp'],
      ] as const
    ).map(([name, description]) => suggestVoice(name, description));
    expect(voices).toEqual([
      'female',
      'deepMale',
      'oldWoman',
      'oldMan',
      'high',
      'creature',
      'male',
      'male',
      'oldWoman',
    ]);
  });

  it('sin más pistas, por el artículo o por cómo acaba un oficio', () => {
    const guess = (name: string, about = '') => suggestVoice(name, about, ['male', 'female']);
    expect(guess('Carretero')).toBe('male');
    expect(guess('Mensajera')).toBe('female');
    expect(guess('El encapuchado')).toBe('male');
    expect(guess('La voz del pozo')).toBe('female');
    expect(guess('Cebadilla', 'el mesonero')).toBe('male');
    // Lo que se dice de alguien pesa más que el artículo.
    expect(guess('La Roca', 'anciano ciego')).toBe('oldMan');
  });

  it('un nombre propio no dice nada: toca la voz menos usada', () => {
    expect(suggestVoice('Andrea', '')).toBe('male');
    expect(suggestVoice('Andrea', '', ['male'])).toBe('female');
    expect(suggestVoice('Reynaldo', '', ['male', 'female'])).toBe('deepMale');
  });

  it('un tipo sin voz propia se suple con el más parecido y, si no hay, con el narrador', () => {
    const narrator = 'narra';
    expect(voiceFor('oldMan', { narrator, deepMale: 'grave', female: 'ella' })).toBe('grave');
    expect(voiceFor('high', { narrator, deepMale: 'grave', female: 'ella' })).toBe('ella');
    expect(voiceFor('female', { narrator, deepMale: 'grave' })).toBe('narra');
  });

  it('los nombres se comparan sin tildes ni mayúsculas', () => {
    expect(speakerKey('  Éowyn  de   Rohan ')).toBe('eowyn de rohan');
  });
});
