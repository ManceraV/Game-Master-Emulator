import { ILLUSTRATION_STYLES } from '@gme/contracts';
import { describe, expect, it } from 'vitest';
import {
  defaultIllustrationStyle,
  GENRES,
  ILLUSTRATION_STYLE_TEXT,
  illustrationPrompt,
} from '../src/index.ts';

const brief = {
  description: 'Bérit levanta el farol ante la puerta negra.',
  style: 'oil' as const,
  ruleset: 'generic',
  characters: [
    { name: 'Berit Hacha de Plata', concept: 'enana guerrera de barba roja' },
    { name: 'Rook', concept: 'androide' },
    { name: 'Puerta', concept: '' },
  ],
};

describe('encargo de una ilustración', () => {
  it('lleva la escena tal cual y solo a quien se nombra, aunque cambie la tilde', () => {
    const prompt = illustrationPrompt(brief);
    expect(prompt).toContain('Scene: Bérit levanta el farol ante la puerta negra.');
    expect(prompt).toContain('Characters: Berit Hacha de Plata: enana guerrera de barba roja.');
    expect(prompt).not.toContain('Rook');
    expect(prompt).not.toContain('Middle-earth');
    expect(prompt).toContain(ILLUSTRATION_STYLE_TEXT.oil.prompt);
  });

  it('un nombre dentro de otra palabra no cuenta', () => {
    const prompt = illustrationPrompt({
      ...brief,
      description: 'Los Rookies corren.',
    });
    expect(prompt).not.toContain('Characters');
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
