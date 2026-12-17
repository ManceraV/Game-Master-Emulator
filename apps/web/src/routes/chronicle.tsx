/** La crónica (D33, docs/14): la aventura como libro, para leerla o guardarla en PDF. */
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useTableSharing } from '../campaign/sharing.tsx';
import { chapterAnchor, coverPicture } from '../chronicle/book.ts';
import { Chapter, Note } from '../chronicle/chapter.tsx';
import { useBookPrefs } from '../chronicle/prefs.ts';
import { printBook } from '../chronicle/print.ts';
import { chronicleQuery } from '../chronicle/queries.ts';
import { Button, Checkbox, cx, EmptyState, PageTitle, Spinner } from '../components/ui.tsx';
import { useLocale } from '../i18n/index.ts';
import { illustrationImageUrl } from '../illustrations/queries.ts';
import { isFinalError } from '../lib/api.ts';
import { formatDay } from '../lib/format.ts';
import type { Chronicle } from '../lib/types.ts';
import { PortraitAvatar } from '../portraits/portrait.tsx';
import { portraitsQuery } from '../portraits/queries.ts';
import { QueryError } from './query-error.tsx';

const route = getRouteApi('/authed/shell/adventures/$adventureId/chronicle');

/** Con menos capítulos, el índice estorba más de lo que ayuda. */
const INDEX_FROM = 3;

function Cover({ book }: { book: Chronicle }) {
  const { t } = useTranslation();
  const locale = useLocale();
  const portraits = useQuery(portraitsQuery(book.campaign.id)).data?.portraits ?? [];
  const picture = coverPicture(book);
  const { startedAt, endedAt } = book;
  const start = startedAt && formatDay(startedAt, locale);
  const end = endedAt && formatDay(endedAt, locale);
  return (
    <header className="gme-book-cover">
      {book.campaign.title !== book.adventure.title ? (
        <p className="gme-book-number">{book.campaign.title}</p>
      ) : null}
      <h2 className="text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
        {book.adventure.title}
      </h2>
      {start ? (
        <p className="text-sm text-muted italic">
          {end && end !== start ? t('chronicle.dates', { start, end }) : start}
        </p>
      ) : null}
      {picture ? (
        <img
          src={illustrationImageUrl(picture.illustrationId)}
          alt=""
          width={picture.width ?? undefined}
          height={picture.height ?? undefined}
          className="mt-4 w-full rounded-sm"
        />
      ) : null}
      {book.heroes.length > 0 ? (
        <ul
          aria-label={t('chronicle.heroes')}
          className="mt-6 flex flex-wrap justify-center gap-x-8 gap-y-4"
        >
          {book.heroes.map((hero) => (
            <li key={hero.id} className="flex w-36 flex-col items-center gap-1">
              <PortraitAvatar
                name={hero.name}
                portrait={portraits.find((p) => p.characterId === hero.id)}
                size="lg"
              />
              <span className="font-semibold">{hero.name}</span>
              {hero.concept ? (
                <span className="text-xs text-muted italic">{hero.concept}</span>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </header>
  );
}

function Index({ book }: { book: Chronicle }) {
  const { t } = useTranslation();
  if (book.chapters.length < INDEX_FROM) return null;
  return (
    <nav aria-labelledby="book-index" className="gme-book-index">
      <h2 id="book-index" className="gme-book-number">
        {t('chronicle.index')}
      </h2>
      <ol>
        {book.chapters.map((chapter) => {
          const title = chapter.version === 'polished' ? chapter.polished?.title : null;
          return (
            <li key={chapter.sceneId ?? 'prologue'}>
              <a href={`#${chapterAnchor(chapter)}`} className="hover:underline">
                {chapter.number === null
                  ? t('chronicle.prologue')
                  : t('chronicle.chapter', { number: chapter.number })}
                {title ? <span className="text-muted italic"> · {title}</span> : null}
              </a>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export function ChroniclePage() {
  const { t } = useTranslation();
  const locale = useLocale();
  const { adventureId } = route.useParams();
  const book = useQuery(chronicleQuery(adventureId, locale));
  const sharing = useTableSharing(book.data?.campaign.id);
  // Sin el canal en vivo, en una mesa compartida se vuelve a pedir cada poco.
  useQuery({
    ...chronicleQuery(adventureId, locale, sharing.liveExtra),
    enabled: book.data !== undefined,
  });
  const [prefs, setPrefs] = useBookPrefs();
  const [printing, setPrinting] = useState(false);
  const page = useRef<HTMLElement>(null);

  if (book.isPending) return <Spinner label={t('app.loading')} />;
  if (!book.data || isFinalError(book.error)) return <QueryError error={book.error} />;
  const { adventure, chapters, loose } = book.data;
  const canWrite = sharing.members.some((m) => m.you && m.role !== 'viewer');
  const has = (type: 'moment' | 'note') =>
    chapters.some((c) => c.blocks.some((b) => b.type === type)) ||
    (type === 'note' && loose.length > 0);
  const dice = prefs.dice && has('moment');

  const print = async () => {
    if (!page.current) return;
    setPrinting(true);
    try {
      await printBook(page.current, `${adventure.title} · ${t('chronicle.title')}`);
    } finally {
      setPrinting(false);
    }
  };

  return (
    <>
      <div className="print:hidden">
        <PageTitle
          actions={
            <>
              <Link
                to="/adventures/$adventureId/journal"
                params={{ adventureId }}
                className="rounded-lg border border-line bg-raised px-3.5 py-2 text-sm hover:border-accent"
              >
                {t('chronicle.toJournal')}
              </Link>
              {chapters.length > 0 ? (
                <Button variant="primary" disabled={printing} onClick={() => void print()}>
                  {t(printing ? 'chronicle.printing' : 'chronicle.print')}
                </Button>
              ) : null}
            </>
          }
        >
          {t('chronicle.title')} · {adventure.title}
        </PageTitle>
        <div className="mb-6 flex flex-wrap gap-x-6 gap-y-2 empty:hidden">
          {has('moment') ? (
            <Checkbox
              label={t('chronicle.showDice')}
              checked={prefs.dice}
              onChange={(e) => {
                setPrefs({ dice: e.target.checked });
              }}
            />
          ) : null}
          {has('note') ? (
            <Checkbox
              label={t('chronicle.showNotes')}
              checked={prefs.notes}
              onChange={(e) => {
                setPrefs({ notes: e.target.checked });
              }}
            />
          ) : null}
        </div>
      </div>
      {chapters.length === 0 ? (
        <EmptyState title={t('chronicle.empty')}>{t('chronicle.emptyHint')}</EmptyState>
      ) : (
        <article ref={page} className={cx('gme-book', dice && 'gme-book-margins')}>
          <Cover book={book.data} />
          <Index book={book.data} />
          {chapters.map((chapter) => (
            <Chapter
              key={chapter.sceneId ?? 'prologue'}
              chapter={chapter}
              adventure={adventure}
              prefs={prefs}
              canWrite={canWrite}
            />
          ))}
          {prefs.notes && loose.length > 0 ? (
            <section className="gme-book-chapter">
              <header className="mb-6 text-center">
                <h2>{t('chronicle.loose')}</h2>
              </header>
              <div className="gme-book-prose">
                {loose.map((b) => (b.type === 'note' ? <Note key={b.entryId} note={b} /> : null))}
              </div>
            </section>
          ) : null}
        </article>
      )}
    </>
  );
}
