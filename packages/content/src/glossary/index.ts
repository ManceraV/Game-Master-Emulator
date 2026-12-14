import type { RuleId } from '@gme/engine';
import type { Locale } from '../locale.ts';
import { GLOSSARY_EN } from './en.ts';
import { GLOSSARY_ES } from './es.ts';
import { GLOSSARY_META, type GlossaryTexts } from './meta.ts';

export { GLOSSARY_META, type GlossaryId } from './meta.ts';

export interface GlossaryEntry {
  id: string;
  /** Término en el idioma de la app ("Factor de Caos"). */
  term: string;
  /** Término del libro, en inglés ("Chaos Factor"). */
  bookTerm: string;
  summary: string;
  /** Explicación larga en Markdown sencillo (párrafos y listas). */
  body: string;
  ruleIds: RuleId[];
  pages: number[];
}

const TEXTS: Readonly<Record<Locale, GlossaryTexts>> = { es: GLOSSARY_ES, en: GLOSSARY_EN };

export function glossary(locale: Locale): GlossaryEntry[] {
  return GLOSSARY_META.map((meta) => ({
    id: meta.id,
    ...TEXTS[locale][meta.id],
    bookTerm: meta.bookTerm,
    ruleIds: [...meta.ruleIds],
    pages: [...meta.pages],
  }));
}
