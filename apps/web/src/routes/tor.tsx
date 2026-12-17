/**
 * Páginas de The One Ring: la Compañía (héroes, Comunidad, Ojo), el creador de héroes (nuevo y
 * editar) y la hoja de un héroe.
 */
import { TOR_HEIR_READY } from '@gme/engine';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getRouteApi, Link, useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { Badge, EmptyState, PageTitle, Spinner } from '../components/ui.tsx';
import { isFinalError } from '../lib/api.ts';
import { useLiveCampaign } from '../lib/live.ts';
import { campaignQuery, keys, torCompanyQuery } from '../lib/queries.ts';
import type { TorCompany, TorHero } from '../lib/types.ts';
import { PortraitAvatar } from '../portraits/portrait.tsx';
import { portraitsQuery } from '../portraits/queries.ts';
import { HeroCreator } from '../tor/hero-creator.tsx';
import { HeroSheet } from '../tor/hero-sheet.tsx';
import { TolkienGlossaryButton } from '../tor/tolkien-glossary.tsx';
import { ConditionBadges, useTorNames } from '../tor/ui.tsx';
import { QueryError } from './query-error.tsx';

const companyRoute = getRouteApi('/authed/shell/campaigns/$campaignId/company');
const newHeroRoute = getRouteApi('/authed/shell/campaigns/$campaignId/heroes/new');
const heroRoute = getRouteApi('/authed/shell/campaigns/$campaignId/heroes/$heroId');
const editHeroRoute = getRouteApi('/authed/shell/campaigns/$campaignId/heroes/$heroId/edit');

const MAX_HEROES = 4;

function useCompany(campaignId: string) {
  const queryClient = useQueryClient();
  const company = useQuery(torCompanyQuery(campaignId));
  const store = (next: TorCompany) => {
    queryClient.setQueryData(keys.torCompany(campaignId), next);
  };
  return { company, store };
}

const linkClass =
  'inline-flex items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium';

function BackToCompany({ campaignId }: { campaignId: string }) {
  const { t } = useTranslation();
  return (
    <Link
      to="/campaigns/$campaignId/company"
      params={{ campaignId }}
      className="mb-4 inline-block text-sm text-muted hover:text-ink"
    >
      ◀ {t('tor.company.title')}
    </Link>
  );
}

function HeroAvatar({ hero }: { hero: TorHero }) {
  const portraits = useQuery(portraitsQuery(hero.campaignId)).data?.portraits;
  const portrait = portraits?.find((p) => p.characterId === hero.id);
  return <PortraitAvatar name={hero.name} portrait={portrait} size="md" />;
}

export function CompanyPage() {
  const { t } = useTranslation();
  const { name } = useTorNames();
  const { campaignId } = companyRoute.useParams();
  const { company } = useCompany(campaignId);
  const campaign = useQuery(campaignQuery(campaignId));
  useLiveCampaign(campaignId);

  if (company.isPending) return <Spinner label={t('app.loading')} />;
  if (!company.data || isFinalError(company.error))
    return <QueryError error={company.error} onRetry={() => void company.refetch()} />;
  const data = company.data;
  const adventureId = campaign.data?.activeAdventureId ?? null;
  const full = data.heroes.length >= MAX_HEROES;

  return (
    <>
      <Link
        to="/campaigns/$campaignId"
        params={{ campaignId }}
        className="mb-4 inline-block text-sm text-muted hover:text-ink"
      >
        ◀ {t('tor.company.backToCampaign')}
      </Link>
      <PageTitle
        actions={
          <>
            <TolkienGlossaryButton size="md" />
            {full ? null : (
              <Link
                to="/campaigns/$campaignId/heroes/new"
                params={{ campaignId }}
                className={`${linkClass} border border-line bg-raised hover:border-accent`}
              >
                {t('tor.company.newHero')}
              </Link>
            )}
            {adventureId && data.heroes.length > 0 ? (
              <Link
                to="/adventures/$adventureId"
                params={{ adventureId }}
                className={`${linkClass} bg-accent text-accent-ink hover:brightness-110`}
              >
                {t('tor.company.toTable')}
              </Link>
            ) : null}
          </>
        }
      >
        {data.name || campaign.data?.title || t('tor.company.title')}
      </PageTitle>
      <p className="-mt-4 mb-6 flex flex-wrap gap-2 text-sm text-muted">
        <span>{t('tor.company.rules', { mode: name('modes', data.mode) })}</span>·
        <span title={t('tor.company.fellowshipHint')}>
          {t('tor.company.fellowship')} {data.fellowship.current}/{data.fellowship.max}
        </span>
        ·
        <span title={t('tor.company.eyeHint')}>
          {t('tor.company.eye')} {data.eye.current}/{data.eye.threshold}
        </span>
      </p>
      {full ? <p className="mb-4 text-sm text-muted">{t('tor.company.full')}</p> : null}
      {data.heroes.length === 0 ? (
        <EmptyState
          title={t('tor.company.empty')}
          action={
            <Link
              to="/campaigns/$campaignId/heroes/new"
              params={{ campaignId }}
              className={`${linkClass} bg-accent text-accent-ink hover:brightness-110`}
            >
              {t('tor.company.newHero')}
            </Link>
          }
        />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {data.heroes.map((hero) => (
            <li key={hero.id} className="gme-card flex flex-col gap-2 px-4 py-3">
              <div className="flex items-center gap-3">
                <HeroAvatar hero={hero} />
                <p className="min-w-0 flex-1 font-display text-xl font-semibold">{hero.name}</p>
                {hero.playerName ? (
                  <Badge>{t('tor.company.player', { name: hero.playerName })}</Badge>
                ) : null}
              </div>
              <p className="text-sm text-muted">
                {name('cultures', hero.build.culture)} · {name('callings', hero.build.calling)}
              </p>
              <p className="text-sm">
                {t('tor.company.endurance')} {hero.state.endurance}/{hero.sheet.maxEndurance} ·{' '}
                {t('tor.company.hope')} {hero.state.hope}/{hero.sheet.maxHope} ·{' '}
                {t('tor.company.shadow')} {hero.state.shadow + hero.state.shadowScars}
              </p>
              <ConditionBadges conditions={hero.conditions} />
              <p className="text-xs text-muted" title={t('tor.company.pointsHint')}>
                {t('tor.company.points', {
                  skill: hero.state.skillPoints,
                  adventure: hero.state.adventurePoints,
                })}
              </p>
              <div className="flex flex-wrap gap-3">
                <Link
                  to="/campaigns/$campaignId/heroes/$heroId"
                  params={{ campaignId, heroId: hero.id }}
                  aria-label={`${t('tor.company.openSheet')}: ${hero.name}`}
                  className="text-sm text-accent underline"
                >
                  {t('tor.company.openSheet')}
                </Link>
                {(hero.advancement.heir?.reserve ?? 0) >= TOR_HEIR_READY ? (
                  <Link
                    to="/campaigns/$campaignId/heroes/new"
                    params={{ campaignId }}
                    search={{ heirOf: hero.id }}
                    className="text-sm text-accent underline"
                  >
                    {t('tor.heir.create')}
                  </Link>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

export function NewHeroPage() {
  const { t } = useTranslation();
  const { campaignId } = newHeroRoute.useParams();
  const { heirOf } = newHeroRoute.useSearch();
  const navigate = useNavigate();
  const { company, store } = useCompany(campaignId);
  if (company.isPending) return <Spinner label={t('app.loading')} />;
  if (!company.data || isFinalError(company.error))
    return <QueryError error={company.error} onRetry={() => void company.refetch()} />;
  const parent = heirOf ? company.data.heroes.find((h) => h.id === heirOf) : undefined;
  if (heirOf && (!parent || (parent.advancement.heir?.reserve ?? 0) < TOR_HEIR_READY)) {
    return (
      <>
        <BackToCompany campaignId={campaignId} />
        <EmptyState title={t('tor.heir.notReady')} />
      </>
    );
  }
  return (
    <>
      <BackToCompany campaignId={campaignId} />
      <PageTitle actions={<TolkienGlossaryButton size="md" />}>
        {parent ? t('tor.heir.title', { name: parent.name }) : t('tor.creator.titleNew')}
      </PageTitle>
      <HeroCreator
        campaignId={campaignId}
        company={company.data}
        heirOf={parent}
        onSaved={(next) => {
          store(next);
          void navigate({ to: '/campaigns/$campaignId/company', params: { campaignId } });
        }}
      />
    </>
  );
}

export function EditHeroPage() {
  const { t } = useTranslation();
  const { campaignId, heroId } = editHeroRoute.useParams();
  const navigate = useNavigate();
  const { company, store } = useCompany(campaignId);
  if (company.isPending) return <Spinner label={t('app.loading')} />;
  if (!company.data || isFinalError(company.error))
    return <QueryError error={company.error} onRetry={() => void company.refetch()} />;
  const hero = company.data.heroes.find((h) => h.id === heroId);
  if (!hero) return <EmptyState title={t('tor.company.empty')} />;
  return (
    <>
      <BackToCompany campaignId={campaignId} />
      <PageTitle actions={<TolkienGlossaryButton size="md" />}>
        {t('tor.creator.titleEdit', { name: hero.name })}
      </PageTitle>
      <HeroCreator
        campaignId={campaignId}
        company={company.data}
        hero={hero}
        onSaved={(next) => {
          store(next);
          void navigate({
            to: '/campaigns/$campaignId/heroes/$heroId',
            params: { campaignId, heroId },
          });
        }}
      />
    </>
  );
}

export function HeroPage() {
  const { t } = useTranslation();
  const { campaignId, heroId } = heroRoute.useParams();
  const navigate = useNavigate();
  const { company, store } = useCompany(campaignId);
  useLiveCampaign(campaignId);
  if (company.isPending) return <Spinner label={t('app.loading')} />;
  if (!company.data || isFinalError(company.error))
    return <QueryError error={company.error} onRetry={() => void company.refetch()} />;
  const hero = company.data.heroes.find((h) => h.id === heroId);
  if (!hero) return <EmptyState title={t('tor.company.empty')} />;
  return (
    <>
      <BackToCompany campaignId={campaignId} />
      <PageTitle actions={<TolkienGlossaryButton size="md" />}>
        {t('tor.sheet.title', { name: hero.name })}
      </PageTitle>
      <HeroSheet
        key={hero.id}
        hero={hero}
        company={company.data}
        onSaved={store}
        onDeleted={(next) => {
          store(next);
          void navigate({ to: '/campaigns/$campaignId/company', params: { campaignId } });
        }}
      />
    </>
  );
}
