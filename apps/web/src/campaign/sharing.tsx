/**
 * Mesa compartida (D14): consultas de miembros, el ritmo de refresco de la Mesa y la línea de
 * autoría ("Ana preguntó", "Claude (vía Ana)") que se ve cuando la campaña tiene más de una persona.
 */
import { queryOptions, useQuery } from '@tanstack/react-query';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { api } from '../lib/api.ts';
import { useLiveCampaign } from '../lib/live.ts';
import { BACKUP_REFETCH_MS, keys, LIVE_REFETCH_MS, SHARED_REFETCH_MS } from '../lib/queries.ts';
import type { OracleEvent } from '../lib/types.ts';

/** Quién está en la campaña; sin canal en vivo se revisa cada 15 s para notar a quien se une. */
export const membersQuery = (campaignId: string) =>
  queryOptions({
    queryKey: keys.members(campaignId),
    queryFn: () => api('listMembers', { params: { campaignId } }),
    refetchInterval: 15_000,
  });

/** El enlace que se comparte: la página `/join/<token>` de esta misma web. */
export const inviteUrl = (token: string, origin = window.location.origin) =>
  `${origin}/join/${token}`;

/**
 * ¿La Mesa es compartida?, y cada cuánto se vuelve a pedir. Con el canal en vivo (D23) los cambios
 * llegan solos y basta un sondeo lento de respaldo. Sin él, con más de un miembro todo se refresca
 * cada 2,5 s; si no, solo la aventura y el feed, algo más despacio.
 */
export function useTableSharing(campaignId: string | undefined) {
  const connected = useLiveCampaign(campaignId);
  const query = useQuery({
    ...membersQuery(campaignId ?? ''),
    enabled: campaignId !== undefined,
    ...(connected && { refetchInterval: BACKUP_REFETCH_MS }),
  });
  const members = query.data?.members ?? [];
  const shared = members.length > 1;
  const polling = shared ? SHARED_REFETCH_MS : LIVE_REFETCH_MS;
  return {
    shared,
    members,
    /** Intervalo para aventura y feed. */
    live: connected ? BACKUP_REFETCH_MS : polling,
    /** Intervalo para diario y listas de la campaña (sin mesa compartida, no se sondean). */
    liveExtra: connected ? BACKUP_REFETCH_MS : shared ? SHARED_REFETCH_MS : (false as const),
  };
}

const ASKS = new Set<OracleEvent['kind']>(['fateQuestion', 'npcBehavior', 'npcStatistic']);

/** Texto de autoría de un evento: "Ana preguntó", "Jugada de Claude (vía Ana)". */
export function actorText(
  event: Pick<OracleEvent, 'kind' | 'actorType' | 'actorName'>,
  t: TFunction,
): string {
  const name = event.actorName ?? t('sharing.someone');
  const who = event.actorType === 'mcpClient' ? t('sharing.claudeVia', { name }) : name;
  return ASKS.has(event.kind) ? t('sharing.asked', { who }) : t('sharing.played', { who });
}

function Initial({ name, claude = false }: { name: string; claude?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className="flex size-5 shrink-0 items-center justify-center rounded-full border border-line bg-raised text-[0.65rem] font-semibold text-ink uppercase"
    >
      {claude ? '✦' : name.trim().charAt(0) || '?'}
    </span>
  );
}

/** Línea sobre cada tarjeta de la Mesa: quién hizo la jugada. */
export function ActorLine({ event }: { event: OracleEvent }) {
  const { t } = useTranslation();
  return (
    <p className="mb-1 flex items-center gap-1.5 text-xs text-muted" data-testid="actor-line">
      <Initial name={event.actorName ?? '?'} claude={event.actorType === 'mcpClient'} />
      {actorText(event, t)}
    </p>
  );
}

/** Lo mismo para una nota del diario. */
export function AuthorLine({ name }: { name: string | null | undefined }) {
  const { t } = useTranslation();
  const who = name ?? t('sharing.someone');
  return (
    <p className="mb-1 flex items-center gap-1.5 text-xs text-muted" data-testid="actor-line">
      <Initial name={who} />
      {t('sharing.wrote', { who })}
    </p>
  );
}
