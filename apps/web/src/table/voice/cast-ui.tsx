/**
 * «Voces de los personajes» (D27), dentro del panel de la voz: quién habla con qué tipo de voz y,
 * para quien creó la campaña, qué voz de ElevenLabs suena en cada tipo.
 */
import {
  type CampaignVoices,
  SPEAKER_NAME_MAX,
  VOICE_ID,
  VOICE_SLOTS,
  VOICE_TYPES,
  type VoiceSlot,
  type VoiceType,
} from '@gme/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type SubmitEvent, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useToast } from '../../components/toast.tsx';
import { Button, SelectField, TextField } from '../../components/ui.tsx';
import { api, type Body } from '../../lib/api.ts';
import { campaignQuery, campaignVoicesQuery, elementsQuery, keys } from '../../lib/queries.ts';
import { useGmVoice } from './gm-voice.tsx';

function useVoicesUpdate(campaignId: string) {
  const queryClient = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: (body: Body<'updateCampaignVoices'>) =>
      api('updateCampaignVoices', { params: { campaignId }, body }),
    onSuccess: (voices) => {
      queryClient.setQueryData(keys.campaignVoices(campaignId), voices);
    },
    onError: toast.fail,
  });
}

function VoiceOptions() {
  const { t } = useTranslation();
  return VOICE_TYPES.map((type) => (
    <option key={type} value={type}>
      {t(`voice.types.${type}`)}
    </option>
  ));
}

export function CastSection({ campaignId }: { campaignId: string }) {
  const { t } = useTranslation();
  const server = useGmVoice()?.server;
  const voices = useQuery(campaignVoicesQuery(campaignId)).data;
  const campaign = useQuery(campaignQuery(campaignId)).data;
  const elements = useQuery(elementsQuery(campaignId)).data?.elements ?? [];
  const update = useVoicesUpdate(campaignId);
  const [name, setName] = useState('');
  const [type, setType] = useState<VoiceType>('male');
  const suggestions = useId();
  if (!voices) return null;

  const add = (event: SubmitEvent) => {
    event.preventDefault();
    if (!name.trim()) return;
    update.mutate(
      { cast: [{ name: name.trim(), voice: type }] },
      {
        onSuccess: () => {
          setName('');
        },
      },
    );
  };
  const known = new Set(voices.cast.map((c) => c.name));

  return (
    <section
      aria-label={t('voice.castTitle')}
      className="flex flex-col gap-3 rounded-lg border border-line px-3 py-2"
    >
      <h3 className="text-sm font-semibold">{t('voice.castTitle')}</h3>
      <p className="text-sm text-muted">{t('voice.castHint')}</p>
      {server?.castProblem ? (
        <p role="alert" className="text-sm text-no">
          {t('voice.castProblem', { code: server.castProblem })}
        </p>
      ) : null}
      {voices.cast.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {voices.cast.map((member) => (
            <li key={member.name} className="flex items-end gap-2">
              <SelectField
                className="min-w-0 flex-1"
                label={member.name}
                aside={
                  member.by === 'table' ? undefined : (
                    <span className="text-xs text-muted">{t(`voice.by.${member.by}`)}</span>
                  )
                }
                value={member.voice}
                disabled={update.isPending}
                onChange={(e) => {
                  update.mutate({
                    cast: [{ name: member.name, voice: e.target.value as VoiceType }],
                  });
                }}
              >
                <VoiceOptions />
              </SelectField>
              <Button
                variant="ghost"
                aria-label={t('voice.castRemove', { name: member.name })}
                disabled={update.isPending}
                onClick={() => {
                  update.mutate({ cast: [{ name: member.name, voice: null }] });
                }}
              >
                <span aria-hidden="true">✕</span>
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      <form className="flex flex-wrap items-end gap-2" onSubmit={add}>
        <TextField
          className="min-w-0 flex-1 basis-40"
          label={t('voice.castName')}
          list={suggestions}
          value={name}
          maxLength={SPEAKER_NAME_MAX}
          onChange={(e) => {
            setName(e.target.value);
          }}
        />
        <datalist id={suggestions}>
          {elements
            .filter((e) => e.kind === 'character' && !known.has(e.name))
            .map((e) => (
              <option key={e.id} value={e.name} />
            ))}
        </datalist>
        <SelectField
          className="min-w-0 flex-1 basis-40"
          label={t('voice.castVoice')}
          value={type}
          onChange={(e) => {
            setType(e.target.value as VoiceType);
          }}
        >
          <VoiceOptions />
        </SelectField>
        <Button type="submit" disabled={!name.trim() || update.isPending}>
          {t('voice.castAdd')}
        </Button>
      </form>
      {server?.provider && campaign?.role === 'owner' ? (
        <VoiceIds key={JSON.stringify(voices.ids)} campaignId={campaignId} voices={voices} />
      ) : null}
    </section>
  );
}

/** Los ids de ElevenLabs de esta campaña. Vacío: la voz del servidor o la del tipo más parecido. */
function VoiceIds({ campaignId, voices }: { campaignId: string; voices: CampaignVoices }) {
  const { t } = useTranslation();
  const toast = useToast();
  const update = useVoicesUpdate(campaignId);
  const [ids, setIds] = useState<Partial<Record<VoiceSlot, string>>>(voices.ids);
  const value = (slot: VoiceSlot) => (ids[slot] ?? '').trim();
  const wrong = (slot: VoiceSlot) => value(slot) !== '' && !VOICE_ID.test(value(slot));
  const changed = VOICE_SLOTS.filter((slot) => value(slot) !== (voices.ids[slot] ?? ''));

  const save = (event: SubmitEvent) => {
    event.preventDefault();
    if (changed.length === 0 || changed.some(wrong)) return;
    update.mutate(
      { ids: Object.fromEntries(changed.map((slot) => [slot, value(slot) || null])) },
      {
        onSuccess: () => {
          toast.notify(t('voice.idsSaved'));
        },
      },
    );
  };

  return (
    <details className="text-sm">
      <summary className="w-fit cursor-pointer text-muted hover:text-ink">
        {t('voice.idsTitle')}
      </summary>
      <form className="mt-2 flex flex-col gap-3" onSubmit={save}>
        <p className="text-muted">{t('voice.idsHint')}</p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {VOICE_SLOTS.map((slot) => (
            <TextField
              key={slot}
              label={slot === 'narrator' ? t('voice.narrator') : t(`voice.types.${slot}`)}
              placeholder={
                voices.serverSlots.includes(slot) ? t('voice.idServer') : t('voice.idSimilar')
              }
              error={wrong(slot) ? t('voice.idWrong') : undefined}
              autoComplete="off"
              spellCheck={false}
              value={ids[slot] ?? ''}
              onChange={(e) => {
                const id = e.target.value;
                setIds((current) => ({ ...current, [slot]: id }));
              }}
            />
          ))}
        </div>
        <Button
          type="submit"
          className="self-end"
          disabled={changed.length === 0 || changed.some(wrong) || update.isPending}
        >
          {t('app.save')}
        </Button>
      </form>
    </details>
  );
}
