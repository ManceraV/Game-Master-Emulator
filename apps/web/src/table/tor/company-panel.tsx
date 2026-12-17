/**
 * Panel de la Compañía en la Mesa: cada héroe con Aguante, Esperanza, Sombra y condiciones; la
 * Comunidad (con +/−), la Conciencia del Ojo y el umbral de Caza.
 */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { useToast } from '../../components/toast.tsx';
import { Button, cx } from '../../components/ui.tsx';
import { api } from '../../lib/api.ts';
import { keys } from '../../lib/queries.ts';
import type { TorCompany } from '../../lib/types.ts';
import { PortraitButton } from '../../portraits/portrait.tsx';
import { ConditionBadges, useTorNames } from '../../tor/ui.tsx';
import { SongList } from './fellowship-panel.tsx';

export function Bar({
  label,
  value,
  max,
  tone,
}: {
  label: string;
  value: number;
  max: number;
  tone: 'accent' | 'yes' | 'no';
}) {
  const percent = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  return (
    <div className="flex flex-col gap-0.5">
      <div className="flex justify-between text-xs">
        <span className="text-muted">{label}</span>
        <span className="font-mono">
          {value}/{max}
        </span>
      </div>
      <div
        role="meter"
        aria-label={`${label}: ${String(value)} / ${String(max)}`}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={value}
        className="h-1.5 overflow-hidden rounded-full bg-raised"
      >
        <div
          className={cx(
            'h-full rounded-full',
            tone === 'yes' ? 'bg-yes' : tone === 'no' ? 'bg-no' : 'bg-accent',
          )}
          style={{ width: `${String(percent)}%` }}
        />
      </div>
    </div>
  );
}

export function CompanyPanel({ company }: { company: TorCompany }) {
  const { t } = useTranslation();
  const { name } = useTorNames();
  const toast = useToast();
  const queryClient = useQueryClient();
  const update = useMutation({
    mutationFn: (fellowship: number) =>
      api('updateTorCompany', {
        params: { campaignId: company.campaignId },
        body: { fellowship },
      }),
    onSuccess: (next) => {
      queryClient.setQueryData(keys.torCompany(company.campaignId), next);
    },
    onError: toast.fail,
  });
  const { current, max } = company.fellowship;

  return (
    <section aria-labelledby="company-title" className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="company-title" className="text-xs font-semibold tracking-wide text-muted uppercase">
          {t('tor.company.title')}
        </h2>
        <Link
          to="/campaigns/$campaignId/company"
          params={{ campaignId: company.campaignId }}
          className="text-xs text-accent underline"
        >
          {t('tor.company.manage')}
        </Link>
      </div>
      <ul className="flex flex-col gap-2">
        {company.heroes.map((hero) => (
          <li key={hero.id} className="rounded-lg border border-line px-3 py-2">
            <div className="flex items-center gap-2">
              <PortraitButton
                campaignId={company.campaignId}
                character={{
                  id: hero.id,
                  name: hero.name,
                  hint: `${name('cultures', hero.build.culture)}, ${name('callings', hero.build.calling)}`,
                }}
              />
              <Link
                to="/campaigns/$campaignId/heroes/$heroId"
                params={{ campaignId: company.campaignId, heroId: hero.id }}
                className="min-w-0 flex-1 truncate font-semibold hover:underline"
              >
                {hero.name}
              </Link>
              {hero.playerName ? (
                <span className="truncate text-xs text-muted">{hero.playerName}</span>
              ) : null}
            </div>
            <div className="mt-1 flex flex-col gap-1">
              <Bar
                label={t('tor.company.endurance')}
                value={hero.state.endurance}
                max={hero.sheet.maxEndurance}
                tone="yes"
              />
              <Bar
                label={t('tor.company.hope')}
                value={hero.state.hope}
                max={hero.sheet.maxHope}
                tone="accent"
              />
              <p className="text-xs">
                <span className="text-muted">{t('tor.company.shadow')}</span>{' '}
                <span className="font-mono">{hero.state.shadow + hero.state.shadowScars}</span>
              </p>
              <ConditionBadges conditions={hero.conditions} />
              {hero.state.skillPoints + hero.state.adventurePoints > 0 ? (
                <p className="text-xs text-muted" title={t('tor.company.pointsHint')}>
                  {t('tor.company.points', {
                    skill: hero.state.skillPoints,
                    adventure: hero.state.adventurePoints,
                  })}
                </p>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
      <div
        className="flex items-center justify-between gap-2"
        title={t('tor.company.fellowshipHint')}
      >
        <span className="text-sm">{t('tor.company.fellowship')}</span>
        <span className="flex items-center gap-1">
          <Button
            size="sm"
            variant="ghost"
            aria-label={t('tor.company.fellowshipDown')}
            disabled={current <= 0 || update.isPending}
            onClick={() => {
              update.mutate(current - 1);
            }}
          >
            −
          </Button>
          <output className="font-mono text-sm">
            {current}/{max}
          </output>
          <Button
            size="sm"
            variant="ghost"
            aria-label={t('tor.company.fellowshipUp')}
            disabled={current >= max || update.isPending}
            onClick={() => {
              update.mutate(current + 1);
            }}
          >
            +
          </Button>
        </span>
      </div>
      <div title={t('tor.company.eyeHint')}>
        <Bar
          label={t('tor.company.eye')}
          value={company.eye.current}
          max={company.eye.threshold}
          tone="no"
        />
        <p className="mt-0.5 text-xs text-muted">
          {t('tor.company.region')}: {name('regions', company.region)} · {t('tor.company.hunt')}{' '}
          {company.eye.threshold}
        </p>
      </div>
      <SongList company={company} compact />
    </section>
  );
}
