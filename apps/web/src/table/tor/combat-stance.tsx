/**
 * Posturas de combate: cada opción con una frase llana de lo que supone, y las reglas exactas
 * (las de @gme/content) a un clic para quien las quiera.
 */
import { TOR_STANCES, type TorStance } from '@gme/engine';
import { useTranslation } from 'react-i18next';
import { OptionCard, useTorNames } from '../../tor/ui.tsx';

/** Posturas que existen con estas reglas: Escaramuza solo en Strider Mode. */
export const stancesFor = (strider: boolean): TorStance[] =>
  TOR_STANCES.filter((s) => strider || s !== 'skirmish');

export function StancePicker({
  label,
  value,
  strider,
  disabled = false,
  isBlocked,
  onSelect,
}: {
  label: string;
  value: TorStance;
  strider: boolean;
  disabled?: boolean;
  /** Posturas que este héroe no puede elegir ahora (p. ej. agarrado: solo Adelantada). */
  isBlocked?: (stance: TorStance) => boolean;
  onSelect: (stance: TorStance) => void;
}) {
  const { t } = useTranslation();
  const { name } = useTorNames();
  return (
    <div role="radiogroup" aria-label={label} className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      {stancesFor(strider).map((stance) => (
        <OptionCard
          key={stance}
          selected={value === stance}
          disabled={disabled || (isBlocked?.(stance) ?? false)}
          onSelect={() => {
            onSelect(stance);
          }}
          title={name('stances', stance)}
        >
          {t(`tor.combat.stanceHints.${stance}`)}
        </OptionCard>
      ))}
    </div>
  );
}

/** «¿Qué hace cada postura, con números?»: modificadores y tarea de cada una. */
export function StanceGuide({ strider }: { strider: boolean }) {
  const { t } = useTranslation();
  const { name, description } = useTorNames();
  return (
    <details className="text-sm">
      <summary className="w-fit cursor-pointer text-xs text-muted underline decoration-dotted underline-offset-2 hover:text-ink">
        {t('tor.combat.howStances')}
      </summary>
      <dl className="mt-2 flex flex-col gap-1.5">
        {stancesFor(strider).map((stance) => (
          <div key={stance}>
            <dt className="font-semibold">{name('stances', stance)}</dt>
            <dd className="text-xs text-muted">{description('stances', stance)}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}
