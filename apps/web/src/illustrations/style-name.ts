import { ILLUSTRATION_STYLE_TEXT, type Locale } from '@gme/content';
import type { IllustrationStyle } from '@gme/contracts';

export const styleName = (style: IllustrationStyle, locale: Locale): string =>
  ILLUSTRATION_STYLE_TEXT[style].labels[locale];
