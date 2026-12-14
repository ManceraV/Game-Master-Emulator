/**
 * "Compañeros de mesa" (D14): invitar con un enlace, ver quién juega, expulsar o abandonar.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useToast } from '../components/toast.tsx';
import { Badge, Button, Dialog, Spinner } from '../components/ui.tsx';
import { useLocale } from '../i18n/index.ts';
import { api, type Response as ApiResponse } from '../lib/api.ts';
import { formatDate } from '../lib/format.ts';
import { keys } from '../lib/queries.ts';
import type { Campaign } from '../lib/types.ts';
import { QueryError } from '../routes/query-error.tsx';
import { inviteUrl, membersQuery } from './sharing.tsx';

type Members = ApiResponse<'listMembers'>;
type Member = Members['members'][number];

function InviteBox({ campaignId, invites }: { campaignId: string; invites: Members['invites'] }) {
  const { t } = useTranslation();
  const locale = useLocale();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [link, setLink] = useState<string | null>(null);

  const refresh = () => queryClient.invalidateQueries({ queryKey: keys.members(campaignId) });

  const create = useMutation({
    mutationFn: () => api('createInvite', { params: { campaignId } }),
    onSuccess: async (invite) => {
      setLink(inviteUrl(invite.token));
      await refresh();
    },
    onError: toast.fail,
  });

  const revoke = useMutation({
    mutationFn: (inviteId: string) => api('revokeInvite', { params: { campaignId, inviteId } }),
    onSuccess: async () => {
      setLink(null);
      toast.notify(t('sharing.revoked'));
      await refresh();
    },
    onError: toast.fail,
  });

  const copy = async () => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      toast.notify(t('sharing.copied'));
    } catch {
      // Sin permiso de portapapeles: el enlace queda seleccionable en pantalla.
    }
  };

  return (
    <section className="gme-card flex flex-col gap-3 px-5 py-4" aria-labelledby="invite-title">
      <h3 id="invite-title" className="font-display text-lg font-semibold">
        {t('sharing.inviteTitle')}
      </h3>
      <p className="text-sm text-muted">{t('sharing.inviteHint')}</p>
      {link ? (
        <div className="flex flex-col gap-2">
          <label className="text-sm font-medium" htmlFor="invite-link">
            {t('sharing.linkLabel')}
          </label>
          <div className="flex flex-wrap gap-2">
            <input
              id="invite-link"
              readOnly
              value={link}
              onFocus={(e) => {
                e.target.select();
              }}
              className="min-w-0 flex-1 rounded-lg border border-line bg-bg px-3 py-2 font-mono text-xs"
            />
            <Button variant="primary" onClick={() => void copy()}>
              {t('sharing.copy')}
            </Button>
          </div>
          <p className="text-xs text-muted">{t('sharing.linkOnce')}</p>
        </div>
      ) : (
        <Button
          variant="primary"
          className="self-start"
          disabled={create.isPending}
          onClick={() => {
            create.mutate();
          }}
        >
          {t('sharing.createLink')}
        </Button>
      )}
      {invites.length > 0 ? (
        <div className="flex flex-col gap-1 border-t border-line pt-3">
          <p className="text-xs font-semibold tracking-wide text-muted uppercase">
            {t('sharing.activeLinks')}
          </p>
          <ul className="flex flex-col gap-1">
            {invites.map((invite) => (
              <li key={invite.id} className="flex flex-wrap items-center gap-2 text-sm">
                <span className="text-muted">
                  {t('sharing.linkStatus', {
                    uses: String(invite.uses),
                    max: String(invite.maxUses),
                    date: formatDate(invite.expiresAt, locale),
                  })}
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  className="ml-auto"
                  disabled={revoke.isPending}
                  onClick={() => {
                    revoke.mutate(invite.id);
                  }}
                >
                  {t('sharing.revoke')}
                </Button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

function MemberRow({
  member,
  canRemove,
  onRemove,
}: {
  member: Member;
  canRemove: boolean;
  onRemove: (member: Member) => void;
}) {
  const { t } = useTranslation();
  return (
    <li className="flex flex-wrap items-center gap-3 py-2">
      <span
        aria-hidden="true"
        className="flex size-8 items-center justify-center rounded-full border border-line bg-raised font-semibold uppercase"
      >
        {member.displayName.trim().charAt(0) || '?'}
      </span>
      <span className="font-medium">
        {member.displayName}
        {member.you ? <span className="text-muted"> {t('sharing.you')}</span> : null}
      </span>
      <Badge className={member.role === 'owner' ? 'border-accent text-ink' : ''}>
        {t(`sharing.roles.${member.role}`)}
      </Badge>
      {canRemove ? (
        <Button
          size="sm"
          variant="ghost"
          className="ml-auto"
          onClick={() => {
            onRemove(member);
          }}
        >
          {t('sharing.remove')}
        </Button>
      ) : null}
    </li>
  );
}

export function MembersPanel({ campaign }: { campaign: Campaign }) {
  const { t } = useTranslation();
  const toast = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const query = useQuery(membersQuery(campaign.id));
  const [removing, setRemoving] = useState<Member | null>(null);
  const [leaving, setLeaving] = useState(false);

  const remove = useMutation({
    mutationFn: (userId: string) =>
      api('removeMember', { params: { campaignId: campaign.id, userId } }),
    onSuccess: async () => {
      setRemoving(null);
      await queryClient.invalidateQueries({ queryKey: keys.members(campaign.id) });
      await queryClient.invalidateQueries({ queryKey: keys.campaign(campaign.id) });
    },
    onError: toast.fail,
  });

  const leave = useMutation({
    mutationFn: () => api('leaveCampaign', { params: { campaignId: campaign.id } }),
    onSuccess: async () => {
      queryClient.removeQueries({ queryKey: keys.campaign(campaign.id) });
      await queryClient.invalidateQueries({ queryKey: keys.campaigns });
      toast.notify(t('sharing.left', { title: campaign.title }));
      await navigate({ to: '/' });
    },
    onError: toast.fail,
  });

  if (query.isPending) return <Spinner label={t('app.loading')} />;
  if (query.isError) return <QueryError error={query.error} onRetry={() => void query.refetch()} />;
  const { members, invites, yourRole } = query.data;
  const isOwner = yourRole === 'owner';

  return (
    <div className="flex flex-col gap-6">
      <p className="max-w-2xl text-sm text-muted">{t('sharing.intro')}</p>
      {isOwner ? <InviteBox campaignId={campaign.id} invites={invites} /> : null}

      <section className="gme-card px-5 py-4" aria-labelledby="members-title">
        <h3 id="members-title" className="font-display text-lg font-semibold">
          {t('sharing.membersTitle', { count: members.length })}
        </h3>
        <ul className="divide-y divide-line">
          {members.map((member) => (
            <MemberRow
              key={member.userId}
              member={member}
              canRemove={isOwner && !member.you}
              onRemove={setRemoving}
            />
          ))}
        </ul>
        {members.length === 1 && isOwner ? (
          <p className="pt-2 text-sm text-muted">{t('sharing.alone')}</p>
        ) : null}
        {!isOwner ? (
          <div className="flex flex-wrap items-center gap-3 border-t border-line pt-3">
            <p className="text-sm text-muted">{t('sharing.playerCan')}</p>
            <Button
              variant="danger"
              size="sm"
              className="ml-auto"
              onClick={() => {
                setLeaving(true);
              }}
            >
              {t('sharing.leave')}
            </Button>
          </div>
        ) : null}
      </section>

      <Dialog
        open={removing !== null}
        onClose={() => {
          setRemoving(null);
        }}
        title={t('sharing.removeTitle', { name: removing?.displayName ?? '' })}
        footer={
          <Button
            variant="danger"
            disabled={remove.isPending}
            onClick={() => {
              if (removing) remove.mutate(removing.userId);
            }}
          >
            {t('sharing.remove')}
          </Button>
        }
      >
        <p className="text-sm text-muted">{t('sharing.removeHint')}</p>
      </Dialog>

      <Dialog
        open={leaving}
        onClose={() => {
          setLeaving(false);
        }}
        title={t('sharing.leaveTitle', { title: campaign.title })}
        footer={
          <Button
            variant="danger"
            disabled={leave.isPending}
            onClick={() => {
              leave.mutate();
            }}
          >
            {t('sharing.leave')}
          </Button>
        }
      >
        <p className="text-sm text-muted">{t('sharing.leaveHint')}</p>
      </Dialog>
    </div>
  );
}
