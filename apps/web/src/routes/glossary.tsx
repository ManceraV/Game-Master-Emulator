import { glossary, ruleText } from '@gme/content';
import { useLocation } from '@tanstack/react-router';
import { Fragment, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState, PageTitle, TextField } from '../components/ui.tsx';
import { useLocale } from '../i18n/index.ts';

/** Markdown sencillo (párrafos y listas con "- "), sin HTML: todo se pinta como texto. */
export function SimpleMarkdown({ text }: { text: string }) {
  const blocks = text.split(/\n{2,}/);
  return (
    <>
      {blocks.map((block, i) => {
        const rows = block.split('\n');
        if (rows.every((r) => r.trimStart().startsWith('- '))) {
          return (
            <ul key={i} className="ml-5 list-disc space-y-1">
              {rows.map((r, j) => (
                <li key={j}>{r.trimStart().slice(2)}</li>
              ))}
            </ul>
          );
        }
        return (
          <p key={i}>
            {rows.map((r, j) => (
              <Fragment key={j}>
                {j > 0 ? <br /> : null}
                {r}
              </Fragment>
            ))}
          </p>
        );
      })}
    </>
  );
}

export function GlossaryPage() {
  const { t } = useTranslation();
  const locale = useLocale();
  const { hash } = useLocation();
  const [query, setQuery] = useState('');
  const entries = useMemo(() => glossary(locale), [locale]);
  const visible = entries.filter((e) =>
    `${e.term} ${e.bookTerm} ${e.summary}`.toLowerCase().includes(query.toLowerCase()),
  );

  useEffect(() => {
    if (!hash) return;
    const target = document.getElementById(hash);
    target?.scrollIntoView({ block: 'start' });
    target?.focus();
  }, [hash]);

  return (
    <>
      <PageTitle>{t('glossary.title')}</PageTitle>
      <p className="-mt-4 mb-6 text-muted">{t('glossary.intro')}</p>
      {entries.length === 0 ? (
        <EmptyState title={t('glossary.empty')} />
      ) : (
        <>
          <TextField
            label={t('glossary.search')}
            type="search"
            value={query}
            className="mb-6 max-w-sm"
            onChange={(e) => {
              setQuery(e.target.value);
            }}
          />
          <dl className="flex flex-col gap-4">
            {visible.map((entry) => (
              <div
                key={entry.id}
                id={entry.id}
                tabIndex={-1}
                className="gme-card scroll-mt-24 px-5 py-4 focus:border-accent focus:outline-none"
              >
                <dt className="flex flex-wrap items-baseline gap-x-3">
                  <span className="font-display text-xl font-semibold">{entry.term}</span>
                  <span className="text-sm text-muted">
                    {t('glossary.bookTerm', { term: entry.bookTerm })}
                  </span>
                </dt>
                <dd className="mt-2 flex flex-col gap-2 text-sm leading-relaxed">
                  <p className="font-medium">{entry.summary}</p>
                  <SimpleMarkdown text={entry.body} />
                  {entry.pages.length > 0 ? (
                    <p className="font-mono text-xs text-muted">
                      {t('glossary.pages', { pages: entry.pages.join(', ') })}
                    </p>
                  ) : null}
                  {entry.ruleIds.length > 0 ? (
                    <p className="text-xs text-muted">
                      {t('glossary.rules')}:{' '}
                      {entry.ruleIds.map((id) => ruleText(id, locale).title).join(' · ')}
                    </p>
                  ) : null}
                </dd>
              </div>
            ))}
          </dl>
        </>
      )}
    </>
  );
}
