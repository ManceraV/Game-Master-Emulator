import { label } from '@gme/content';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DeleteCampaignDialog, useArchiveCampaign } from '../campaign/campaign-actions.tsx';
import { ActionsMenu, Badge, Checkbox, EmptyState, PageTitle, Spinner } from '../components/ui.tsx';
import { useLocale } from '../i18n/index.ts';
import { formatDate } from '../lib/format.ts';
import { campaignsQuery } from '../lib/queries.ts';
import type { CampaignSummary } from '../lib/types.ts';
import { QueryError } from './query-error.tsx';

const linkButton =
  'inline-flex items-center justify-center rounded-lg px-3.5 py-2 text-sm font-medium transition-colors';

function CampaignCard({ campaign }: { campaign: CampaignSummary }) {
  const { t } = useTranslation();
  const locale = useLocale();
  const archive = useArchiveCampaign(campaign);
  const [deleting, setDeleting] = useState(false);
  const isOwner = campaign.role === 'owner';
  return (
    <li className="gme-card flex flex-col gap-3 px-5 py-4">
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-display text-xl font-semibold">{campaign.title}</h3>
        <div className="flex shrink-0 items-center gap-1">
          <Badge>{label('campaignKind', campaign.kind, locale)}</Badge>
          {isOwner ? (
            <ActionsMenu
              label={t('campaignActions.menu', { title: campaign.title })}
              actions={[
                {
                  label:
                    campaign.archivedAt === null
                      ? t('campaign.danger.archive')
                      : t('campaign.danger.unarchive'),
                  run: () => {
                    archive.mutate();
                  },
                },
                {
                  label: t('campaign.danger.delete'),
                  danger: true,
                  run: () => {
                    setDeleting(true);
                  },
                },
              ]}
            />
          ) : null}
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {campaign.genres.map((genre) => (
          <Badge key={genre}>{genre}</Badge>
        ))}
        {campaign.archivedAt ? <Badge className="border-accent">{t('home.archived')}</Badge> : null}
        {campaign.role !== 'owner' ? (
          <Badge className="border-accent text-ink">
            {t('sharing.sharedBy', { name: campaign.ownerName })}
          </Badge>
        ) : campaign.memberCount > 1 ? (
          <Badge className="border-accent text-ink">
            {t('sharing.sharedWith', { count: campaign.memberCount })}
          </Badge>
        ) : null}
      </div>
      <p className="text-xs text-muted">
        {t('home.adventures', { count: campaign.adventureCount })} ·{' '}
        {t('home.updated', { date: formatDate(campaign.updatedAt, locale) })}
      </p>
      <div className="mt-auto flex flex-wrap gap-2">
        {campaign.activeAdventureId ? (
          <Link
            to="/adventures/$adventureId"
            params={{ adventureId: campaign.activeAdventureId }}
            className={`${linkButton} bg-accent text-accent-ink hover:brightness-110`}
          >
            {t('home.continue')}
          </Link>
        ) : null}
        <Link
          to="/campaigns/$campaignId"
          params={{ campaignId: campaign.id }}
          className={`${linkButton} border border-line bg-raised hover:border-accent`}
        >
          {t('home.open')}
        </Link>
      </div>
      {isOwner ? (
        <DeleteCampaignDialog
          campaign={campaign}
          open={deleting}
          onClose={() => {
            setDeleting(false);
          }}
        />
      ) : null}
    </li>
  );
}

/** Agrupa por sistema de rol, en orden alfabético. */
export function groupBySystem(
  campaigns: readonly CampaignSummary[],
): [string, CampaignSummary[]][] {
  const groups = new Map<string, CampaignSummary[]>();
  for (const campaign of campaigns) {
    const list = groups.get(campaign.rpgSystem) ?? [];
    list.push(campaign);
    groups.set(campaign.rpgSystem, list);
  }
  return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b));
}

export function HomePage() {
  const { t } = useTranslation();
  const query = useQuery(campaignsQuery);
  const [showArchived, setShowArchived] = useState(false);

  const newCampaign = (
    <Link
      to="/campaigns/new"
      className={`${linkButton} bg-accent text-accent-ink hover:brightness-110`}
    >
      {t('home.newCampaign')}
    </Link>
  );

  if (query.isPending) return <Spinner label={t('app.loading')} />;
  if (query.isError) return <QueryError error={query.error} onRetry={() => void query.refetch()} />;

  const all = query.data.campaigns;
  const visible = all.filter((c) => showArchived || c.archivedAt === null);
  const hasArchived = all.some((c) => c.archivedAt !== null);

  return (
    <>
      <PageTitle actions={newCampaign}>{t('home.title')}</PageTitle>
      {hasArchived ? (
        <Checkbox
          className="mb-6"
          label={t('home.showArchived')}
          checked={showArchived}
          onChange={(e) => {
            setShowArchived(e.target.checked);
          }}
        />
      ) : null}
      {visible.length === 0 ? (
        <EmptyState title={t('home.emptyTitle')} action={newCampaign}>
          {t('home.emptyBody')}
        </EmptyState>
      ) : (
        <div className="flex flex-col gap-10">
          {groupBySystem(visible).map(([system, campaigns]) => (
            <section key={system} aria-labelledby={`system-${system}`}>
              <h2
                id={`system-${system}`}
                className="mb-3 text-sm font-semibold tracking-wide text-muted uppercase"
              >
                {system}
              </h2>
              <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {campaigns.map((campaign) => (
                  <CampaignCard key={campaign.id} campaign={campaign} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
