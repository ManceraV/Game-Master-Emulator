/**
 * «Ilustrar momento» (D26): contar qué se ve y elegir estilo, forma y servicio. Desde una tarjeta
 * llega ya escrito lo que pasó. Los personajes con retrato que se nombran van con él (D29). También
 * se puede subir una imagen propia.
 */
import {
  ILLUSTRATION_CAPTION_MAX,
  ILLUSTRATION_DESCRIPTION_MAX,
  ILLUSTRATION_STYLES,
  IllustrationShape,
  type ImageService,
  type IllustrationStyle,
} from '@gme/contracts';
import { useQuery } from '@tanstack/react-query';
import { type SubmitEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useToast } from '../components/toast.tsx';
import { ImagePicker } from '../components/image-picker.tsx';
import {
  Button,
  Dialog,
  SelectField,
  Spinner,
  Tabs,
  TextArea,
  TextField,
} from '../components/ui.tsx';
import { useLocale } from '../i18n/index.ts';
import { base64Of } from '../lib/image-file.ts';
import { CastPicker, useCast } from './cast-picker.tsx';
import { imagesQuery, useCreateIllustration, useUploadIllustration } from './queries.ts';
import { styleName } from './style-name.ts';

/** Lo que confirma, siempre a la vista aunque el formulario no quepa entero. */
const ACTIONS =
  'sticky -bottom-4 -mx-5 -mb-4 flex flex-wrap items-center gap-3 border-t border-line bg-surface px-5 py-3';

/** Una imagen subida se ve como mucho así de grande. */
const UPLOAD_SIDE = 1600;

export interface IllustrateDraft {
  /** Lo que se propone pintar; se puede cambiar. */
  description: string;
  eventId?: string;
  sceneId?: string;
  /** Estilo de la última, para que la aventura se vea igual. */
  style?: IllustrationStyle | undefined;
}

interface FormProps {
  campaignId: string;
  adventureId: string;
  onClose: () => void;
  /** Ya está en marcha (p. ej. para quitar el intento que sustituye). */
  onCreated?: (() => void) | undefined;
}

export function IllustrateDialog({
  draft,
  ...form
}: FormProps & { draft: IllustrateDraft | null }) {
  const { t } = useTranslation();
  return (
    <Dialog open={draft !== null} onClose={form.onClose} title={t('illustrations.title')}>
      {draft ? <Ways key={draft.eventId ?? 'free'} draft={draft} {...form} /> : null}
    </Dialog>
  );
}

/** Pintarla o subirla. Sin ningún servicio conectado, lo segundo es lo que se puede hacer. */
function Ways(props: FormProps & { draft: IllustrateDraft }) {
  const { t } = useTranslation();
  const images = useQuery(imagesQuery);
  const [way, setWay] = useState<'paint' | 'upload'>('paint');
  if (images.isPending) return <Spinner label={t('app.loading')} />;
  return (
    <div className="flex flex-col gap-4">
      <Tabs
        label={t('illustrations.title')}
        value={way}
        onChange={setWay}
        tabs={[
          { id: 'paint', label: t('illustrations.ways.paint') },
          { id: 'upload', label: t('illustrations.ways.upload') },
        ]}
      />
      {way === 'paint' ? <IllustrateForm {...props} /> : <UploadForm {...props} />}
    </div>
  );
}

function UploadForm({
  draft,
  adventureId,
  onClose,
  onCreated,
}: FormProps & { draft: IllustrateDraft }) {
  const { t } = useTranslation();
  const upload = useUploadIllustration(adventureId);
  const [image, setImage] = useState<string | null>(null);
  const [caption, setCaption] = useState('');

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    if (!image || !caption.trim()) return;
    upload.mutate(
      {
        image: base64Of(image),
        caption: caption.trim(),
        ...(draft.eventId ? { eventId: draft.eventId } : {}),
        ...(draft.sceneId ? { sceneId: draft.sceneId } : {}),
      },
      {
        onSuccess: () => {
          onCreated?.();
          onClose();
        },
      },
    );
  };

  return (
    <form className="flex flex-col gap-4" onSubmit={submit}>
      {image ? (
        <img
          src={image}
          alt={t('illustrations.uploadPreview')}
          className="mx-auto max-h-[40dvh] rounded-lg border border-line object-contain"
        />
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        <ImagePicker
          label={image ? t('illustrations.uploadOther') : t('illustrations.uploadChoose')}
          maxSide={UPLOAD_SIDE}
          onPick={setImage}
        />
        <p className="min-w-0 flex-1 basis-48 text-xs text-muted">
          {t('illustrations.uploadHint')}
        </p>
      </div>
      <TextField
        label={t('illustrations.caption')}
        value={caption}
        maxLength={ILLUSTRATION_CAPTION_MAX}
        required
        onChange={(e) => {
          setCaption(e.target.value);
        }}
      />
      <div className={`${ACTIONS} justify-end`}>
        <Button
          type="submit"
          variant="primary"
          disabled={!image || !caption.trim() || upload.isPending}
        >
          {t('illustrations.uploadSubmit')}
        </Button>
      </div>
    </form>
  );
}

function IllustrateForm({
  draft,
  campaignId,
  adventureId,
  onClose,
  onCreated,
}: FormProps & { draft: IllustrateDraft }) {
  const { t } = useTranslation();
  const locale = useLocale();
  const toast = useToast();
  const images = useQuery(imagesQuery);
  const create = useCreateIllustration(adventureId);
  const [description, setDescription] = useState(
    draft.description.slice(0, ILLUSTRATION_DESCRIPTION_MAX),
  );
  const [caption, setCaption] = useState('');
  const [style, setStyle] = useState<IllustrationStyle | ''>(draft.style ?? '');
  const [shape, setShape] = useState<IllustrationShape>('landscape');
  const [service, setService] = useState<ImageService | ''>('');
  const cast = useCast(campaignId, description);

  const { services, used, limit, available } = images.data ?? {
    services: [],
    used: 0,
    limit: 0,
    available: false,
  };
  if (services.length === 0) {
    return (
      <div className="flex flex-col gap-3 text-sm">
        <p>{t('illustrations.off')}</p>
        <p className="text-muted">{t('illustrations.offHint')}</p>
      </div>
    );
  }

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    if (!description.trim()) return;
    create.mutate(
      {
        description: description.trim(),
        shape,
        ...(caption.trim() ? { caption: caption.trim() } : {}),
        ...(style ? { style } : {}),
        ...(service ? { service } : {}),
        ...(draft.eventId ? { eventId: draft.eventId } : {}),
        ...(draft.sceneId ? { sceneId: draft.sceneId } : {}),
        ...(cast.portraits.length > 0 ? { portraits: cast.chosen } : {}),
      },
      {
        onSuccess: () => {
          toast.notify(t('illustrations.started'));
          onCreated?.();
          onClose();
        },
      },
    );
  };

  return (
    <form className="flex flex-col gap-4" onSubmit={submit}>
      <TextArea
        data-autofocus
        label={t('illustrations.description')}
        placeholder={t('illustrations.descriptionPlaceholder')}
        hint={t('illustrations.descriptionHint')}
        className="[&_textarea]:min-h-32"
        value={description}
        maxLength={ILLUSTRATION_DESCRIPTION_MAX}
        required
        onChange={(e) => {
          setDescription(e.target.value);
        }}
      />
      <CastPicker
        cast={cast}
        describedOnly={
          (services.find((s) => s.id === service) ?? services[0])?.references === false
        }
      />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <SelectField
          label={t('illustrations.style')}
          value={style}
          onChange={(e) => {
            setStyle(e.target.value as IllustrationStyle | '');
          }}
        >
          <option value="">{t('illustrations.styleAuto')}</option>
          {ILLUSTRATION_STYLES.map((s) => (
            <option key={s} value={s}>
              {styleName(s, locale)}
            </option>
          ))}
        </SelectField>
        <SelectField
          label={t('illustrations.shape')}
          value={shape}
          onChange={(e) => {
            setShape(IllustrationShape.parse(e.target.value));
          }}
        >
          {IllustrationShape.options.map((s) => (
            <option key={s} value={s}>
              {t(`illustrations.shapes.${s}`)}
            </option>
          ))}
        </SelectField>
      </div>
      <TextField
        label={t('illustrations.caption')}
        hint={t('illustrations.captionHint')}
        value={caption}
        maxLength={ILLUSTRATION_CAPTION_MAX}
        onChange={(e) => {
          setCaption(e.target.value);
        }}
      />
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
      <div className={`${ACTIONS} justify-between`}>
        <p className="min-w-0 flex-1 basis-40 text-xs text-muted">
          {available
            ? t('illustrations.quota', {
                service: t(`illustrations.services.${service || (services[0]?.id ?? 'openai')}`),
                used,
                limit,
              })
            : t('illustrations.noneLeft', { limit })}
        </p>
        <Button
          type="submit"
          variant="primary"
          disabled={!available || !description.trim() || create.isPending}
        >
          {t('illustrations.submit')}
        </Button>
      </div>
    </form>
  );
}
