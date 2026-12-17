/**
 * Retrato de un personaje en grande (D29): cómo es, pintarlo, repintarlo, subir una imagen o
 * quitarlo. Sin ningún servicio conectado se puede subir igual.
 */
import {
  ILLUSTRATION_STYLES,
  type IllustrationStyle,
  type ImageService,
  PORTRAIT_DESCRIPTION_MAX,
} from '@gme/contracts';
import { useQuery } from '@tanstack/react-query';
import { type SubmitEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ImagePicker } from '../components/image-picker.tsx';
import { Button, Dialog, SelectField, Spinner, TextArea } from '../components/ui.tsx';
import { useLocale } from '../i18n/index.ts';
import { imagesQuery } from '../illustrations/queries.ts';
import { styleName } from '../illustrations/style-name.ts';
import { base64Of } from '../lib/image-file.ts';
import type { Portrait } from '../lib/types.ts';
import { portraitImageUrl, usePortraitChanges } from './queries.ts';

/** Suficiente para verlo en grande y para que sirva de referencia. */
const PORTRAIT_SIDE = 1024;

export interface PortraitCharacter {
  id: string;
  name: string;
  /** Lo que ya se sabe de cómo es: se propone al hacer su primer retrato. */
  hint?: string | undefined;
}

interface Props {
  campaignId: string;
  character: PortraitCharacter;
  portrait: Portrait | undefined;
}

export function PortraitDialog({
  open,
  onClose,
  ...props
}: Props & { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={t('portraits.title', { name: props.character.name })}
    >
      <PortraitForm {...props} />
    </Dialog>
  );
}

function Picture({ portrait }: { portrait: Portrait }) {
  const { t } = useTranslation();
  const url = portraitImageUrl(portrait);
  return (
    <div className="flex flex-col items-center gap-2">
      {url ? (
        <img
          src={url}
          alt={t('portraits.title', { name: portrait.characterName })}
          className="max-h-[36dvh] rounded-xl border border-line object-contain"
        />
      ) : null}
      {portrait.status === 'pending' ? (
        <div className="flex flex-col items-center gap-1 py-2 text-center text-sm text-muted">
          <Spinner label={t('illustrations.painting')} />
          <p>{t('illustrations.paintingHint')}</p>
        </div>
      ) : null}
      {portrait.status === 'failed' ? (
        <p role="alert" className="rounded-lg border border-no/50 px-3 py-2 text-center text-sm">
          {t(`illustrations.errors.${portrait.error ?? 'failed'}`)}
        </p>
      ) : null}
    </div>
  );
}

function PortraitForm({ campaignId, character, portrait }: Props) {
  const { t } = useTranslation();
  const locale = useLocale();
  const images = useQuery(imagesQuery);
  const { paint, upload, describe, remove } = usePortraitChanges(campaignId);
  const [draft, setDraft] = useState<string | null>(null);
  const [style, setStyle] = useState<IllustrationStyle | ''>('');
  const [service, setService] = useState<ImageService | ''>('');

  const services = images.data?.services ?? [];
  const saved = portrait?.description ?? '';
  const description =
    draft ?? (portrait ? saved : (character.hint ?? '').slice(0, PORTRAIT_DESCRIPTION_MAX));
  const text = description.trim();
  const painting = portrait?.status === 'pending';
  const hasImage = Boolean(portrait?.imageAt);

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    if (!text) return;
    if (hasImage && !window.confirm(t('portraits.repaintConfirm'))) return;
    paint.mutate({
      characterId: character.id,
      description: text,
      ...(style ? { style } : {}),
      ...(service ? { service } : {}),
    });
  };

  return (
    <div className="flex flex-col gap-5">
      {portrait ? <Picture portrait={portrait} /> : null}
      <form className="flex flex-col gap-4" onSubmit={submit}>
        <TextArea
          label={t('portraits.looks')}
          placeholder={t('portraits.looksPlaceholder')}
          hint={t('portraits.looksHint')}
          value={description}
          maxLength={PORTRAIT_DESCRIPTION_MAX}
          onChange={(e) => {
            setDraft(e.target.value);
          }}
        />
        {portrait && text !== saved ? (
          <Button
            size="sm"
            className="self-start"
            disabled={describe.isPending}
            onClick={() => {
              describe.mutate({ id: portrait.id, description: text });
            }}
          >
            {t('portraits.saveLooks')}
          </Button>
        ) : null}
        {services.length > 0 ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <SelectField
              label={t('illustrations.style')}
              value={style}
              onChange={(e) => {
                setStyle(e.target.value as IllustrationStyle | '');
              }}
            >
              <option value="">{t('portraits.styleAuto')}</option>
              {ILLUSTRATION_STYLES.map((s) => (
                <option key={s} value={s}>
                  {styleName(s, locale)}
                </option>
              ))}
            </SelectField>
            {services.length > 1 ? (
              <SelectField
                label={t('illustrations.service')}
                value={service || services[0]?.id}
                onChange={(e) => {
                  setService(e.target.value as ImageService);
                }}
              >
                {services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {t(`illustrations.services.${s.id}`)} · {s.model}
                  </option>
                ))}
              </SelectField>
            ) : null}
          </div>
        ) : null}
        <div className="flex flex-wrap gap-2">
          {services.length > 0 ? (
            <Button
              type="submit"
              variant="primary"
              disabled={!images.data?.available || !text || painting || paint.isPending}
            >
              <span aria-hidden="true">🎨</span>
              {hasImage ? t('portraits.repaint') : t('portraits.paint')}
            </Button>
          ) : null}
          <ImagePicker
            label={t('portraits.upload')}
            maxSide={PORTRAIT_SIDE}
            disabled={upload.isPending}
            onPick={(image) => {
              upload.mutate({
                characterId: character.id,
                image: base64Of(image),
                description: text,
              });
            }}
          />
          {portrait ? (
            <Button
              variant="ghost"
              disabled={remove.isPending}
              onClick={() => {
                if (!window.confirm(t('portraits.removeConfirm'))) return;
                remove.mutate(portrait.id);
                setDraft(saved);
              }}
            >
              {t('portraits.remove')}
            </Button>
          ) : null}
        </div>
        <p className="text-xs text-muted">
          {images.data && services.length > 0
            ? images.data.available
              ? t('portraits.quota', { used: images.data.used, limit: images.data.limit })
              : t('illustrations.noneLeft', { limit: images.data.limit })
            : t('portraits.off')}{' '}
          {t('portraits.noRealPeople')}
        </p>
      </form>
    </div>
  );
}
