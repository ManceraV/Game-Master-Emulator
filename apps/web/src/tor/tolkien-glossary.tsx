/**
 * Glosario de la Tierra Media (docs/07 §Glosario): botón "Glosario" y panel lateral con buscador,
 * filtros por categoría, entradas desplegables y relacionados navegables. Los datos vienen de
 * `@gme/content` (los mismos que la tool MCP `tor_glossary`).
 */
import {
  searchTolkienGlossary,
  TOLKIEN_CATEGORIES,
  TOLKIEN_CATEGORY_NAMES,
  type TolkienCategory,
  type TolkienEntry,
  tolkienEntry,
} from '@gme/content';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, type ButtonProps, cx, Dialog } from '../components/ui.tsx';
import { useLocale } from '../i18n/index.ts';

export function TolkienGlossaryButton({
  size = 'sm',
  className,
  variant,
}: Pick<ButtonProps, 'size' | 'className' | 'variant'>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        size={size}
        variant={variant}
        className={className}
        aria-haspopup="dialog"
        title={t('tolkien.openHint')}
        onClick={() => {
          setOpen(true);
        }}
      >
        <span aria-hidden="true" className="text-accent">
          📜
        </span>
        {t('tolkien.open')}
      </Button>
      <TolkienGlossaryDialog
        open={open}
        onClose={() => {
          setOpen(false);
        }}
      />
    </>
  );
}

export function TolkienGlossaryDialog({
  open,
  onClose,
  entryId,
}: {
  open: boolean;
  onClose: () => void;
  /** Abre el panel con esta entrada desplegada. */
  entryId?: string | null;
}) {
  const { t } = useTranslation();
  return (
    <Dialog open={open} onClose={onClose} title={t('tolkien.title')} placement="side">
      <GlossaryBody entryId={entryId ?? null} />
    </Dialog>
  );
}

/** Contenido del panel; se monta al abrirlo, así que empieza limpio cada vez. */
function GlossaryBody({ entryId }: { entryId: string | null }) {
  const { t } = useTranslation();
  const locale = useLocale();
  const initial = entryId ? tolkienEntry(entryId, locale) : null;
  const [query, setQuery] = useState(initial?.name ?? '');
  const [category, setCategory] = useState<TolkienCategory | null>(null);
  const [openId, setOpenId] = useState<string | null>(initial?.id ?? null);
  const searchId = useId();
  const listRef = useRef<HTMLUListElement>(null);
  // Al saltar a un relacionado, el botón pulsado desaparece: el foco pasa a la entrada destino
  // (si no, se perdería fuera del panel y Escape dejaría de cerrarlo).
  const pendingFocus = useRef<string | null>(null);
  useEffect(() => {
    const id = pendingFocus.current;
    if (!id) return;
    pendingFocus.current = null;
    listRef.current?.querySelector<HTMLElement>(`[data-entry="${id}"]`)?.focus();
  });
  const results = useMemo(
    () => searchTolkienGlossary(query, locale, category ?? undefined),
    [query, locale, category],
  );

  const goTo = (id: string) => {
    const entry = tolkienEntry(id, locale);
    if (!entry) return;
    setCategory(null);
    setQuery(entry.name);
    setOpenId(id);
    pendingFocus.current = id;
  };

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted">{t('tolkien.intro')}</p>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={searchId} className="text-sm font-medium text-ink">
          {t('tolkien.search')}
        </label>
        <input
          id={searchId}
          type="search"
          data-autofocus
          value={query}
          placeholder={t('tolkien.searchPlaceholder')}
          onChange={(e) => {
            setQuery(e.target.value);
          }}
          className="w-full rounded-lg border border-line bg-bg px-3 py-2 text-ink placeholder:text-muted focus:border-accent focus:outline-none"
        />
      </div>
      <div role="group" aria-label={t('tolkien.categories')} className="flex flex-wrap gap-1.5">
        <CategoryChip
          pressed={category === null}
          onClick={() => {
            setCategory(null);
          }}
        >
          {t('tolkien.all')}
        </CategoryChip>
        {TOLKIEN_CATEGORIES.map((id) => (
          <CategoryChip
            key={id}
            pressed={category === id}
            onClick={() => {
              setCategory(category === id ? null : id);
            }}
          >
            {TOLKIEN_CATEGORY_NAMES[locale][id]}
          </CategoryChip>
        ))}
      </div>
      <p aria-live="polite" className="text-xs text-muted">
        {results.length === 0
          ? t('tolkien.empty', { query })
          : t('tolkien.count', { count: results.length })}
      </p>
      <ul ref={listRef} className="flex flex-col gap-2">
        {results.map((entry) => (
          <li key={entry.id}>
            <EntryCard
              entry={entry}
              expanded={openId === entry.id}
              onToggle={() => {
                setOpenId(openId === entry.id ? null : entry.id);
              }}
              onRelated={goTo}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}

function CategoryChip({
  pressed,
  onClick,
  children,
}: {
  pressed: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className="rounded-full border border-line px-3 py-1 text-xs hover:border-accent aria-pressed:border-accent aria-pressed:bg-raised aria-pressed:text-ink"
    >
      {children}
    </button>
  );
}

function EntryCard({
  entry,
  expanded,
  onToggle,
  onRelated,
}: {
  entry: TolkienEntry;
  expanded: boolean;
  onToggle: () => void;
  onRelated: (id: string) => void;
}) {
  const { t } = useTranslation();
  const locale = useLocale();
  const panelId = useId();
  const related = entry.related
    .map((id) => tolkienEntry(id, locale))
    .filter((e): e is TolkienEntry => e !== null);
  return (
    <article
      className={cx(
        'rounded-xl border bg-raised',
        expanded ? 'border-accent' : 'border-line hover:border-accent',
      )}
    >
      <h3>
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={panelId}
          data-entry={entry.id}
          onClick={onToggle}
          className="flex w-full flex-col items-start gap-0.5 rounded-xl px-3 py-2 text-left"
        >
          <span className="flex flex-wrap items-baseline gap-x-2">
            <span className="font-display font-semibold text-ink">{entry.name}</span>
            {entry.originalName !== entry.name ? (
              <span className="text-xs text-muted">
                {t('tolkien.original', { name: entry.originalName })}
              </span>
            ) : null}
          </span>
          <span className="text-sm text-muted">{entry.short}</span>
        </button>
      </h3>
      {expanded ? (
        <div id={panelId} className="flex flex-col gap-2 px-3 pb-3 text-sm text-ink">
          <p className="text-xs tracking-wide text-muted uppercase">
            {TOLKIEN_CATEGORY_NAMES[locale][entry.category]}
          </p>
          <p>{entry.long}</p>
          {entry.inPlay ? (
            <p className="rounded-lg bg-bg px-3 py-2">
              <span className="font-semibold">{t('tolkien.inPlay')}</span> {entry.inPlay}
            </p>
          ) : null}
          {related.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-muted">{t('tolkien.related')}</span>
              {related.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => {
                    onRelated(r.id);
                  }}
                  className="rounded-full border border-line px-2.5 py-0.5 text-xs hover:border-accent"
                >
                  {r.name}
                </button>
              ))}
            </div>
          ) : null}
          {entry.link ? (
            <p className="text-xs text-muted">
              <a
                href={entry.link}
                target="_blank"
                rel="noopener noreferrer"
                className="text-accent underline underline-offset-2 hover:brightness-110"
              >
                {t('tolkien.readMore')}
                <span aria-hidden="true"> ↗</span>
              </a>{' '}
              {t('tolkien.readMoreHint')}
            </p>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}
