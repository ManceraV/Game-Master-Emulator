/**
 * La biblioteca de aventuras pre-hechas (D35, docs/13): subir, reemplazar, borrar y empezar a jugar.
 * Cada cuenta ve solo las suyas. De una aventura aquí se ve la ficha: lo demás se descubre jugando.
 */
import { BOOK_MAX_BYTES } from '@gme/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { TFunction } from 'i18next';
import { Link } from '@tanstack/react-router';
import { type ChangeEvent, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useToast } from '../components/toast.tsx';
import {
  ActionsMenu,
  Badge,
  Button,
  Dialog,
  EmptyState,
  PageTitle,
  Spinner,
} from '../components/ui.tsx';
import { useLocale } from '../i18n/index.ts';
import { api, ApiClientError, isApiClientError } from '../lib/api.ts';
import { formatDate } from '../lib/format.ts';
import { keys, libraryQuery } from '../lib/queries.ts';
import type { BookSummary } from '../lib/types.ts';
import { QueryError } from '../routes/query-error.tsx';
import { BookStartDialog, HeroesFor } from './start-dialog.tsx';

interface Problem {
  path: string;
  message: string;
}
/** Lo que falla en un archivo, para enseñarlo entero. */
interface Failure {
  name: string;
  message: string;
  problems: Problem[];
  total: number;
}

const MB = 1024 * 1024;
/** «340 KB» o «3.2 MB»: una aventura sin imágenes pesa muy poco. */
const size = (bytes: number) =>
  bytes < MB
    ? `${String(Math.max(1, Math.round(bytes / 1024)))} KB`
    : `${(bytes / MB).toFixed(1)} MB`;

/** Lee el archivo elegido. Lo revisa el servidor; aquí solo lo que no hace falta mandar. */
async function readFile(file: File, t: TFunction) {
  if (file.size > BOOK_MAX_BYTES) {
    throw new ApiClientError(
      413,
      'BAD_REQUEST',
      t('library.tooBig', { size: size(BOOK_MAX_BYTES) }),
    );
  }
  try {
    return JSON.parse(await file.text()) as Record<string, unknown>;
  } catch {
    throw new ApiClientError(400, 'BAD_REQUEST', t('library.notJson'));
  }
}

function failureOf(name: string, error: unknown): Failure | null {
  if (!isApiClientError(error) || error.status >= 500) return null;
  const problems = Array.isArray(error.details?.['problems'])
    ? (error.details['problems'] as Problem[])
    : [];
  const total = typeof error.details?.['total'] === 'number' ? error.details['total'] : 0;
  return { name, message: error.message, problems, total };
}

function BookCard({
  book,
  onReplace,
}: {
  book: BookSummary;
  onReplace: (book: BookSummary) => void;
}) {
  const { t } = useTranslation();
  const locale = useLocale();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [starting, setStarting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const remove = useMutation({
    mutationFn: () => api('deleteBook', { params: { bookId: book.id } }),
    onSuccess: () => {
      setDeleting(false);
      toast.notify(t('library.deleted'));
      void queryClient.invalidateQueries({ queryKey: keys.library });
    },
    onError: toast.fail,
  });

  return (
    <li className="gme-card flex flex-col gap-3 px-5 py-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-display text-xl font-semibold">{book.title}</h2>
          {book.credit ? <p className="text-xs text-muted">{book.credit}</p> : null}
        </div>
        <ActionsMenu
          label={t('library.menu', { title: book.title })}
          actions={[
            {
              label: t('library.replace'),
              run: () => {
                onReplace(book);
              },
            },
            {
              label: t('library.delete'),
              danger: true,
              run: () => {
                setDeleting(true);
              },
            },
          ]}
        />
      </div>
      <div className="flex flex-wrap gap-1.5">
        <Badge>{book.system || t(`library.rulesets.${book.ruleset}`)}</Badge>
        <Badge>
          <HeroesFor book={book} />
        </Badge>
        <Badge>{t('library.scenes', { count: book.scenes })}</Badge>
      </div>
      <p className="text-sm whitespace-pre-line">{book.synopsis}</p>
      {book.pregens.length > 0 ? (
        <p className="text-sm">
          <span className="font-medium">{t('library.pregens')}: </span>
          {book.pregens.map((p) => p.name).join(', ')}
        </p>
      ) : null}
      {book.playing.length > 0 ? (
        <div className="text-sm">
          <p className="font-medium">{t('library.playingIn')}</p>
          <ul className="flex flex-col gap-1">
            {book.playing.map((p) => (
              <li key={p.adventureId}>
                <Link
                  to="/adventures/$adventureId"
                  params={{ adventureId: p.adventureId }}
                  className="text-accent underline-offset-2 hover:underline"
                >
                  {p.campaign} · {p.title}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <p className="text-xs text-muted">
        {size(book.bytes)} · {t('library.updated', { date: formatDate(book.updatedAt, locale) })}
      </p>
      <div className="mt-auto">
        <Button
          variant="primary"
          onClick={() => {
            setStarting(true);
          }}
        >
          {t('library.play')}
        </Button>
      </div>
      {starting ? (
        <BookStartDialog
          book={book}
          open
          onClose={() => {
            setStarting(false);
          }}
        />
      ) : null}
      <Dialog
        open={deleting}
        onClose={() => {
          setDeleting(false);
        }}
        title={t('library.deleteTitle', { title: book.title })}
        footer={
          <>
            <Button
              onClick={() => {
                setDeleting(false);
              }}
            >
              {t('app.cancel')}
            </Button>
            <Button
              variant="danger"
              disabled={remove.isPending}
              onClick={() => {
                remove.mutate();
              }}
            >
              {t('library.delete')}
            </Button>
          </>
        }
      >
        <p className="text-sm">{t('library.deleteBody')}</p>
      </Dialog>
    </li>
  );
}

export function LibraryPage() {
  const { t } = useTranslation();
  const toast = useToast();
  const queryClient = useQueryClient();
  const query = useQuery(libraryQuery);
  const input = useRef<HTMLInputElement>(null);
  /** Con un libro, el archivo elegido lo reemplaza; sin él, es uno nuevo. */
  const [replacing, setReplacing] = useState<BookSummary | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  /** Archivo de una aventura que ya está: se ofrece reemplazarla. */
  const [twin, setTwin] = useState<{ bookId: string; file: Record<string, unknown> } | null>(null);

  const done = (title: string, replaced: boolean) => {
    setFailure(null);
    setTwin(null);
    toast.notify(replaced ? t('library.replaced', { title }) : t('library.uploaded', { title }));
    void queryClient.invalidateQueries({ queryKey: keys.library });
  };
  const send = useMutation({
    mutationFn: async ({ file, bookId }: { file: Record<string, unknown>; bookId?: string }) =>
      bookId
        ? api('replaceBook', { params: { bookId }, body: { file } })
        : api('uploadBook', { body: { file } }),
    onSuccess: (book, { bookId }) => {
      done(book.title, bookId !== undefined);
    },
  });

  const pick = (book: BookSummary | null) => {
    setReplacing(book);
    input.current?.click();
  };
  const onFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const chosen = event.target.files?.[0];
    event.target.value = '';
    if (!chosen) return;
    setFailure(null);
    let file: Record<string, unknown> | null = null;
    try {
      file = await readFile(chosen, t);
      await send.mutateAsync({ file, ...(replacing && { bookId: replacing.id }) });
    } catch (error) {
      const bookId = isApiClientError(error) ? error.details?.['bookId'] : undefined;
      if (file && isApiClientError(error) && error.status === 409 && typeof bookId === 'string') {
        setTwin({ bookId, file });
        return;
      }
      const failed = failureOf(chosen.name, error);
      if (failed) setFailure(failed);
      else toast.fail(error);
    }
  };

  const upload = (
    <Button
      variant="primary"
      disabled={send.isPending}
      onClick={() => {
        pick(null);
      }}
    >
      {send.isPending ? t('library.uploading') : t('library.upload')}
    </Button>
  );

  if (query.isPending) return <Spinner label={t('app.loading')} />;
  if (query.isError) return <QueryError error={query.error} onRetry={() => void query.refetch()} />;
  const { books } = query.data;

  return (
    <>
      <PageTitle actions={upload}>{t('library.title')}</PageTitle>
      <input
        ref={input}
        type="file"
        accept="application/json,.json"
        className="hidden"
        aria-label={t('library.upload')}
        onChange={(event) => void onFile(event)}
      />
      <p className="mb-6 max-w-2xl text-sm text-muted">{t('library.intro')}</p>
      {failure ? (
        <section role="alert" className="gme-card mb-6 border-danger px-5 py-4">
          <h2 className="font-display text-lg font-semibold">
            {t('library.problemsTitle', { name: failure.name })}
          </h2>
          <p className="text-sm">{failure.message}</p>
          {failure.problems.length > 0 ? (
            <ul className="mt-2 flex list-disc flex-col gap-1 pl-5 text-sm">
              {failure.problems.map((p) => (
                <li key={`${p.path}:${p.message}`}>
                  <code className="text-xs">{p.path || '·'}</code> {p.message}
                </li>
              ))}
            </ul>
          ) : null}
          {failure.total > failure.problems.length ? (
            <p className="mt-1 text-xs text-muted">
              {t('library.problemsMore', { count: failure.total - failure.problems.length })}
            </p>
          ) : null}
        </section>
      ) : null}
      {books.length === 0 ? (
        <EmptyState title={t('library.emptyTitle')} action={upload}>
          {t('library.emptyBody')}
        </EmptyState>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {books.map((book) => (
            <BookCard key={book.id} book={book} onReplace={pick} />
          ))}
        </ul>
      )}
      <Dialog
        open={twin !== null}
        onClose={() => {
          setTwin(null);
        }}
        title={t('library.existsTitle')}
        footer={
          <>
            <Button
              onClick={() => {
                setTwin(null);
              }}
            >
              {t('app.cancel')}
            </Button>
            <Button
              variant="primary"
              disabled={send.isPending}
              onClick={() => {
                if (twin) {
                  send.mutate(twin, {
                    onError: (error) => {
                      setTwin(null);
                      setFailure(failureOf('', error));
                    },
                  });
                }
              }}
            >
              {t('library.replaceIt')}
            </Button>
          </>
        }
      >
        <p className="text-sm">{t('library.existsBody')}</p>
      </Dialog>
    </>
  );
}
