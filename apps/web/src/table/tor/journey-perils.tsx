/**
 * Zonas Peligrosas del camino (docs/07 §5): bosques espesos, pasos de montaña, pantanos… La mesa
 * dice qué hexágonos ocupan y su Peligro; la Compañía se detiene al entrar y no sale hasta vivir
 * tantos sucesos.
 */
import { TOR_MAX_PERIL } from '@gme/engine';
import { type SubmitEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, SelectField, TextField } from '../../components/ui.tsx';
import type { TorCompany } from '../../lib/types.ts';
import type { Journey } from './journey-state.ts';
import { useUpdateJourney } from './journey-ui.tsx';

const RATINGS = Array.from({ length: TOR_MAX_PERIL }, (_, i) => i + 1);

const whole = (text: string, min: number, max: number): number =>
  Math.min(max, Math.max(min, Math.round(Number(text) || min)));

export function PerilsSection({ company, journey }: { company: TorCompany; journey: Journey }) {
  const { t } = useTranslation();
  const update = useUpdateJourney(company);
  const [name, setName] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [rating, setRating] = useState('1');
  const current = journey.perils.map((p) => ({
    name: p.name,
    from: p.from,
    to: p.to,
    rating: p.rating,
  }));
  const start = whole(from, 1, journey.hexes);
  const end = to.trim() === '' ? start : Math.max(start, whole(to, 1, journey.hexes));
  const overlaps = from.trim() !== '' && current.some((p) => start <= p.to && end >= p.from);
  const onSubmit = (event: SubmitEvent) => {
    event.preventDefault();
    if (from.trim() === '' || overlaps) return;
    update.mutate(
      { perils: [...current, { name: name.trim(), from: start, to: end, rating: Number(rating) }] },
      {
        onSuccess: () => {
          setName('');
          setFrom('');
          setTo('');
          setRating('1');
        },
      },
    );
  };
  return (
    <details className="rounded-lg border border-line px-3 py-2">
      <summary className="cursor-pointer text-sm font-medium">
        {t('tor.journey.perils.title')}
        {current.length > 0 ? <span className="text-muted"> · {current.length}</span> : null}
      </summary>
      <p className="mt-2 text-xs text-muted">{t('tor.journey.perils.explain')}</p>
      {journey.perils.length > 0 ? (
        <ul aria-label={t('tor.journey.perils.title')} className="mt-3 flex flex-col gap-2">
          {journey.perils.map((p, i) => {
            const label = p.name || t('tor.journey.perils.unnamed');
            return (
              <li key={p.from} className="flex items-center justify-between gap-2 text-sm">
                <span>
                  <span className="font-medium">{label}</span>{' '}
                  <span className="text-xs text-muted">
                    {t('tor.journey.perils.line', { from: p.from, to: p.to, rating: p.rating })}
                  </span>
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={update.isPending}
                  aria-label={t('tor.journey.perils.remove', { name: label })}
                  onClick={() => {
                    update.mutate({ perils: current.filter((_, j) => j !== i) });
                  }}
                >
                  ✕
                </Button>
              </li>
            );
          })}
        </ul>
      ) : null}
      <form onSubmit={onSubmit} className="mt-3 flex flex-col gap-3">
        <TextField
          label={t('tor.journey.perils.name')}
          placeholder={t('tor.journey.perils.placeholder')}
          value={name}
          maxLength={80}
          autoComplete="off"
          onChange={(e) => {
            setName(e.target.value);
          }}
        />
        <div className="grid grid-cols-3 gap-3">
          <TextField
            label={t('tor.journey.perils.from')}
            type="number"
            inputMode="numeric"
            min={1}
            max={journey.hexes}
            value={from}
            onChange={(e) => {
              setFrom(e.target.value);
            }}
          />
          <TextField
            label={t('tor.journey.perils.to')}
            type="number"
            inputMode="numeric"
            min={1}
            max={journey.hexes}
            value={to}
            onChange={(e) => {
              setTo(e.target.value);
            }}
          />
          <SelectField
            label={t('tor.journey.perils.rating')}
            value={rating}
            onChange={(e) => {
              setRating(e.target.value);
            }}
          >
            {RATINGS.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </SelectField>
        </div>
        {overlaps ? (
          <p role="alert" className="text-sm text-no">
            {t('tor.journey.perils.overlap')}
          </p>
        ) : null}
        <Button
          type="submit"
          className="self-end"
          disabled={from.trim() === '' || overlaps || update.isPending}
        >
          {t('tor.journey.perils.add')}
        </Button>
      </form>
    </details>
  );
}
