/** Pulir un capítulo: pedírselo a Claude en su chat o escribirlo a mano a partir de lo jugado. */
import { CHAPTER_BODY_MAX, CHAPTER_TITLE_MAX } from '@gme/contracts';
import { type SubmitEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useToast } from '../components/toast.tsx';
import { Button, Dialog, TextArea, TextField } from '../components/ui.tsx';
import type { ChronicleChapter } from '../lib/types.ts';
import { type ChapterScene, picturesOf, playedText } from './book.ts';
import { useChapterChanges } from './queries.ts';

export function ChapterDialog({
  chapter,
  scene,
  adventure,
  onClose,
}: {
  chapter: ChronicleChapter;
  scene: ChapterScene;
  adventure: { id: string; title: string };
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const { update, remove } = useChapterChanges(adventure.id, scene.id);
  const { polished } = chapter;
  const { number } = scene;
  const [title, setTitle] = useState(polished?.title ?? '');
  const [body, setBody] = useState(() =>
    (polished?.body ?? playedText(chapter)).slice(0, CHAPTER_BODY_MAX),
  );
  const phrase = t('chronicle.phrase', { number, title: adventure.title });
  const pending = update.isPending || remove.isPending;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(phrase);
      toast.notify(t('chronicle.copied'));
    } catch {
      // Sin permiso de portapapeles: la frase se puede seleccionar en pantalla.
    }
  };
  const onSubmit = (event: SubmitEvent) => {
    event.preventDefault();
    update.mutate({ title: title.trim(), body: body.trim() }, { onSuccess: onClose });
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={t(polished ? 'chronicle.editLabel' : 'chronicle.polishLabel', { number })}
      className="w-[min(46rem,calc(100vw-1.5rem))]!"
    >
      <section className="mb-5 flex flex-col gap-2 rounded-xl border border-line bg-raised px-4 py-3">
        <h3 className="font-display font-semibold">{t('chronicle.askTitle')}</h3>
        <p className="text-sm text-muted">{t('chronicle.askHint')}</p>
        <div className="flex flex-wrap items-center gap-2">
          <q className="min-w-0 flex-1 basis-60 text-sm select-all">{phrase}</q>
          <Button size="sm" onClick={() => void copy()}>
            {t('chronicle.copy')}
          </Button>
        </div>
      </section>
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <h3 className="font-display font-semibold">{t('chronicle.handTitle')}</h3>
        <TextField
          data-autofocus
          label={t('chronicle.titleLabel')}
          value={title}
          maxLength={CHAPTER_TITLE_MAX}
          onChange={(e) => {
            setTitle(e.target.value);
          }}
        />
        <TextArea
          label={t('chronicle.textLabel')}
          hint={
            picturesOf(chapter).length > 0
              ? `${t('chronicle.textHint')} ${t('chronicle.pictureHint')}`
              : t('chronicle.textHint')
          }
          value={body}
          rows={14}
          maxLength={CHAPTER_BODY_MAX}
          className="font-display"
          onChange={(e) => {
            setBody(e.target.value);
          }}
        />
        <div className="flex flex-wrap justify-end gap-2">
          {polished ? (
            <Button
              variant="danger"
              className="mr-auto"
              disabled={pending}
              onClick={() => {
                if (window.confirm(t('chronicle.removeConfirm')))
                  remove.mutate(undefined, { onSuccess: onClose });
              }}
            >
              {t('chronicle.remove')}
            </Button>
          ) : null}
          <Button type="submit" variant="primary" disabled={pending || !body.trim()}>
            {t('app.save')}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
