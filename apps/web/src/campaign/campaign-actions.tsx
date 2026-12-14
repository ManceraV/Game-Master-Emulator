/**
 * Archivar y eliminar una campaña. Se usa desde su tarjeta en el inicio (menú «⋯») y desde la
 * pestaña Reglas de la campaña. Solo quien la creó ve estas acciones.
 */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useToast } from '../components/toast.tsx';
import { Button, Dialog, TextField } from '../components/ui.tsx';
import { api } from '../lib/api.ts';
import { keys } from '../lib/queries.ts';

interface CampaignRef {
  id: string;
  title: string;
  archivedAt: string | null;
}

const normalize = (text: string): string => text.trim().replace(/\s+/g, ' ').toLocaleLowerCase();

/** El título escrito confirma el borrado aunque cambien las mayúsculas o los espacios. */
export function confirmsTitle(typed: string, title: string): boolean {
  const value = normalize(typed);
  return value !== '' && value === normalize(title);
}

/** Archiva la campaña, o la recupera si ya estaba archivada. */
export function useArchiveCampaign(campaign: CampaignRef) {
  const { t } = useTranslation();
  const toast = useToast();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      api('updateCampaign', {
        params: { campaignId: campaign.id },
        body: { archived: campaign.archivedAt === null },
      }),
    onSuccess: async (updated) => {
      queryClient.setQueryData(keys.campaign(campaign.id), updated);
      await queryClient.invalidateQueries({ queryKey: keys.campaigns });
      if (updated.archivedAt === null) toast.notify(t('campaignActions.unarchived'));
      else toast.notify(t('campaignActions.archived'), t('campaignActions.archivedHint'));
    },
    onError: toast.fail,
  });
}

export function DeleteCampaignDialog({
  campaign,
  open,
  onClose,
  onDeleted,
}: {
  campaign: CampaignRef;
  open: boolean;
  onClose: () => void;
  onDeleted?: () => Promise<unknown>;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [confirm, setConfirm] = useState('');
  const ready = confirmsTitle(confirm, campaign.title);

  const close = () => {
    setConfirm('');
    onClose();
  };

  const remove = useMutation({
    mutationFn: () => api('deleteCampaign', { params: { campaignId: campaign.id } }),
    onSuccess: async () => {
      queryClient.removeQueries({ queryKey: keys.campaign(campaign.id) });
      await queryClient.invalidateQueries({ queryKey: keys.campaigns });
      toast.notify(t('campaignActions.deleted', { title: campaign.title }));
      close();
      await onDeleted?.();
    },
    onError: toast.fail,
  });

  return (
    <Dialog
      open={open}
      onClose={close}
      title={t('campaign.danger.delete')}
      footer={
        <Button
          variant="danger"
          disabled={!ready || remove.isPending}
          onClick={() => {
            remove.mutate();
          }}
        >
          {t('app.delete')}
        </Button>
      }
    >
      <p className="mb-4 text-sm text-muted">{t('campaign.danger.deleteHint')}</p>
      <TextField
        label={t('campaign.danger.deleteConfirm', { title: campaign.title })}
        value={confirm}
        autoComplete="off"
        onChange={(e) => {
          setConfirm(e.target.value);
        }}
      />
      <p className="mt-2 text-xs text-muted" aria-live="polite">
        {ready ? t('campaignActions.confirmReady') : t('campaignActions.confirmHint')}
      </p>
    </Dialog>
  );
}
