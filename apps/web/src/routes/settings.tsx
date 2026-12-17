import type { Locale } from '@gme/content';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { type SubmitEvent, type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppVersion } from '../components/app-version.tsx';
import { ThemeToggle } from '../components/theme-toggle.tsx';
import { useToast } from '../components/toast.tsx';
import {
  Badge,
  Button,
  Dialog,
  PageTitle,
  SelectField,
  Spinner,
  TextField,
} from '../components/ui.tsx';
import { setLocale, useLocale } from '../i18n/index.ts';
import {
  EFFECTS_SETTINGS,
  type EffectsSetting,
  setAmbienceSetting,
  setEffectsSetting,
  setFxSetting,
  useAmbience3d,
  useEffects3d,
  useSpecialFx,
} from '../three/effects.ts';
import { api } from '../lib/api.ts';
import { describeUserAgent, formatDate } from '../lib/format.ts';
import { keys, sessionQuery, sessionsQuery } from '../lib/queries.ts';
import { forgetHere } from '../push/device.ts';
import { PhoneSettings } from '../push/phone-settings.tsx';
import { SoundField } from '../sound/sound-field.tsx';

function Section({ title, id, children }: { title: string; id?: string; children: ReactNode }) {
  return (
    <section id={id} className="gme-card flex scroll-mt-20 flex-col gap-4 px-5 py-5">
      <h2 className="font-display text-xl font-semibold">{title}</h2>
      {children}
    </section>
  );
}

/** Apps MCP (Claude) con permiso para jugar en nombre del usuario (docs/06-mcp.md). */
function ConnectedApps() {
  const { t } = useTranslation();
  const locale = useLocale();
  const toast = useToast();
  const queryClient = useQueryClient();
  const apps = useQuery({
    queryKey: keys.connectedApps,
    queryFn: () => api('listConnectedApps'),
  });
  const revoke = useMutation({
    mutationFn: (grantId: string) => api('revokeConnectedApp', { params: { grantId } }),
    onSuccess: async () => {
      toast.notify(t('mcp.revoked'));
      await queryClient.invalidateQueries({ queryKey: keys.connectedApps });
    },
    onError: toast.fail,
  });
  const mcpUrl = `${window.location.origin}/mcp`;
  return (
    <Section title={t('mcp.appsTitle')}>
      <p className="text-sm text-muted">{t('mcp.appsHint')}</p>
      {!apps.data ? (
        <Spinner label={t('app.loading')} />
      ) : apps.data.apps.length === 0 ? (
        <p className="text-sm break-words">{t('mcp.appsEmpty', { url: mcpUrl })}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-line">
          {apps.data.apps.map((app) => (
            <li key={app.id} className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{app.clientName}</p>
                <p className="text-xs text-muted">
                  {t('mcp.connectedOn', {
                    date: formatDate(app.createdAt, locale),
                    last: formatDate(app.lastUsedAt, locale),
                  })}
                </p>
              </div>
              <Button
                size="sm"
                disabled={revoke.isPending}
                onClick={() => {
                  revoke.mutate(app.id);
                }}
              >
                {t('mcp.revoke')}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

/** Una preferencia de efectos 3D (docs/09): Automático, Siempre o Nunca, y qué pasa con ella. */
function EffectsSelect({
  label,
  setting,
  onChange,
  status,
  testId,
}: {
  label: string;
  setting: EffectsSetting;
  onChange: (setting: EffectsSetting) => void;
  status: string;
  testId: string;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-1">
      <SelectField
        label={label}
        value={setting}
        onChange={(e) => {
          const value = e.target.value;
          if ((EFFECTS_SETTINGS as readonly string[]).includes(value)) {
            onChange(value as EffectsSetting);
          }
        }}
      >
        {EFFECTS_SETTINGS.map((option) => (
          <option key={option} value={option}>
            {t(`settings.effectsOptions.${option}`)}
          </option>
        ))}
      </SelectField>
      <p className="text-sm text-muted" data-testid={testId}>
        {status}
      </p>
    </div>
  );
}

/**
 * Dados, combate y viajes en 3D: cada tirada rueda en una bandeja;
 * en TOR, luchan miniaturas y la Compañía recorre una maqueta.
 */
function EffectsField() {
  const { t } = useTranslation();
  const effects = useEffects3d();
  const status = effects.unsupported
    ? t('settings.effectsUnsupported')
    : effects.setting === 'auto' && !effects.active
      ? t('settings.effectsReduced')
      : t('settings.effectsHint');
  return (
    <EffectsSelect
      label={t('settings.effects')}
      setting={effects.setting}
      onChange={setEffectsSetting}
      status={status}
      testId="effects-status"
    />
  );
}

/** Ambiente de mesa: la vela y la niebla detrás de la Mesa. */
function AmbienceField() {
  const { t } = useTranslation();
  const ambience = useAmbience3d();
  const status = ambience.unsupported
    ? t('settings.effectsUnsupported')
    : ambience.setting === 'auto' && !ambience.active
      ? ambience.software
        ? t('settings.ambienceSoftware')
        : t('settings.ambienceReduced')
      : t('settings.ambienceHint');
  return (
    <EffectsSelect
      label={t('settings.ambience')}
      setting={ambience.setting}
      onChange={setAmbienceSetting}
      status={status}
      testId="ambience-status"
    />
  );
}

/** Efectos especiales: lo que pasa en pantalla con un resultado o con las palabras del GM. */
function FxField() {
  const { t } = useTranslation();
  const fx = useSpecialFx();
  return (
    <EffectsSelect
      label={t('settings.fx')}
      setting={fx.setting}
      onChange={setFxSetting}
      status={fx.setting === 'auto' && !fx.active ? t('settings.fxReduced') : t('settings.fxHint')}
      testId="fx-status"
    />
  );
}

export function SettingsPage() {
  const { t } = useTranslation();
  const locale = useLocale();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const toast = useToast();
  const session = useQuery(sessionQuery);
  const sessions = useQuery(sessionsQuery);
  const user = session.data;
  const [name, setName] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [confirm, setConfirm] = useState('');

  const updateMe = useMutation({
    mutationFn: (body: { displayName?: string; locale?: Locale }) => api('updateMe', { body }),
    onSuccess: ({ user: updated }) => {
      queryClient.setQueryData(keys.session, updated);
      setName(null);
      toast.notify(t('app.saved'));
    },
    onError: toast.fail,
  });

  const goToLogin = async () => {
    // Quien use después este navegador no debe recibir los avisos de esta cuenta (D34).
    void forgetHere().catch(() => undefined);
    queryClient.clear();
    queryClient.setQueryData(keys.session, null);
    await navigate({ to: '/login' });
  };

  const logout = useMutation({
    mutationFn: () => api('logout'),
    onSuccess: goToLogin,
    onError: toast.fail,
  });

  const revoke = useMutation({
    mutationFn: (sessionId: string) => api('revokeSession', { params: { sessionId } }),
    onSuccess: async (_, sessionId) => {
      const wasCurrent = sessions.data?.sessions.find((s) => s.id === sessionId)?.current ?? false;
      if (wasCurrent) await goToLogin();
      else await queryClient.invalidateQueries({ queryKey: keys.sessions });
    },
    onError: toast.fail,
  });

  const deleteMe = useMutation({
    mutationFn: () => api('deleteMe', { body: { confirm: 'DELETE' } }),
    onSuccess: goToLogin,
    onError: toast.fail,
  });

  if (!user) return <Spinner label={t('app.loading')} />;

  const onSaveName = (event: SubmitEvent) => {
    event.preventDefault();
    if (name?.trim()) updateMe.mutate({ displayName: name.trim() });
  };

  const onLocale = (next: Locale) => {
    setLocale(next);
    updateMe.mutate({ locale: next });
  };

  return (
    <>
      <PageTitle>{t('settings.title')}</PageTitle>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-2">
        <Section title={t('settings.profile')}>
          <form onSubmit={onSaveName} className="flex flex-col gap-3">
            <TextField
              label={t('settings.displayName')}
              value={name ?? user.displayName}
              maxLength={80}
              onChange={(e) => {
                setName(e.target.value);
              }}
            />
            <Button
              type="submit"
              variant="primary"
              className="self-start"
              disabled={name === null || !name.trim() || updateMe.isPending}
            >
              {t('app.save')}
            </Button>
          </form>
          <div>
            <p className="text-sm font-medium">{t('settings.accounts')}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {user.providers.map((p) => (
                <Badge key={p}>{p === 'google' ? 'Google' : 'Discord'}</Badge>
              ))}
              {user.email ? <span className="text-sm text-muted">{user.email}</span> : null}
            </div>
          </div>
        </Section>

        <Section title={t('settings.appearance')}>
          <SelectField
            label={t('settings.language')}
            value={locale}
            onChange={(e) => {
              onLocale(e.target.value === 'en' ? 'en' : 'es');
            }}
          >
            <option value="es">{t('settings.languages.es')}</option>
            <option value="en">{t('settings.languages.en')}</option>
          </SelectField>
          <div className="flex items-center gap-2 text-sm">
            <ThemeToggle />
            <span className="text-muted">{t('theme.toggle')}</span>
          </div>
          <EffectsField />
          <AmbienceField />
          <FxField />
        </Section>

        <Section title={t('sound.title')}>
          <SoundField />
        </Section>

        <Section id="celular" title={t('phone.title')}>
          <PhoneSettings />
        </Section>

        <Section title={t('settings.sessions')}>
          {sessions.data ? (
            <ul className="flex flex-col divide-y divide-line">
              {sessions.data.sessions.map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm" title={s.userAgent ?? undefined}>
                      {s.userAgent ? describeUserAgent(s.userAgent) : t('settings.unknownDevice')}
                    </p>
                    <p className="text-xs text-muted">
                      {t('settings.lastSeen', { date: formatDate(s.lastSeenAt, locale) })}
                      {s.current ? ` · ${t('settings.currentSession')}` : ''}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    disabled={revoke.isPending}
                    onClick={() => {
                      revoke.mutate(s.id);
                    }}
                  >
                    {t('settings.revoke')}
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <Spinner label={t('app.loading')} />
          )}
          <Button
            className="self-start"
            onClick={() => {
              logout.mutate();
            }}
          >
            {t('settings.logout')}
          </Button>
        </Section>

        <ConnectedApps />

        <Section title={t('settings.danger')}>
          <p className="text-sm text-muted">{t('settings.deleteAccountHint')}</p>
          <Button
            variant="danger"
            className="self-start"
            onClick={() => {
              setDeleting(true);
            }}
          >
            {t('settings.deleteAccount')}
          </Button>
        </Section>

        <Section id="version" title={t('settings.version.title')}>
          <AppVersion />
        </Section>
      </div>

      <Dialog
        open={deleting}
        onClose={() => {
          setDeleting(false);
          setConfirm('');
        }}
        title={t('settings.deleteAccount')}
        footer={
          <Button
            variant="danger"
            disabled={confirm !== 'DELETE' || deleteMe.isPending}
            onClick={() => {
              deleteMe.mutate();
            }}
          >
            {t('app.delete')}
          </Button>
        }
      >
        <p className="mb-4 text-sm text-muted">{t('settings.deleteAccountHint')}</p>
        <TextField
          label={t('settings.deleteAccountConfirm')}
          value={confirm}
          autoComplete="off"
          onChange={(e) => {
            setConfirm(e.target.value);
          }}
        />
      </Dialog>
    </>
  );
}
