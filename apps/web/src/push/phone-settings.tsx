/**
 * Ajustes «En el celular» (D34, docs/12): instalar la app y los avisos de este dispositivo. El
 * permiso del navegador se pide solo al tocar «Activar avisos aquí».
 */
import { NOTICE_KINDS, type NoticeKind, type PushStatus } from '@gme/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useToast } from '../components/toast.tsx';
import { Button, Checkbox } from '../components/ui.tsx';
import { api, isApiClientError } from '../lib/api.ts';
import { keys, pushDeviceQuery, pushQuery, sessionQuery } from '../lib/queries.ts';
import { turnOff, turnOn } from './device.ts';
import { install, useInstall } from './install.ts';

/** Lo que se puede hacer con los avisos en este dispositivo, en orden de lo que más pesa. */
export type NoticesState =
  'loading' | 'noServer' | 'install' | 'unsupported' | 'blocked' | 'off' | 'on';

export function useNoticesState(enabled = true): {
  state: NoticesState;
  status: PushStatus | undefined;
} {
  const server = useQuery({ ...pushQuery, enabled });
  const local = useQuery({ ...pushDeviceQuery, enabled });
  const status = server.data;
  const device = local.data;
  const state: NoticesState =
    !status || !device
      ? 'loading'
      : !status.publicKey
        ? 'noServer'
        : device.support === 'install'
          ? 'install'
          : device.support === 'none'
            ? 'unsupported'
            : device.permission === 'denied'
              ? 'blocked'
              : status.thisDevice && device.subscribed && device.permission === 'granted'
                ? 'on'
                : 'off';
  return { state, status };
}

function InstallPart() {
  const { t } = useTranslation();
  const state = useInstall();
  return (
    <div className="flex flex-col gap-2" data-testid="phone-install">
      <h3 className="text-sm font-semibold">{t('phone.installTitle')}</h3>
      {state === 'installed' ? (
        <p className="text-sm text-muted">{t('phone.installed')}</p>
      ) : state === 'prompt' ? (
        <>
          <p className="text-sm text-muted">{t('phone.installHint')}</p>
          <Button
            variant="primary"
            className="self-start"
            onClick={() => {
              void install();
            }}
          >
            {t('phone.install')}
          </Button>
        </>
      ) : state === 'ios' ? (
        <>
          <p className="text-sm">{t('phone.iosTitle')}</p>
          <ol className="flex list-decimal flex-col gap-1 pl-5 text-sm">
            <li>{t('phone.ios.safari')}</li>
            <li>{t('phone.ios.share')}</li>
            <li>{t('phone.ios.add')}</li>
            <li>{t('phone.ios.open')}</li>
          </ol>
        </>
      ) : (
        <p className="text-sm text-muted">{t('phone.installMenu')}</p>
      )}
    </div>
  );
}

function NoticesPart() {
  const { t } = useTranslation();
  const toast = useToast();
  const queryClient = useQueryClient();
  const user = useQuery(sessionQuery).data;
  const { state, status } = useNoticesState();
  const [busy, setBusy] = useState(false);

  const saved = (next: PushStatus) => {
    queryClient.setQueryData(keys.push, next);
  };
  const recheck = () => queryClient.invalidateQueries({ queryKey: keys.pushDevice });

  const enable = () => {
    if (!status?.publicKey || !user) return;
    setBusy(true);
    // Sin pasar por useMutation: el permiso se pide en el mismo toque, sin esperas antes.
    turnOn(status.publicKey, user.id)
      .then((next) => {
        if (next) {
          saved(next);
          toast.notify(t('phone.enabled'));
        } else {
          toast.notify(t('phone.denied'));
        }
      })
      .catch((error: unknown) => {
        if (isApiClientError(error)) toast.fail(error);
        else toast.notify(t('phone.enableFailed'));
      })
      .finally(() => {
        setBusy(false);
        void recheck();
      });
  };

  const disable = useMutation({
    mutationFn: turnOff,
    onSuccess: (next) => {
      saved(next);
      toast.notify(t('phone.disabled'));
    },
    onError: toast.fail,
    onSettled: recheck,
  });

  const test = useMutation({
    mutationFn: () => api('testPush'),
    onSuccess: ({ result }) => {
      if (result === 'sent') toast.notify(t('phone.testSent'));
      else if (result === 'failed') toast.notify(t('phone.testFailed'));
      else {
        toast.notify(t('phone.testGone'));
        void queryClient.invalidateQueries({ queryKey: keys.push });
      }
    },
    onError: toast.fail,
  });

  // Lo elegido se ve en la casilla en el mismo clic: la caché avisa a la pantalla un instante
  // después, y mientras tanto React devolvería la casilla a como estaba.
  const [chosen, setChosen] = useState<Partial<Record<NoticeKind, boolean>>>({});
  const choose = useMutation({
    mutationFn: (change: Partial<Record<NoticeKind, boolean>>) =>
      api('updateNotices', { body: change }),
    // La casilla cambia al tocarla; si el servidor no lo guarda, vuelve a como estaba.
    onMutate: (change) => {
      queryClient.setQueryData<PushStatus>(keys.push, (old) =>
        old ? { ...old, notices: { ...old.notices, ...change } } : old,
      );
    },
    onSuccess: saved,
    onError: (error) => {
      toast.fail(error);
      void queryClient.invalidateQueries({ queryKey: keys.push });
    },
    onSettled: () => {
      setChosen({});
    },
  });

  const message =
    state === 'on'
      ? t('phone.on', { count: status?.devices ?? 1 })
      : state === 'install'
        ? t('phone.needsInstall')
        : t(`phone.${state}`);

  return (
    <div className="flex flex-col gap-3" data-testid="phone-notices" data-state={state}>
      <h3 className="text-sm font-semibold">{t('phone.noticesTitle')}</h3>
      <p className="text-sm text-muted" role="status">
        {message}
      </p>
      {state === 'off' ? (
        <div className="flex flex-col gap-1">
          <Button variant="primary" className="self-start" disabled={busy} onClick={enable}>
            {t('phone.enable')}
          </Button>
          <p className="text-xs text-muted">{t('phone.enableHint')}</p>
        </div>
      ) : null}
      {state === 'on' ? (
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            disabled={test.isPending}
            onClick={() => {
              test.mutate();
            }}
          >
            {t('phone.test')}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={disable.isPending}
            onClick={() => {
              disable.mutate();
            }}
          >
            {t('phone.disable')}
          </Button>
        </div>
      ) : null}
      {status?.publicKey ? (
        <fieldset className="flex flex-col gap-2 rounded-lg border border-line px-3 py-3">
          <legend className="px-1 text-sm font-semibold">{t('phone.kindsTitle')}</legend>
          <p className="text-xs text-muted">{t('phone.kindsHint')}</p>
          {NOTICE_KINDS.map((kind) => (
            <Checkbox
              key={kind}
              label={t(`phone.kinds.${kind}`)}
              hint={t(`phone.kinds.${kind}Hint`)}
              checked={chosen[kind] ?? status.notices[kind]}
              disabled={choose.isPending}
              onChange={(e) => {
                const change = { [kind]: e.target.checked };
                setChosen(change);
                choose.mutate(change);
              }}
            />
          ))}
        </fieldset>
      ) : null}
    </div>
  );
}

export function PhoneSettings() {
  const { t } = useTranslation();
  return (
    <>
      <p className="text-sm text-muted">{t('phone.intro')}</p>
      <InstallPart />
      <NoticesPart />
    </>
  );
}
