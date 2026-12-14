import { type ReactNode, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

/**
 * Enlace "¿Qué significa?" que despliega la explicación al lado, sin salir del paso
 * (docs/03 §3.3).
 */
export function Explain({
  title,
  explanation,
  page,
  children,
}: {
  title: string;
  explanation: string;
  page: number | null;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <span className="inline-flex flex-col items-end">
      <button
        type="button"
        className="text-xs text-accent underline decoration-dotted underline-offset-2 hover:decoration-solid"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => {
          setOpen((v) => !v);
        }}
      >
        {t('app.whatDoesItMean')}
      </button>
      {open ? (
        <span
          id={id}
          role="note"
          className="gme-card mt-2 block max-w-sm self-stretch px-3 py-2 text-left text-xs leading-relaxed text-muted"
        >
          <strong className="block text-ink">{title}</strong>
          {explanation || null}
          {page !== null ? (
            <span className="mt-1 block font-mono">{t('app.page', { page })}</span>
          ) : null}
          {children}
        </span>
      ) : null}
    </span>
  );
}
