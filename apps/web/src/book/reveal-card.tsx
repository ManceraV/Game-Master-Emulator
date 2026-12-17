/**
 * Lo que la mesa ya descubrió de una aventura de la biblioteca (D35): una escena, una pista, lo que
 * salió en una tabla, algo que se les entregó o a quién se enfrentan. Va en el feed de la Mesa y en
 * el diario. Es una copia: se queda aunque la aventura se borre de la biblioteca.
 */
import { useTranslation } from 'react-i18next';
import { Badge, cx } from '../components/ui.tsx';
import type { BookReveal } from '../lib/types.ts';

const MARKS: Readonly<Record<BookReveal['kind'], string>> = {
  scene: '❦',
  clue: '✧',
  table: '⚂',
  handout: '✉',
  combat: '⚔',
};

export function RevealCard({ reveal, compact = false }: { reveal: BookReveal; compact?: boolean }) {
  const { t } = useTranslation();
  return (
    <article
      className={cx(
        'gme-card border-l-4 border-l-accent px-4 py-3',
        compact ? 'text-sm' : 'text-[0.95rem]',
      )}
      aria-label={`${t(`book.kinds.${reveal.kind}`)}: ${reveal.title}`}
    >
      <header className="mb-1 flex flex-wrap items-center gap-2">
        <span aria-hidden="true" className="text-accent">
          {MARKS[reveal.kind]}
        </span>
        <span className="text-xs tracking-wide text-muted uppercase">
          {t(`book.kinds.${reveal.kind}`)}
        </span>
        <h3 className="font-display font-semibold">{reveal.title}</h3>
        {reveal.result ? (
          <Badge className={reveal.result === 'failure' ? 'border-danger' : 'border-accent'}>
            {t(`book.result.${reveal.result}`)}
          </Badge>
        ) : null}
      </header>
      {reveal.text ? (
        <p className="whitespace-pre-line">{reveal.text}</p>
      ) : reveal.result === 'failure' ? (
        <p className="text-muted">{t('book.nothingFound')}</p>
      ) : null}
      {reveal.illustrationId ? (
        <p className="mt-1 text-xs text-muted">{t('book.withImage')}</p>
      ) : null}
    </article>
  );
}
