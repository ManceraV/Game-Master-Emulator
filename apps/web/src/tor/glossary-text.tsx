/**
 * Texto con los nombres de la Tierra Media enlazados al glosario (docs/07 §Glosario): subrayado
 * punteado, una ficha emergente (Popover API nativa: se cierra con Escape o al pulsar fuera) con la
 * frase corta y "Ver en el glosario", que abre el panel en esa entrada. La ficha se monta en
 * `document.body` para no mezclar su texto con el de la tarjeta.
 */
import { findTolkienTerms, type TolkienMatch, tolkienEntry } from '@gme/content';
import { type ReactNode, useId, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { useLocale } from '../i18n/index.ts';
import { TolkienGlossaryDialog } from './tolkien-glossary.tsx';

/** Entrada del glosario de cada cultura jugable. */
const CULTURE_ENTRY: Readonly<Record<string, string>> = {
  bardings: 'bardings',
  'dwarves-of-durins-folk': 'durins-folk',
  'elves-of-lindon': 'elves-of-lindon',
  'hobbits-of-the-shire': 'hobbits',
  'men-of-bree': 'men-of-bree',
  'rangers-of-the-north': 'rangers-of-the-north',
};

/** "¿Quiénes son los Bardianos? Ver en el glosario", bajo la elección de cultura. */
export function CultureInGlossary({ culture, name }: { culture: string; name: string }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const entryId = CULTURE_ENTRY[culture];
  if (!entryId) return null;
  return (
    <p className="flex flex-wrap items-center gap-2 text-sm text-muted">
      {t('tolkien.cultureHint', { name })}
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => {
          setOpen(true);
        }}
        className="rounded-lg border border-line bg-raised px-2.5 py-1 text-xs font-medium text-ink hover:border-accent"
      >
        <span aria-hidden="true">📜 </span>
        {t('tolkien.seeInGlossary')}
      </button>
      <TolkienGlossaryDialog
        open={open}
        entryId={entryId}
        onClose={() => {
          setOpen(false);
        }}
      />
    </p>
  );
}

export function GlossaryText({ text }: { text: string }) {
  const matches = useMemo(() => findTolkienTerms(text), [text]);
  const [entryId, setEntryId] = useState<string | null>(null);
  if (matches.length === 0) return <>{text}</>;

  const parts: ReactNode[] = [];
  let pos = 0;
  for (const match of matches) {
    if (match.start > pos) parts.push(text.slice(pos, match.start));
    parts.push(<GlossaryTerm key={match.start} match={match} onOpen={setEntryId} />);
    pos = match.end;
  }
  if (pos < text.length) parts.push(text.slice(pos));

  return (
    <>
      {parts}
      <TolkienGlossaryDialog
        open={entryId !== null}
        entryId={entryId}
        onClose={() => {
          setEntryId(null);
        }}
      />
    </>
  );
}

function GlossaryTerm({ match, onOpen }: { match: TolkienMatch; onOpen: (id: string) => void }) {
  const { t } = useTranslation();
  const locale = useLocale();
  const popoverId = useId();
  const entry = tolkienEntry(match.id, locale);
  if (!entry) return <>{match.text}</>;
  return (
    <>
      <button
        type="button"
        popoverTarget={popoverId}
        title={t('tolkien.termHint', { name: entry.name })}
        className="cursor-help underline decoration-accent decoration-dotted underline-offset-4 hover:text-accent"
      >
        {match.text}
      </button>
      {createPortal(
        <div
          id={popoverId}
          popover="auto"
          role="dialog"
          aria-label={entry.name}
          className="m-auto w-[min(22rem,calc(100vw-2rem))] rounded-xl border border-line bg-surface p-4 text-left font-sans text-sm text-ink shadow-2xl backdrop:bg-black/30"
        >
          <span className="block font-display text-base font-semibold">
            {entry.name}
            {entry.originalName !== entry.name ? (
              <span className="ml-2 text-xs font-normal text-muted">
                {t('tolkien.original', { name: entry.originalName })}
              </span>
            ) : null}
          </span>
          <span className="mt-1 block leading-relaxed">{entry.short}</span>
          <button
            type="button"
            popoverTarget={popoverId}
            popoverTargetAction="hide"
            onClick={() => {
              onOpen(entry.id);
            }}
            className="mt-3 rounded-lg border border-line bg-raised px-2.5 py-1 text-xs font-medium hover:border-accent"
          >
            {t('tolkien.seeInGlossary')}
          </button>
        </div>,
        document.body,
      )}
    </>
  );
}
