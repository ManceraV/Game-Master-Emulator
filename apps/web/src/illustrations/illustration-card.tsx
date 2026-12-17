/**
 * Una ilustración (D26), en la Mesa, en el diario y en el álbum: pintándose, lista o fallida. Al
 * tocarla se ve grande, con lo que se pidió, la descarga y el pie para corregirlo.
 */
import { useQuery } from '@tanstack/react-query';
import { type SubmitEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Dialog, Spinner, TextField } from '../components/ui.tsx';
import { useLocale } from '../i18n/index.ts';
import { formatDate } from '../lib/format.ts';
import type { Illustration } from '../lib/types.ts';
import { portraitsQuery } from '../portraits/queries.ts';
import { IllustrateDialog } from './illustrate-dialog.tsx';
import { illustrationImageUrl, useIllustrationChanges } from './queries.ts';
import { styleName } from './style-name.ts';

const RATIO: Record<Illustration['shape'], number> = {
  landscape: 3 / 2,
  portrait: 2 / 3,
  square: 1,
};

/** Proporción del hueco: la de la imagen o, mientras se pinta, la que se pidió. */
const ratioOf = ({ width, height, shape }: Illustration): number =>
  width && height ? width / height : RATIO[shape];

export function IllustrationCard({
  campaignId,
  illustration,
  canEdit,
  maxHeight = 60,
}: {
  campaignId: string;
  illustration: Illustration;
  canEdit: boolean;
  /** Alto máximo de la imagen, en % de la pantalla. */
  maxHeight?: number;
}) {
  const { t } = useTranslation();
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const [rewriting, setRewriting] = useState(false);
  const { retry, remove } = useIllustrationChanges(illustration);
  const { status, caption } = illustration;
  const who =
    illustration.source === 'mcpClient' ? t('illustrations.byClaude') : illustration.authorName;

  return (
    <figure
      aria-label={t('illustrations.label', { caption })}
      data-status={status}
      className="gme-card m-0 flex flex-col gap-2 p-3"
    >
      {status === 'ready' ? (
        <button
          type="button"
          aria-haspopup="dialog"
          aria-label={t('illustrations.enlarge', { caption })}
          className="mx-auto block max-w-full cursor-zoom-in overflow-hidden rounded-lg"
          style={{
            aspectRatio: ratioOf(illustration),
            width: `min(100%, ${maxHeight * ratioOf(illustration)}vh)`,
          }}
          onClick={() => {
            setOpen(true);
          }}
        >
          <img
            src={illustrationImageUrl(illustration.id)}
            alt=""
            loading="lazy"
            decoding="async"
            className="size-full object-contain"
          />
        </button>
      ) : status === 'pending' ? (
        <div className="flex w-full flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-line bg-raised px-4 py-8 text-center text-sm text-muted">
          <Spinner label={t('illustrations.painting')} />
          <p>{t('illustrations.paintingHint')}</p>
        </div>
      ) : (
        <div
          role="alert"
          className="flex w-full flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-no/50 px-4 py-6 text-center text-sm"
        >
          <p>{t(`illustrations.errors.${illustration.error ?? 'failed'}`)}</p>
          {canEdit ? (
            <span className="flex gap-2">
              {illustration.error === 'refused' ? (
                // Con las mismas palabras volvería a decir que no.
                <Button
                  size="sm"
                  aria-haspopup="dialog"
                  onClick={() => {
                    setRewriting(true);
                  }}
                >
                  {t('illustrations.rewrite')}
                </Button>
              ) : (
                <Button
                  size="sm"
                  disabled={retry.isPending}
                  onClick={() => {
                    retry.mutate();
                  }}
                >
                  {t('illustrations.retry')}
                </Button>
              )}
              <Button
                size="sm"
                variant="ghost"
                disabled={remove.isPending}
                onClick={() => {
                  remove.mutate();
                }}
              >
                {t('illustrations.discard')}
              </Button>
            </span>
          ) : null}
        </div>
      )}
      <figcaption className="flex flex-col gap-0.5 px-1">
        <span className="font-display leading-snug italic">{caption}</span>
        <span className="text-xs text-muted">
          <span aria-hidden="true">🎨 </span>
          {who ? `${who} · ` : ''}
          <time dateTime={illustration.createdAt}>
            {formatDate(illustration.createdAt, locale)}
          </time>
        </span>
      </figcaption>
      <IllustrateDialog
        draft={
          rewriting
            ? {
                description: illustration.description,
                ...(illustration.style ? { style: illustration.style } : {}),
                ...(illustration.eventId ? { eventId: illustration.eventId } : {}),
                ...(illustration.sceneId ? { sceneId: illustration.sceneId } : {}),
              }
            : null
        }
        campaignId={campaignId}
        adventureId={illustration.adventureId}
        onCreated={() => {
          remove.mutate();
        }}
        onClose={() => {
          setRewriting(false);
        }}
      />
      <Dialog
        open={open}
        onClose={() => {
          setOpen(false);
        }}
        title={t('illustrations.viewTitle')}
        className="w-[min(70rem,calc(100vw-1.5rem))]!"
      >
        <IllustrationView
          campaignId={campaignId}
          illustration={illustration}
          canEdit={canEdit}
          onClose={() => {
            setOpen(false);
          }}
        />
      </Dialog>
    </figure>
  );
}

/** Qué se pidió, en qué estilo y con qué retratos. Una imagen subida no tiene nada de eso. */
function Details({ campaignId, illustration }: { campaignId: string; illustration: Illustration }) {
  const { t } = useTranslation();
  const locale = useLocale();
  const { style, service, model, portraitIds, portraitsSent } = illustration;
  const portraits = useQuery({
    ...portraitsQuery(campaignId),
    enabled: portraitIds.length > 0,
  }).data?.portraits;
  if (!illustration.description) return null;
  const names = new Intl.ListFormat(locale).format(
    portraits?.filter((p) => portraitIds.includes(p.id)).map((p) => p.characterName) ?? [],
  );
  return (
    <details className="text-sm text-muted">
      <summary className="w-fit cursor-pointer">{t('illustrations.details')}</summary>
      <p className="mt-2 whitespace-pre-wrap">{illustration.description}</p>
      {names ? (
        <p className="mt-1">
          {t(portraitsSent > 0 ? 'illustrations.withPortraits' : 'illustrations.describedOnly', {
            names,
          })}
        </p>
      ) : null}
      <p className="mt-1 text-xs">
        {style && service
          ? `${styleName(style, locale)} · ${t(`illustrations.services.${service}`)} · ${model ?? ''}`
          : t('illustrations.madeElsewhere')}
      </p>
    </details>
  );
}

function IllustrationView({
  campaignId,
  illustration,
  canEdit,
  onClose,
}: {
  campaignId: string;
  illustration: Illustration;
  canEdit: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { caption: saveCaption, remove } = useIllustrationChanges(illustration);
  const [caption, setCaption] = useState(illustration.caption);
  const url = illustrationImageUrl(illustration.id);

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    if (caption.trim() && caption.trim() !== illustration.caption) {
      saveCaption.mutate(caption.trim());
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <img
        src={url}
        alt={illustration.caption}
        className="mx-auto max-h-[60dvh] rounded-lg object-contain"
      />
      {canEdit ? (
        <form className="flex items-end gap-2" onSubmit={submit}>
          <TextField
            className="flex-1"
            label={t('illustrations.caption')}
            value={caption}
            maxLength={200}
            required
            onChange={(e) => {
              setCaption(e.target.value);
            }}
          />
          <Button
            type="submit"
            disabled={
              saveCaption.isPending || !caption.trim() || caption.trim() === illustration.caption
            }
          >
            {t('app.save')}
          </Button>
        </form>
      ) : (
        <p className="font-display text-lg italic">{illustration.caption}</p>
      )}
      <Details campaignId={campaignId} illustration={illustration} />
      <div className="flex flex-wrap justify-end gap-2">
        {canEdit ? (
          <Button
            variant="ghost"
            disabled={remove.isPending}
            onClick={() => {
              if (!window.confirm(t('illustrations.deleteConfirm'))) return;
              remove.mutate(undefined, { onSuccess: onClose });
            }}
          >
            {t('app.delete')}
          </Button>
        ) : null}
        <a
          href={url}
          download={
            illustration.caption.slice(0, 60).replace(/[^\p{L}\p{N} _-]/gu, '') || 'ilustracion'
          }
          className="inline-flex items-center rounded-lg border border-line bg-raised px-3.5 py-2 text-sm hover:border-accent"
        >
          {t('illustrations.download')}
        </a>
      </div>
    </div>
  );
}
