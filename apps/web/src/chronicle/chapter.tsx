/** Un capítulo del libro: lo jugado o la versión pulida, con los momentos clave al margen (D33). */
import { chapterParts } from '@gme/content';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, cx } from '../components/ui.tsx';
import { illustrationImageUrl } from '../illustrations/queries.ts';
import type { ChronicleBlock, ChronicleChapter } from '../lib/types.ts';
import {
  chapterAnchor,
  type ChapterScene,
  isTold,
  type Moment,
  momentsOf,
  paragraphs,
  type Picture,
  picturesOf,
  sceneOf,
} from './book.ts';
import { ChapterDialog } from './chapter-dialog.tsx';
import type { BookPrefs } from './prefs.ts';
import { useChapterChanges } from './queries.ts';
import { SignMark } from './sign.tsx';

function MomentNote({ moment }: { moment: Moment }) {
  const { t } = useTranslation();
  return (
    <p className="gme-moment" data-sign={moment.sign}>
      <SignMark sign={moment.sign} />
      <span>
        <span className="sr-only">{t(`chronicle.signs.${moment.sign}`)}: </span>
        {moment.text}
      </span>
    </p>
  );
}

function PictureFigure({ picture }: { picture: Picture }) {
  const { width, height } = picture;
  const upright = width !== null && height !== null && height > width;
  return (
    <figure className={cx('gme-book-figure', upright && 'max-w-sm')}>
      <img
        src={illustrationImageUrl(picture.illustrationId)}
        alt=""
        width={width ?? undefined}
        height={height ?? undefined}
        loading="lazy"
        decoding="async"
      />
      <figcaption>{picture.caption}</figcaption>
    </figure>
  );
}

export function Note({ note }: { note: Extract<ChronicleBlock, { type: 'note' }> }) {
  const { t } = useTranslation();
  return (
    <aside className="gme-book-note">
      <p className="gme-book-note-by">
        {note.authorName ? t('chronicle.noteBy', { name: note.authorName }) : t('chronicle.note')}
      </p>
      <p className="whitespace-pre-wrap">{note.text}</p>
    </aside>
  );
}

function Played({ chapter, prefs }: { chapter: ChronicleChapter; prefs: BookPrefs }) {
  const { t } = useTranslation();
  const told = isTold(chapter);
  const visible = chapter.blocks.filter(
    (b) => (prefs.dice || b.type !== 'moment') && (prefs.notes || b.type !== 'note'),
  );
  const onlyDice = !chapter.summary && chapter.blocks.every((b) => b.type === 'moment');
  return (
    <>
      {chapter.summary ? (
        <div className={told ? 'gme-book-epigraph' : 'gme-book-prose'}>
          {paragraphs(chapter.summary).map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </div>
      ) : null}
      {onlyDice ? <p className="text-sm text-muted italic">{t('chronicle.onlyDice')}</p> : null}
      <div className="gme-book-prose">
        {visible.map((block) => {
          switch (block.type) {
            case 'moment':
              return <MomentNote key={block.eventId} moment={block} />;
            case 'note':
              return <Note key={block.entryId} note={block} />;
            case 'illustration':
              return <PictureFigure key={block.illustrationId} picture={block} />;
            case 'narration':
              return block.lines.flatMap(({ speaker, text }, line) =>
                paragraphs(text).map((p, i) => (
                  <p key={`${block.eventId}-${String(line)}-${String(i)}`}>
                    {speaker !== null && i === 0 ? (
                      <span className="gme-book-speaker">{speaker}</span>
                    ) : null}
                    {p}
                  </p>
                )),
              );
          }
        })}
      </div>
    </>
  );
}

function Polished({
  body,
  chapter,
  dice,
}: {
  body: string;
  chapter: ChronicleChapter;
  dice: boolean;
}) {
  const pictures = picturesOf(chapter);
  const moments = dice ? momentsOf(chapter) : [];
  return (
    <div className="gme-book-polished">
      <div className="gme-book-prose">
        {chapterParts(body, pictures.length).map((part, i) => {
          if (part.type === 'break')
            return (
              <p key={i} className="gme-book-break" aria-hidden="true">
                ⁂
              </p>
            );
          if (part.type === 'text') return <p key={i}>{part.text}</p>;
          const picture = pictures[part.index];
          return picture ? <PictureFigure key={i} picture={picture} /> : null;
        })}
      </div>
      {/* Este texto no dice en qué momento salió cada tirada: van juntas. */}
      {moments.length > 0 ? (
        <div className="gme-moment-list">
          {moments.map((m) => (
            <MomentNote key={m.eventId} moment={m} />
          ))}
        </div>
      ) : null}
    </div>
  );
}

function VersionSwitch({
  chapter,
  adventureId,
  scene,
}: {
  chapter: ChronicleChapter;
  adventureId: string;
  scene: ChapterScene;
}) {
  const { t } = useTranslation();
  const { update } = useChapterChanges(adventureId, scene.id);
  return (
    <div
      role="group"
      aria-label={t('chronicle.version', { number: scene.number })}
      className="flex rounded-lg border border-line p-0.5"
    >
      {(['played', 'polished'] as const).map((version) => (
        <button
          key={version}
          type="button"
          aria-pressed={chapter.version === version}
          disabled={update.isPending}
          onClick={() => {
            if (chapter.version !== version) update.mutate({ version });
          }}
          className={cx(
            'rounded-md px-2.5 py-1 text-xs',
            chapter.version === version ? 'bg-raised text-ink' : 'text-muted hover:text-ink',
          )}
        >
          {t(`chronicle.versions.${version}`)}
        </button>
      ))}
    </div>
  );
}

export function Chapter({
  chapter,
  adventure,
  prefs,
  canWrite,
}: {
  chapter: ChronicleChapter;
  adventure: { id: string; title: string };
  prefs: BookPrefs;
  canWrite: boolean;
}) {
  const { t } = useTranslation();
  const [polishing, setPolishing] = useState(false);
  const { polished, number, version } = chapter;
  const scene = canWrite ? sceneOf(chapter) : null;
  const reading = version === 'polished' ? polished : null;
  const heading = number === null ? t('chronicle.prologue') : t('chronicle.chapter', { number });
  return (
    <section id={chapterAnchor(chapter)} className="gme-book-chapter">
      <header className="mb-6 text-center">
        {reading?.title ? (
          <h2 aria-label={`${heading}: ${reading.title}`}>
            <span className="gme-book-number">{heading}</span>
            {reading.title}
          </h2>
        ) : (
          <h2>{heading}</h2>
        )}
        {scene ? (
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2 font-sans print:hidden">
            {polished ? (
              <VersionSwitch chapter={chapter} adventureId={adventure.id} scene={scene} />
            ) : null}
            <Button
              size="sm"
              variant="ghost"
              aria-haspopup="dialog"
              aria-label={t(polished ? 'chronicle.editLabel' : 'chronicle.polishLabel', {
                number: scene.number,
              })}
              onClick={() => {
                setPolishing(true);
              }}
            >
              {t(polished ? 'chronicle.edit' : 'chronicle.polish')}
            </Button>
          </div>
        ) : null}
        {reading?.stale ? (
          <p className="mt-2 font-sans text-xs text-muted print:hidden">{t('chronicle.stale')}</p>
        ) : null}
      </header>
      {reading ? (
        <Polished body={reading.body} chapter={chapter} dice={prefs.dice} />
      ) : (
        <Played chapter={chapter} prefs={prefs} />
      )}
      {polishing && scene ? (
        <ChapterDialog
          chapter={chapter}
          scene={scene}
          adventure={adventure}
          onClose={() => {
            setPolishing(false);
          }}
        />
      ) : null}
    </section>
  );
}
