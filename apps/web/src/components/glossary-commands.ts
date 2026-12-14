import { glossary, type Locale } from '@gme/content';
import type { TFunction } from 'i18next';
import type { Command } from './command-palette.tsx';

/** "Explicar: Factor de Caos" para cada entrada del glosario. */
export function explainCommands(
  t: TFunction,
  locale: Locale,
  go: (entryId: string) => void,
): Command[] {
  return glossary(locale).map((entry) => ({
    id: `explain-${entry.id}`,
    label: t('palette.commands.explain', { term: entry.term }),
    keywords: `${entry.bookTerm} explicar explain`,
    run: () => {
      go(entry.id);
    },
  }));
}
