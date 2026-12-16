/** Álbum de la campaña (D26): todas sus ilustraciones, por aventura, la más reciente primero. */
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { EmptyState, Spinner } from '../components/ui.tsx';
import { isFinalError } from '../lib/api.ts';
import { adventuresQuery, sessionQuery } from '../lib/queries.ts';
import type { Campaign } from '../lib/types.ts';
import { QueryError } from '../routes/query-error.tsx';
import { IllustrationCard } from './illustration-card.tsx';
import { albumQuery } from './queries.ts';

export function AlbumTab({ campaign }: { campaign: Campaign }) {
  const { t } = useTranslation();
  const album = useQuery(albumQuery(campaign.id));
  const adventures = useQuery(adventuresQuery(campaign.id));
  const me = useQuery(sessionQuery).data;

  if (album.isPending || adventures.isPending) return <Spinner label={t('app.loading')} />;
  if (!album.data || isFinalError(album.error)) return <QueryError error={album.error} />;
  const groups = [...(adventures.data?.adventures ?? [])]
    .reverse()
    .map((adventure) => ({
      adventure,
      illustrations: album.data.illustrations.filter((i) => i.adventureId === adventure.id),
    }))
    .filter((g) => g.illustrations.length > 0);

  if (groups.length === 0) {
    return (
      <EmptyState title={t('illustrations.albumEmpty')}>
        {t('illustrations.albumEmptyHint')}
      </EmptyState>
    );
  }
  return (
    <div className="flex flex-col gap-8">
      {groups.map(({ adventure, illustrations }) => (
        <section key={adventure.id}>
          <h2 className="mb-3 flex flex-wrap items-baseline gap-x-3 font-display text-xl font-semibold">
            {adventure.title}
            <Link
              to="/adventures/$adventureId/journal"
              params={{ adventureId: adventure.id }}
              className="font-sans text-sm font-normal text-muted underline decoration-dotted underline-offset-2 hover:text-ink"
            >
              {t('illustrations.seeJournal')}
            </Link>
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {illustrations.map((illustration) => (
              <IllustrationCard
                key={illustration.id}
                illustration={illustration}
                canEdit={campaign.role === 'owner' || illustration.authorId === me?.id}
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
