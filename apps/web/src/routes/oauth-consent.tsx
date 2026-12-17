/**
 * Consentimiento OAuth del MCP (docs/06-mcp.md). Llega aquí desde `/oauth/authorize` con los
 * parámetros de la petición; la sesión ya está garantizada por la ruta `authed`. La decisión va
 * por JSON (sesión + control de Origin) y la vuelta al cliente se hace con `location.assign`.
 */
import { OAuthAuthorizeParams } from '@gme/contracts';
import { useMutation, useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { Brand } from '../components/app-shell.tsx';
import { useToast } from '../components/toast.tsx';
import { Button, Spinner } from '../components/ui.tsx';
import { api } from '../lib/api.ts';

const route = getRouteApi('/authed/oauth/consent');

/** Solo las claves de la petición OAuth, como cadenas. */
export function validateConsentSearch(search: Record<string, unknown>): Record<string, string> {
  const keys = Object.keys(OAuthAuthorizeParams.shape);
  return Object.fromEntries(
    Object.entries(search)
      .filter(([key, value]) => keys.includes(key) && typeof value === 'string')
      .map(([key, value]) => [key, value as string]),
  );
}

export function OAuthConsentPage() {
  const { t } = useTranslation();
  const toast = useToast();
  const search = route.useSearch();
  const parsed = OAuthAuthorizeParams.safeParse(search);
  const params = parsed.success ? parsed.data : null;

  const info = useQuery({
    queryKey: ['oauthConsent', params],
    queryFn: () => api('oauthConsentInfo', { query: params ?? undefined }),
    enabled: params !== null,
    retry: false,
    staleTime: Infinity,
  });

  const decide = useMutation({
    mutationFn: (decision: 'approve' | 'deny') =>
      api('oauthDecision', { body: { ...(params as NonNullable<typeof params>), decision } }),
    onSuccess: ({ redirectTo }) => {
      window.location.assign(redirectTo);
    },
    onError: toast.fail,
  });

  const invalid = params === null || info.isError;

  return (
    <div className="gme-paper gme-safe-x gme-safe-top gme-safe-bottom flex min-h-dvh flex-col">
      <header className="flex items-center px-6 py-4">
        <Brand />
      </header>
      <main id="main" className="flex flex-1 items-center justify-center px-4 pb-16">
        <div className="gme-card w-full max-w-md px-6 py-8 shadow-xl">
          <h1 className="font-display text-3xl font-semibold">{t('mcp.consentTitle')}</h1>
          {invalid ? (
            <p role="alert" className="mt-4 text-sm text-danger">
              {t('mcp.invalid')}
            </p>
          ) : !info.data ? (
            <div className="mt-6">
              <Spinner label={t('app.loading')} />
            </div>
          ) : (
            <>
              <p className="mt-3 text-lg">
                {t('mcp.consentLead', { client: info.data.clientName })}
              </p>
              <p className="mt-4 text-sm font-medium">{t('mcp.consentWhat')}</p>
              <ul className="mt-2 flex list-disc flex-col gap-1.5 pl-5 text-sm">
                <li>{t('mcp.canRead')}</li>
                <li>{t('mcp.canPlay')}</li>
              </ul>
              <p className="mt-4 text-sm text-muted">{t('mcp.cannot')}</p>
              <p className="mt-2 text-sm text-muted">
                {t('mcp.returnTo', { host: info.data.redirectHost })}
              </p>
              <div className="mt-6 flex justify-end gap-2">
                <Button
                  variant="ghost"
                  disabled={decide.isPending}
                  onClick={() => {
                    decide.mutate('deny');
                  }}
                >
                  {t('mcp.deny')}
                </Button>
                <Button
                  variant="primary"
                  disabled={decide.isPending}
                  onClick={() => {
                    decide.mutate('approve');
                  }}
                >
                  {decide.isPending ? t('mcp.redirecting') : t('mcp.approve')}
                </Button>
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
