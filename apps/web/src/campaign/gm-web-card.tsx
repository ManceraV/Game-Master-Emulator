/**
 * GM de la app en la página de la campaña (D37): el dueño lo enciende o lo apaga; todos ven si
 * está encendido, la regla con Claude por el conector y cuánto se gastó este mes.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useToast } from '../components/toast.tsx';
import { Badge, Checkbox } from '../components/ui.tsx';
import { useLocale } from '../i18n/index.ts';
import { api } from '../lib/api.ts';
import { gmWebQuery, keys } from '../lib/queries.ts';
import type { Campaign } from '../lib/types.ts';

const usd = (value: number, locale: string) =>
  new Intl.NumberFormat(locale, { style: 'currency', currency: 'USD' }).format(value);

export function GmWebCard({ campaign }: { campaign: Campaign }) {
  const { t } = useTranslation();
  const locale = useLocale();
  const toast = useToast();
  const queryClient = useQueryClient();
  const status = useQuery(gmWebQuery(campaign.id)).data;

  // Lo elegido se ve en la casilla en el mismo clic: la mutación avisa a la pantalla un instante
  // después, y mientras tanto React devolvería la casilla a como estaba.
  const [chosen, setChosen] = useState<boolean | null>(null);
  const toggle = useMutation({
    mutationFn: (enabled: boolean) =>
      api('setGmWeb', { params: { campaignId: campaign.id }, body: { enabled } }),
    onSuccess: (next) => {
      queryClient.setQueryData(keys.gmWeb(campaign.id), next);
      void queryClient.invalidateQueries({ queryKey: ['gmWebChat'] });
    },
    onError: toast.fail,
    onSettled: () => {
      setChosen(null);
    },
  });

  // Sin clave en el servidor no aparece, salvo que siga encendido: entonces hay que poder apagarlo.
  if (!status || (!status.available && !status.enabled)) return null;

  return (
    <section data-testid="gm-web-card" className="gme-card flex flex-col gap-2 px-5 py-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-lg font-semibold">
          <span aria-hidden="true" className="text-accent">
            ✦{' '}
          </span>
          {t('gmWeb.card.title')}
        </h2>
        <Badge className={status.enabled ? 'border-accent text-ink' : undefined}>
          {status.enabled ? t('gmWeb.card.on') : t('gmWeb.card.off')}
        </Badge>
      </div>
      <p className="text-sm text-muted">{t('gmWeb.card.hint')}</p>
      {status.canManage ? (
        <Checkbox
          label={t('gmWeb.card.toggle')}
          checked={chosen ?? status.enabled}
          disabled={toggle.isPending}
          onChange={(e) => {
            setChosen(e.target.checked);
            toggle.mutate(e.target.checked);
          }}
        />
      ) : (
        <p className="text-sm text-muted">
          {t('gmWeb.card.ownerOnly', { name: campaign.ownerName })}
        </p>
      )}
      {!status.available ? (
        <p className="text-sm text-danger">{t('gmWeb.card.unavailable')}</p>
      ) : null}
      <p className="text-xs text-muted">{t('gmWeb.card.connector')}</p>
      <p className="text-xs text-muted">
        {t('gmWeb.card.spend', {
          spent: usd(status.spentUsd, locale),
          limit: usd(status.limitUsd, locale),
        })}
      </p>
    </section>
  );
}
