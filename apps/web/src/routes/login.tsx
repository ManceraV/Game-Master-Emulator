import { oauthStartPath } from '@gme/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getRouteApi, useNavigate } from '@tanstack/react-router';
import { type SubmitEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Brand } from '../components/app-shell.tsx';
import { ThemeToggle } from '../components/theme-toggle.tsx';
import { useToast } from '../components/toast.tsx';
import { Button, TextField } from '../components/ui.tsx';
import { api, isApiClientError } from '../lib/api.ts';
import { authConfigQuery, keys } from '../lib/queries.ts';
import type { User } from '../lib/types.ts';

const route = getRouteApi('/login');

const PROVIDER_STYLE = {
  google: { icon: 'G', className: 'bg-white text-[#1f1f1f] hover:bg-[#f2f2f2] border-[#dadce0]' },
  discord: {
    icon: '◉',
    className: 'bg-[#5865f2] text-white hover:bg-[#4752c4] border-transparent',
  },
} as const;

/** Códigos de `?error=` que manda el servidor tras un OAuth fallido. */
const OAUTH_ERRORS = ['denied', 'expired', 'state', 'provider', 'unavailable', 'invalid'] as const;
type OAuthErrorKey = (typeof OAUTH_ERRORS)[number] | 'default';

export function LoginPage() {
  const { t } = useTranslation();
  const { error, next } = route.useSearch();
  const config = useQuery(authConfigQuery);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const toast = useToast();
  const [name, setName] = useState('Dev');
  const [codeName, setCodeName] = useState('');
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState<string | null>(null);

  const afterLogin = async (user: User) => {
    queryClient.setQueryData(keys.session, user);
    // `next` puede ser una ruta del servidor (autorización OAuth del MCP): navegación completa.
    if (next) window.location.assign(next);
    else await navigate({ to: '/' });
  };

  const devLogin = useMutation({
    mutationFn: () => api('devLogin', { body: { name } }),
    onSuccess: ({ user }) => afterLogin(user),
    onError: toast.fail,
  });

  const codeLogin = useMutation({
    mutationFn: () => api('accessCodeLogin', { body: { code, name: codeName } }),
    onSuccess: ({ user }) => afterLogin(user),
    onError: (e) => {
      if (isApiClientError(e) && e.status === 401) setCodeError(t('login.codeWrong'));
      else toast.fail(e);
    },
  });

  const errorKey: OAuthErrorKey = OAUTH_ERRORS.find((k) => k === error) ?? 'default';

  const onDevSubmit = (event: SubmitEvent) => {
    event.preventDefault();
    devLogin.mutate();
  };
  const onCodeSubmit = (event: SubmitEvent) => {
    event.preventDefault();
    codeLogin.mutate();
  };

  const hasProviders = (config.data?.providers.length ?? 0) > 0;

  return (
    <div className="gme-paper gme-safe-x gme-safe-top gme-safe-bottom flex min-h-dvh flex-col">
      <header className="flex items-center justify-between px-6 py-4">
        <Brand />
        <ThemeToggle />
      </header>
      <main id="main" className="flex flex-1 items-center justify-center px-4 pb-16">
        <div className="gme-card w-full max-w-sm px-6 py-8 shadow-xl">
          <h1 className="font-display text-3xl font-semibold">{t('login.title')}</h1>
          <p className="mt-2 text-sm text-muted">{t('login.subtitle')}</p>
          {next?.startsWith('/join/') ? (
            <p className="mt-3 rounded-lg border border-accent px-3 py-2 text-sm">
              {t('sharing.loginToJoin')}
            </p>
          ) : null}

          {error ? (
            <p
              role="alert"
              className="mt-4 rounded-lg border border-danger px-3 py-2 text-sm text-danger"
            >
              {t(`login.oauthErrors.${errorKey}`)}
            </p>
          ) : null}

          <div className="mt-6 flex flex-col gap-3">
            {config.data?.providers.map((provider) => (
              <a
                key={provider}
                href={oauthStartPath(provider, next)}
                className={`flex items-center justify-center gap-3 rounded-lg border px-4 py-3 font-medium transition-colors ${PROVIDER_STYLE[provider].className}`}
              >
                <span aria-hidden="true" className="font-bold">
                  {PROVIDER_STYLE[provider].icon}
                </span>
                {t(`login.${provider}`)}
              </a>
            ))}
            {config.data && !hasProviders && !config.data.devLogin && !config.data.accessCode ? (
              <p className="text-sm text-muted">{t('login.noProviders')}</p>
            ) : null}
          </div>

          {config.data?.accessCode ? (
            <form
              onSubmit={onCodeSubmit}
              className={`flex flex-col gap-3 ${hasProviders ? 'mt-6 border-t border-line pt-6' : 'mt-2'}`}
            >
              <p className="text-xs font-semibold tracking-wide text-muted uppercase">
                {t('login.codeTitle')}
              </p>
              <TextField
                label={t('login.codeName')}
                value={codeName}
                maxLength={80}
                autoComplete="nickname"
                onChange={(e) => {
                  setCodeName(e.target.value);
                }}
              />
              <TextField
                label={t('login.codeLabel')}
                type="password"
                value={code}
                maxLength={200}
                autoComplete="current-password"
                hint={t('login.codeHint')}
                error={codeError ?? undefined}
                onChange={(e) => {
                  setCode(e.target.value);
                  setCodeError(null);
                }}
              />
              <Button
                type="submit"
                disabled={codeLogin.isPending || !codeName.trim() || code.length < 12}
              >
                {t('login.codeSubmit')}
              </Button>
            </form>
          ) : null}

          {config.data?.devLogin ? (
            <form
              onSubmit={onDevSubmit}
              className="mt-6 flex flex-col gap-3 border-t border-line pt-6"
            >
              <p className="text-xs font-semibold tracking-wide text-muted uppercase">
                {t('login.devTitle')}
              </p>
              <TextField
                label={t('login.devName')}
                value={name}
                maxLength={80}
                onChange={(e) => {
                  setName(e.target.value);
                }}
              />
              <Button
                type="submit"
                variant="secondary"
                disabled={devLogin.isPending || !name.trim()}
              >
                {t('login.devSubmit')}
              </Button>
            </form>
          ) : null}

          <p className="mt-6 text-xs text-muted">{t('login.privacy')}</p>
        </div>
      </main>
    </div>
  );
}
