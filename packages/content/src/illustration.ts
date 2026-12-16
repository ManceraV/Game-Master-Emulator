/**
 * Lo que se le pide al servicio de imágenes (D26, docs/10): la escena que describe la mesa, un
 * estilo propio y los personajes que se nombran. El encargo va en inglés, que es lo que mejor
 * entienden todos los servicios; la escena, tal cual la escribió quien la pide.
 */
import type { IllustrationStyle } from '@gme/contracts';
import type { Locale } from './locale.ts';

interface StyleText {
  labels: Record<Locale, string>;
  prompt: string;
}

/** Técnicas, no artistas: nada de «al estilo de» alguien. */
export const ILLUSTRATION_STYLE_TEXT: Readonly<Record<IllustrationStyle, StyleText>> = {
  watercolor: {
    labels: { es: 'Acuarela', en: 'Watercolour' },
    prompt:
      'loose watercolour and ink on textured paper, soft natural light, muted earthy colours, visible washes',
  },
  oil: {
    labels: { es: 'Óleo', en: 'Oil painting' },
    prompt:
      'classical oil painting on canvas, visible brushwork, dramatic light and deep shadows, rich colours',
  },
  ink: {
    labels: { es: 'Tinta', en: 'Ink drawing' },
    prompt:
      'black ink drawing with fine cross-hatching on off-white paper, strong contrast, a single muted red accent',
  },
  engraving: {
    labels: { es: 'Grabado antiguo', en: 'Old engraving' },
    prompt: 'antique wood engraving, dense parallel lines, sepia ink on aged paper',
  },
  storybook: {
    labels: { es: 'Cuento ilustrado', en: 'Storybook' },
    prompt: 'storybook gouache illustration, warm and detailed, soft rounded shapes, cosy light',
  },
  comic: {
    labels: { es: 'Cómic', en: 'Comic' },
    prompt:
      'single comic book panel, bold inked outlines, flat expressive colours, dynamic angle, no speech bubbles',
  },
  cinematic: {
    labels: { es: 'Cinematográfico', en: 'Cinematic' },
    prompt:
      'cinematic digital painting, realistic textures, atmospheric light, shallow depth of field, wide-lens composition',
  },
  noir: {
    labels: { es: 'Cine negro', en: 'Noir' },
    prompt:
      'high-contrast black and white, hard shadows, light through blinds, smoke and wet streets',
  },
  neon: {
    labels: { es: 'Neón', en: 'Neon' },
    prompt: 'futuristic illustration lit by neon, magenta and cyan glow, reflections, light haze',
  },
};

const STYLE_BY_GENRE: Readonly<Record<string, IllustrationStyle>> = {
  fantasy: 'oil',
  sciFi: 'cinematic',
  horror: 'ink',
  noir: 'noir',
  postApocalyptic: 'cinematic',
  superhero: 'comic',
  modern: 'cinematic',
  historical: 'engraving',
  mystery: 'ink',
  western: 'oil',
  cyberpunk: 'neon',
  pirates: 'oil',
};

/** Estilo de partida: en la Tierra Media, acuarela; en el resto, el que va con el género. */
export function defaultIllustrationStyle(
  genres: readonly string[],
  ruleset: string,
): IllustrationStyle {
  if (ruleset === 'tor-strider') return 'watercolor';
  return genres.map((g) => STYLE_BY_GENRE[g]).find((s) => s !== undefined) ?? 'oil';
}

const plain = (text: string): string =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('es');

/** ¿Se nombra a alguien? Vale el nombre entero o el de pila, como palabra suelta. */
function mentions(text: string, name: string): boolean {
  const first = name.trim().split(/\s+/)[0] ?? '';
  return [name.trim(), ...(first.length >= 3 ? [first] : [])].some((n) => {
    if (!n) return false;
    const escaped = plain(n).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'u').test(plain(text));
  });
}

export interface IllustrationBrief {
  description: string;
  style: IllustrationStyle;
  ruleset: string;
  /** Personajes de la mesa, con su concepto («enana guerrera»): se añaden los que se nombran. */
  characters: readonly { name: string; concept: string }[];
}

export function illustrationPrompt(brief: IllustrationBrief): string {
  const cast = brief.characters
    .filter((c) => c.concept.trim() && mentions(brief.description, c.name))
    .map((c) => `${c.name.trim()}: ${c.concept.trim()}`);
  return [
    'Illustration of one key moment in a tabletop role-playing story.',
    `Scene: ${brief.description.trim()}`,
    ...(cast.length > 0 ? [`Characters: ${cast.join('; ')}.`] : []),
    ...(brief.ruleset === 'tor-strider'
      ? [
          'Setting: Middle-earth as the books describe it, late Third Age, sparsely inhabited and wild.',
        ]
      : []),
    `Style: ${ILLUSTRATION_STYLE_TEXT[brief.style].prompt}.`,
    'Original character and creature designs: do not copy the look of any film, series, video game, published artwork or real person.',
    'No text, letters, logos, borders or watermarks. No nudity or explicit gore.',
  ].join('\n');
}
