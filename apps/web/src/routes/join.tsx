/**
 * `/join/<token>` (D14): quien recibe un enlace de invitación ve a qué campaña le invitan y se une
 * con su propia cuenta. Sin sesión, el router le manda antes al login (con `?next=` de vuelta aquí).
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getRouteApi, Link, useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { useToast } from '../components/toast.tsx';
import { Button, EmptyState, Spinner } from '../components/ui.tsx';
import { api, isApiClientError } from '../lib/api.ts';
import { keys } from '../lib/queries.ts';

const route = getRouteApi('/authed/shell/join/$token');

const linkButton =
  'inline-flex items-center justify-center rounded-lg px-3.5 py-2 text-sm font-medium transition-colors';

export function JoinPage() {
  const { t } = useTranslation();
  const toast = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { token } = route.useParams();

  const preview = useQuery({
    queryKey: ['invite', token],
    queryFn: () => api('previewInvite', { body: { token } }),
    retry: false,
    staleTime: Infinity,
  });

  const join = useMutation({
    mutationFn: () => api('acceptInvite', { body: { token } }),
    onSuccess: async ({ campaignId }) => {
      await queryClient.invalidateQueries({ queryKey: keys.campaigns });
      toast.notify(t('sharing.joined'));
      await navigate({ to: '/campaigns/$campaignId', params: { campaignId } });
    },
    onError: toast.fail,
  });

  if (preview.isPending) return <Spinner label={t('app.loading')} />;
  if (preview.isError) {
    const invalid =
      isApiClientError(preview.error) &&
      (preview.error.status === 404 || preview.error.status === 400);
    return (
      <EmptyState
        title={invalid ? t('sharing.invalidTitle') : t('sharing.errorTitle')}
        action={
          <Link to="/" className={`${linkButton} border border-line bg-raised hover:border-accent`}>
            {t('app.goHome')}
          </Link>
        }
      >
        {invalid ? t('sharing.invalidBody') : preview.error.message}
      </EmptyState>
    );
  }

  const invite = preview.data;
  return (
    <div className="mx-auto flex max-w-xl flex-col gap-5 py-6">
      <section className="gme-card flex flex-col gap-4 px-6 py-6" aria-labelledby="join-title">
        <p className="text-sm text-muted">{t('sharing.invitedBy', { name: invite.invitedBy })}</p>
        <h1 id="join-title" className="font-display text-3xl font-semibold tracking-tight">
          «{invite.campaignTitle}»
        </h1>
        <p className="text-sm text-muted">{invite.rpgSystem}</p>
        {invite.alreadyMember ? (
          <>
            <p>{t('sharing.alreadyMember')}</p>
            <Link
              to="/campaigns/$campaignId"
              params={{ campaignId: invite.campaignId }}
              className={`${linkButton} self-start bg-accent text-accent-ink hover:brightness-110`}
            >
              {t('sharing.openCampaign')}
            </Link>
          </>
        ) : (
          <>
            <ul className="flex list-disc flex-col gap-1 pl-5 text-sm">
              <li>{t('sharing.joinWhat1')}</li>
              <li>{t('sharing.joinWhat2')}</li>
              <li>{t('sharing.joinWhat3')}</li>
            </ul>
            <Button
              variant="primary"
              className="self-start"
              disabled={join.isPending}
              onClick={() => {
                join.mutate();
              }}
            >
              {t('sharing.join')}
            </Button>
          </>
        )}
      </section>
    </div>
  );
}
