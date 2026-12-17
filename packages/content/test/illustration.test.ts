import { ILLUSTRATION_STYLES } from '@gme/contracts';
import { describe, expect, it } from 'vitest';
import {
  defaultIllustrationStyle,
  GENRES,
  ILLUSTRATION_STYLE_TEXT,
  illustrationPrompt,
  lookOf,
  namesCharacter,
  portraitPrompt,
} from '../src/index.ts';

const brief = {
  description: 'Bérit levanta el farol ante la puerta negra.',
  style: 'oil' as const,
  ruleset: 'generic',
  characters: [
    { name: 'Berit Hacha de Plata', look: 'enana guerrera de barba roja' },
    { name: 'Rook', look: '' },
  ],
};

describe('quién sale', () => {
  it.each([
    ['Bérit levanta el farol.', 'Berit Hacha de Plata', true],
    ['berit levanta el farol', 'Berit Hacha de Plata', true],
    ['Los Rookies corren.', 'Rook', false],
    ['Al fondo, los bandidos esperan.', 'Los bandidos', true],
    ['Los caballos corren.', 'Los bandidos', false],
    ['El capitán entra.', 'Capitán Vero', false],
    ['Entra Vero con su espada.', 'Capitán Vero', true],
    ['La luna ilumina el claro.', 'Luna', false],
    ['Ahora Luna ilumina el claro.', 'Luna', true],
    ['El Cuervo de la torre', 'el cuervo', true],
    ['Nadie.', '  ', false],
  ])('«%s» con «%s»: %s', (text, name, found) => {
    expect(namesCharacter(text, name)).toBe(found);
  });

  it('el concepto no se repite si el aspecto ya lo dice', () => {
    expect(lookOf('Enana guerrera.', 'Barba roja.\nCota de malla.')).toBe(
      'Enana guerrera. Barba roja. Cota de malla',
    );
    expect(lookOf('enana', 'Una enana de barba roja')).toBe('Una enana de barba roja');
    expect(lookOf('enana', '')).toBe('enana');
    expect(lookOf('', '')).toBe('');
  });
});

describe('encargo de una ilustración', () => {
  it('lleva la escena tal cual y cómo son quienes salen', () => {
    const prompt = illustrationPrompt(brief);
    expect(prompt).toContain('Scene: Bérit levanta el farol ante la puerta negra.');
    expect(prompt).toContain('- Berit Hacha de Plata: enana guerrera de barba roja.');
    expect(prompt).not.toContain('Rook');
    expect(prompt).not.toContain('Middle-earth');
    expect(prompt).not.toContain('Reference images');
    expect(prompt).toContain(ILLUSTRATION_STYLE_TEXT.oil.prompt);
  });

  it('dice de quién es cada retrato adjunto y qué tomar de él', () => {
    const prompt = illustrationPrompt({
      ...brief,
      characters: [
        { name: 'Berit', look: 'enana', portrait: 'Image 1' },
        { name: 'Rook', look: '', portrait: 'Image 2' },
      ],
    });
    expect(prompt).toContain('Image 1 is a portrait of Berit; Image 2 is a portrait of Rook.');
    expect(prompt).toContain('same face');
    expect(prompt).toContain('Everything else is an original design');
  });

  it('un retrato es de una sola persona y no lleva su nombre', () => {
    const prompt = portraitPrompt({ look: 'enana', style: 'ink', ruleset: 'tor-strider' });
    expect(prompt).toContain('Character: enana.');
    expect(prompt).toContain('one figure alone');
    expect(prompt).toContain('Middle-earth');
    expect(prompt).toContain(ILLUSTRATION_STYLE_TEXT.ink.prompt);
    expect(prompt).toContain('No text');
  });

  it('pide diseño propio, sin texto ni desnudos, y sitúa la Tierra Media', () => {
    const prompt = illustrationPrompt({ ...brief, ruleset: 'tor-strider' });
    expect(prompt).toContain('do not copy the look of any film');
    expect(prompt).toContain('No text');
    expect(prompt).toContain('No nudity');
    expect(prompt).toContain('Middle-earth as the books describe it');
  });

  it('cada género y cada estilo tienen lo suyo', () => {
    expect(defaultIllustrationStyle([], 'generic')).toBe('oil');
    expect(defaultIllustrationStyle(['fantasy'], 'tor-strider')).toBe('watercolor');
    expect(defaultIllustrationStyle(['inventado', 'cyberpunk'], 'generic')).toBe('neon');
    for (const genre of GENRES) {
      expect(ILLUSTRATION_STYLES).toContain(defaultIllustrationStyle([genre.id], 'generic'));
    }
    for (const style of ILLUSTRATION_STYLES) {
      expect(ILLUSTRATION_STYLE_TEXT[style].labels.es).not.toBe('');
      expect(ILLUSTRATION_STYLE_TEXT[style].labels.en).not.toBe('');
    }
  });
});
