/**
 * Puntos de Peligro (docs/02 §2.11, p. 170) y sesión de juego. Un punto salva al PJ cuando la
 * aventura está a punto de acabar; si así se ajustó, se reponen al empezar cada sesión.
 */
import { type SubmitEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Dialog, TextField } from '../components/ui.tsx';
import type { AdventureState } from '../lib/types.ts';

export interface PerilActions {
  onSpend: (note: string) => Promise<unknown>;
  onSession: (op: 'start' | 'end') => void;
}

/** Fila de rombos: llenos los que quedan, vacíos los gastados. */
function PerilGems({ remaining, quantity }: { remaining: number; quantity: number }) {
  const { t } = useTranslation();
  return (
    <span
      role="meter"
      aria-valuemin={0}
      aria-valuemax={quantity}
      aria-valuenow={remaining}
      aria-label={t('peril.meter', { remaining, quantity })}
      className="flex gap-1 text-lg leading-none"
    >
      {Array.from({ length: quantity }, (_, i) => (
        <span key={i} aria-hidden="true" className={i < remaining ? 'text-accent' : 'text-line'}>
          {i < remaining ? '◆' : '◇'}
        </span>
      ))}
    </span>
  );
}

export function PerilPanel({
  state,
  actions,
  pending = false,
}: {
  state: AdventureState;
  actions: PerilActions;
  pending?: boolean;
}) {
  const { t } = useTranslation();
  const [spending, setSpending] = useState(false);
  const [note, setNote] = useState('');
  const peril = state.perilPoints;
  if (!peril) return null;
  const readOnly = state.phase === 'completed';
  const { session } = state;

  const spend = (event: SubmitEvent) => {
    event.preventDefault();
    void actions.onSpend(note.trim()).then(
      () => {
        setSpending(false);
        setNote('');
      },
      () => undefined,
    );
  };

  return (
    <section aria-labelledby="peril-title" className="flex flex-col gap-2">
      <h2 id="peril-title" className="text-xs font-semibold tracking-wide text-muted uppercase">
        {t('peril.title')}
      </h2>
      <div className="flex items-center justify-between gap-2">
        <PerilGems remaining={peril.remaining} quantity={peril.quantity} />
        {!readOnly ? (
          <Button
            size="sm"
            variant="ghost"
            disabled={pending || peril.remaining === 0}
            onClick={() => {
              setSpending(true);
            }}
          >
            {t('peril.spend')}
          </Button>
        ) : null}
      </div>
      <p className="text-sm leading-snug text-muted">
        {peril.remaining === 0 ? t('peril.none') : t('peril.hint')}{' '}
        {peril.replenishEachSession ? t('peril.replenish') : t('peril.noReplenish')}
      </p>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span className={session.active ? 'font-medium' : 'text-muted'}>
          {session.active
            ? t('peril.sessionActive', { number: session.number })
            : t('peril.sessionNone')}
        </span>
        {/* La sesión se puede terminar aunque la aventura ya haya acabado. */}
        {!readOnly || session.active ? (
          <Button
            size="sm"
            variant="ghost"
            disabled={pending}
            title={session.active ? undefined : t('peril.startHint')}
            onClick={() => {
              actions.onSession(session.active ? 'end' : 'start');
            }}
          >
            {session.active ? t('peril.endSession') : t('peril.startSession')}
          </Button>
        ) : null}
      </div>

      <Dialog
        open={spending}
        onClose={() => {
          setSpending(false);
        }}
        title={t('peril.spendTitle')}
      >
        <form onSubmit={spend} className="flex flex-col gap-4">
          <p className="text-sm text-muted">{t('peril.spendExplain')}</p>
          <TextField
            label={t('peril.note')}
            hint={t('peril.noteHint')}
            placeholder={t('peril.notePlaceholder')}
            value={note}
            maxLength={300}
            onChange={(e) => {
              setNote(e.target.value);
            }}
          />
          <Button type="submit" variant="primary" className="self-end" disabled={pending}>
            {t('peril.spendSubmit', {
              count: peril.remaining - 1,
              remaining: peril.remaining - 1,
            })}
          </Button>
        </form>
      </Dialog>
    </section>
  );
}
