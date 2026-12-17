/**
 * Lo que se le pide al servicio de imágenes (docs/10): la escena que describe la mesa, un estilo
 * propio y los personajes que salen (D26), o el retrato de uno (D29). El encargo va en inglés, que es
 * lo que mejor entienden todos los servicios; lo que escribió quien la pide, tal cual.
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

const bare = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '');
const plain = (text: string): string => bare(text).toLocaleLowerCase('es');

/** Palabras con las que empieza un nombre y que por sí solas no dicen de quién se habla. */
const NOT_A_NAME = new Set(
  (
    'el la los las lo un una unos unas the a an of de del don dona senor senora sir lady lord dama ' +
    'capitan capitana captain rey reina king queen principe princesa prince princess duque duquesa ' +
    'conde condesa baron baronesa maestro maestra master maester doctor doctora dr dra san santa ' +
    'hermano hermana brother sister padre madre father mother tio tia uncle aunt viejo vieja old ' +
    'joven young gran great mago bruja wizard witch'
  ).split(' '),
);

/** Aparece como palabra suelta, no dentro de otra. */
function hasWord(text: string, word: string): boolean {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'u').test(text);
}

/**
 * ¿Se nombra a alguien? Vale el nombre entero, o el de pila si se escribe con mayúscula: «Luna abre
 * la puerta», no «la luna». Si todo el texto va en minúsculas, no se exige.
 */
export function namesCharacter(text: string, name: string): boolean {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return false;
  if (words.length > 1 && hasWord(plain(text), plain(name.trim()))) return true;
  const short =
    words.length === 1
      ? words[0]
      : words.find((w) => /^\p{Lu}/u.test(w) && !NOT_A_NAME.has(plain(w).replace(/\W/g, '')));
  if (!short || (words.length > 1 && short.length < 3)) return false;
  const anyCase = text === text.toLocaleLowerCase('es') || !/^\p{Lu}/u.test(short);
  return anyCase ? hasWord(plain(text), plain(short)) : hasWord(bare(text), bare(short));
}

const NO_COPIES =
  'do not copy the look of any film, series, video game, published artwork or real person.';
const NO_EXTRAS = 'No text, letters, logos, borders or watermarks. No nudity or explicit gore.';

const setting = (ruleset: string): string[] =>
  ruleset === 'tor-strider'
    ? [
        'Setting: Middle-earth as the books describe it, late Third Age, sparsely inhabited and wild.',
      ]
    : [];

/** Cómo es alguien, en una línea: su concepto (si no se repite) y su aspecto, sin punto final. */
export function lookOf(concept: string, description: string): string {
  const tidy = (text: string) => text.replace(/\s+/g, ' ').trim().replace(/\.+$/, '');
  const how = tidy(description);
  const what = plain(how).includes(plain(tidy(concept))) ? '' : tidy(concept);
  return [what, how].filter(Boolean).join('. ');
}

export interface IllustrationBrief {
  description: string;
  style: IllustrationStyle;
  ruleset: string;
  /** Quiénes salen y cómo son. */
  characters: readonly {
    name: string;
    look: string;
    /** Cómo llama el servicio a la imagen adjunta con su retrato («image 1»). */
    portrait?: string | undefined;
  }[];
}

export function illustrationPrompt(brief: IllustrationBrief): string {
  const described = brief.characters.filter((c) => c.look);
  const portrayed = brief.characters.flatMap((c) =>
    c.portrait ? [`${c.portrait} is a portrait of ${c.name.trim()}`] : [],
  );
  return [
    'Illustration of one key moment in a tabletop role-playing story.',
    `Scene: ${brief.description.trim()}`,
    ...(described.length > 0
      ? ['Characters:', ...described.map((c) => `- ${c.name.trim()}: ${c.look}.`)]
      : []),
    ...(portrayed.length > 0
      ? [
          `Reference images: ${portrayed.join('; ')}. Draw each of them as the same individual: same face, hair, build, skin and clothing. Take nothing else from the references: not their framing, pose, background, lighting or painting technique.`,
        ]
      : []),
    ...setting(brief.ruleset),
    `Style: ${ILLUSTRATION_STYLE_TEXT[brief.style].prompt}.`,
    `${portrayed.length > 0 ? 'Everything else is an original design' : 'Original character and creature designs'}: ${NO_COPIES}`,
    NO_EXTRAS,
  ].join('\n');
}

export interface PortraitBrief {
  look: string;
  style: IllustrationStyle;
  ruleset: string;
}

/** Sin el nombre: no aporta nada al dibujo y algunos servicios lo escriben encima. */
export function portraitPrompt(brief: PortraitBrief): string {
  return [
    'Portrait of a single character from a tabletop role-playing story, to be used later as a reference so the character is recognisable.',
    `Character: ${brief.look}.`,
    'Composition: one figure alone, from the waist up, three-quarter view, whole head inside the frame, face clearly lit and unobstructed, calm expression, plain soft background with no scenery.',
    ...setting(brief.ruleset),
    `Style: ${ILLUSTRATION_STYLE_TEXT[brief.style].prompt}.`,
    `Original character design: ${NO_COPIES}`,
    NO_EXTRAS,
  ].join('\n');
}
