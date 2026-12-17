/**
 * Ajustes → Versión: qué versión tiene esta pantalla y si el servidor ya sirve una más nueva
 * (`health.build` es la compilación que se descargaría al recargar).
 */
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useLocale } from '../i18n/index.ts';
import { api } from '../lib/api.ts';
import { APP_BUILD, type AppBuild } from '../lib/build.ts';
import { formatDate } from '../lib/format.ts';
import { keys } from '../lib/queries.ts';
import { Button } from './ui.tsx';

export function AppVersion({
  build = APP_BUILD,
  reload = () => {
    window.location.reload();
  },
}: {
  build?: AppBuild;
  reload?: () => void;
}) {
  const { t } = useTranslation();
  const locale = useLocale();
  const health = useQuery({
    queryKey: keys.health,
    queryFn: () => api('health'),
    staleTime: 0,
    refetchOnWindowFocus: true,
  });
  const server = health.data;
  const same = server?.build === build.id;
  const outdated = server?.build != null && !same;
  // Si la web no supo su commit al compilar, es el del servidor cuando ambas son la misma compilación.
  const commit = build.commit ?? (same ? (server.commit ?? null) : null);
  const builtAt = Number.isNaN(Date.parse(build.id)) ? null : build.id;

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm">
        <span className="font-mono">{commit ?? t('settings.version.dev')}</span>
        {builtAt ? (
          <span className="text-muted">
            {' · '}
            {t('settings.version.builtAt', { date: formatDate(builtAt, locale) })}
          </span>
        ) : null}
      </p>
      {outdated ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-accent/40 bg-accent/10 px-3 py-2"
        >
          <p className="text-sm">{t('settings.version.outdated')}</p>
          <Button size="sm" variant="primary" onClick={reload}>
            {t('settings.version.reload')}
          </Button>
        </div>
      ) : same ? (
        <p className="text-sm text-muted">{t('settings.version.latest')}</p>
      ) : null}
    </div>
  );
}
