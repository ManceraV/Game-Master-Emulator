/**
 * Aventura preparada en la Mesa (docs/02 §2.12): el Disminuidor siempre a la vista, con una
 * calculadora para las cifras del libro, y el diálogo que activa estas reglas en la aventura.
 */
import { parseDiminisher, scaleDown } from '@gme/engine';
import { type SubmitEvent, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PreparedFields } from '../components/prepared-fields.tsx';
import { Button, Dialog } from '../components/ui.tsx';
import type { AdventureState, PreparedAdventure } from '../lib/types.ts';

/** «En el libro 70 → 23». */
function DiminisherCalculator({ factor }: { factor: number }) {
  const { t } = useTranslation();
  const id = useId();
  const [text, setText] = useState('');
  const value = Number(text);
  const valid = text !== '' && Number.isFinite(value) && value >= 0;
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <label htmlFor={id}>{t('prepared.inBook')}</label>
      <input
        id={id}
        type="number"
        inputMode="numeric"
        min={0}
        max={99999}
        value={text}
        placeholder="70"
        onChange={(e) => {
          setText(e.target.value);
        }}
        className="w-20 rounded-lg border border-line bg-bg px-2 py-1 text-sm focus:border-accent focus:outline-none"
      />
      <span aria-hidden="true" className="text-muted">
        →
      </span>
      <output htmlFor={id} className="font-mono text-lg font-semibold" aria-live="polite">
        {valid ? scaleDown(value, factor) : '—'}
      </output>
    </div>
  );
}

export function PreparedPanel({ state, onEdit }: { state: AdventureState; onEdit?: () => void }) {
  const { t } = useTranslation();
  const { enabled, diminisher } = state.ruleSettings.preparedAdventure;
  if (!enabled) return null;
  const factor = parseDiminisher(diminisher);
  return (
    <section aria-labelledby="prepared-title" className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <h2
          id="prepared-title"
          className="text-xs font-semibold tracking-wide text-muted uppercase"
        >
          {t('prepared.title')}
        </h2>
        {onEdit ? (
          <button type="button" className="text-xs text-accent hover:underline" onClick={onEdit}>
            {t('prepared.edit')}
          </button>
        ) : null}
      </div>
      {diminisher ? (
        <>
          <p className="flex items-baseline justify-between gap-2 text-sm">
            <span>{t('prepared.diminisher')}</span>
            <span className="font-display text-2xl font-semibold">{diminisher}</span>
          </p>
          <p className="text-sm leading-snug text-muted">{t('prepared.apply', { diminisher })}</p>
          {factor !== null ? <DiminisherCalculator factor={factor} /> : null}
        </>
      ) : (
        <p className="text-sm leading-snug text-muted">{t('prepared.noDiminisher')}</p>
      )}
    </section>
  );
}

/** Activa o ajusta estas reglas solo para la aventura abierta. */
export function PreparedDialog({
  value,
  onClose,
  onSave,
  pending,
}: {
  value: PreparedAdventure;
  onClose: () => void;
  onSave: (value: PreparedAdventure) => void;
  pending: boolean;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState(value);
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    onSave({
      enabled: draft.enabled,
      diminisher: draft.enabled ? draft.diminisher?.trim() || null : null,
    });
  };
  return (
    <Dialog open onClose={onClose} title={t('prepared.title')}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <PreparedFields value={draft} onChange={setDraft} />
        <p className="text-xs text-muted">{t('prepared.scope')}</p>
        <Button type="submit" variant="primary" className="self-end" disabled={pending}>
          {t('app.save')}
        </Button>
      </form>
    </Dialog>
  );
}
