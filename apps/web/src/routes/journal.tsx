import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { type SubmitEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RevealList } from '../book/book-panel.tsx';
import { useToast } from '../components/toast.tsx';
import {
  Button,
  cx,
  EmptyState,
  PageTitle,
  SelectField,
  Spinner,
  TextArea,
} from '../components/ui.tsx';
import { useLocale } from '../i18n/index.ts';
import { IllustrateDialog, type IllustrateDraft } from '../illustrations/illustrate-dialog.tsx';
import { IllustrationCard } from '../illustrations/illustration-card.tsx';
import { illustrationsQuery } from '../illustrations/queries.ts';
import { api, isFinalError } from '../lib/api.ts';
import { formatDate } from '../lib/format.ts';
import { AuthorLine, useTableSharing } from '../campaign/sharing.tsx';
import { adventureQuery, bookPlayQuery, journalQuery, keys, sessionQuery } from '../lib/queries.ts';
import type { Illustration, JournalEntry, Scene } from '../lib/types.ts';
import { QueryError } from './query-error.tsx';

const route = getRouteApi('/authed/shell/adventures/$adventureId/journal');

/** Descarga el registro firmado como JSON para verificarlo sin conexión. */
export function downloadJson(filename: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function EntryItem({
  entry,
  shared = false,
  canEdit = true,
}: {
  entry: JournalEntry;
  /** Mesa compartida: se muestra quién escribió la nota. */
  shared?: boolean;
  /** En una mesa compartida, cada cual cambia sus notas (el dueño, todas). */
  canEdit?: boolean;
}) {
  const { t } = useTranslation();
  const locale = useLocale();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [body, setBody] = useState(entry.body);
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: keys.journal(entry.adventureId) });

  const update = useMutation({
    mutationFn: () =>
      api('updateJournalEntry', { params: { entryId: entry.id }, body: { body: body.trim() } }),
    onSuccess: async () => {
      setEditing(false);
      await refresh();
    },
    onError: toast.fail,
  });
  const remove = useMutation({
    mutationFn: () => api('deleteJournalEntry', { params: { entryId: entry.id } }),
    onSuccess: refresh,
    onError: toast.fail,
  });

  return (
    <li className="gme-card flex flex-col gap-2 px-5 py-4">
      {shared ? <AuthorLine name={entry.authorName} /> : null}
      {editing ? (
        <TextArea
          label={t('journal.edit')}
          value={body}
          maxLength={10_000}
          onChange={(e) => {
            setBody(e.target.value);
          }}
        />
      ) : (
        <p className="whitespace-pre-wrap leading-relaxed">{entry.body}</p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <time dateTime={entry.createdAt} className="text-xs text-muted">
          {formatDate(entry.createdAt, locale)}
        </time>
        <span className={cx('ml-auto flex gap-1', !canEdit && 'hidden')}>
          {editing ? (
            <Button
              size="sm"
              variant="primary"
              disabled={!body.trim() || update.isPending}
              onClick={() => {
                update.mutate();
              }}
            >
              {t('app.save')}
            </Button>
          ) : null}
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setBody(entry.body);
              setEditing(!editing);
            }}
          >
            {editing ? t('app.cancel') : t('app.edit')}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            aria-label={t('journal.delete')}
            onClick={() => {
              if (window.confirm(t('journal.deleteConfirm'))) remove.mutate();
            }}
          >
            {t('app.delete')}
          </Button>
        </span>
      </div>
    </li>
  );
}

interface SceneGroup {
  scene: Scene | null;
  entries: JournalEntry[];
  illustrations: Illustration[];
}

/** Notas e ilustraciones por escena, en el orden de las escenas (lo suelto, al final). */
export function groupByScene(
  entries: readonly JournalEntry[],
  illustrations: readonly Illustration[],
  scenes: readonly Scene[],
): SceneGroup[] {
  const known = new Set(scenes.map((s) => s.id));
  const of = (scene: Scene | null): SceneGroup => {
    const here = (item: { sceneId: string | null }) =>
      scene ? item.sceneId === scene.id : item.sceneId === null || !known.has(item.sceneId);
    return { scene, entries: entries.filter(here), illustrations: illustrations.filter(here) };
  };
  return [...scenes.map(of), of(null)].filter(
    (g) => g.entries.length > 0 || g.illustrations.length > 0,
  );
}

export function JournalPage() {
  const { t } = useTranslation();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { adventureId } = route.useParams();
  const campaignId = queryClient.getQueryData(adventureQuery(adventureId).queryKey)?.campaign.id;
  const sharing = useTableSharing(campaignId);
  const me = useQuery(sessionQuery).data;
  const adventure = useQuery(adventureQuery(adventureId, sharing.live));
  const journal = useQuery(journalQuery(adventureId, sharing.liveExtra));
  const [body, setBody] = useState('');
  const [sceneId, setSceneId] = useState('');
  const illustrations =
    useQuery(illustrationsQuery(adventureId, sharing.liveExtra)).data?.illustrations ?? [];
  const [illustrating, setIllustrating] = useState<IllustrateDraft | null>(null);
  // Lo descubierto de una aventura de la biblioteca (D35) se queda en el diario.
  const reveals =
    useQuery({
      ...bookPlayQuery(adventureId, sharing.liveExtra),
      enabled: adventure.data?.book === true,
    }).data?.reveals ?? [];

  const create = useMutation({
    mutationFn: () =>
      api('createJournalEntry', {
        params: { adventureId },
        body: { body: body.trim(), ...(sceneId ? { sceneId } : {}) },
      }),
    onSuccess: async () => {
      setBody('');
      await queryClient.invalidateQueries({ queryKey: keys.journal(adventureId) });
    },
    onError: toast.fail,
  });

  const exportLog = useMutation({
    mutationFn: () => api('exportLog', { params: { adventureId } }),
    onSuccess: (log) => {
      downloadJson(`gme-log-${adventureId}.json`, log);
    },
    onError: toast.fail,
  });

  if (adventure.isPending || journal.isPending) return <Spinner label={t('app.loading')} />;
  if (!adventure.data || isFinalError(adventure.error))
    return <QueryError error={adventure.error} />;
  if (!journal.data || isFinalError(journal.error)) return <QueryError error={journal.error} />;
  const scenes = adventure.data.scenes;
  const groups = groupByScene(journal.data.entries, illustrations, scenes);
  const canEdit = (authorId: string) =>
    !sharing.shared ||
    authorId === me?.id ||
    sharing.members.some((m) => m.you && m.role === 'owner');
  /** Sin escena elegida, propone la última que ya tiene resumen. */
  const illustrate = () => {
    const scene =
      scenes.find((s) => s.id === sceneId) ?? scenes.findLast((s) => s.summary !== null);
    const style = illustrations.findLast((i) => i.style)?.style;
    setIllustrating({
      description: scene?.summary ?? scene?.expectedText ?? '',
      ...(scene ? { sceneId: scene.id } : {}),
      ...(style ? { style } : {}),
    });
  };

  const onSubmit = (event: SubmitEvent) => {
    event.preventDefault();
    if (body.trim()) create.mutate();
  };

  return (
    <>
      <PageTitle
        actions={
          <>
            <Link
              to="/adventures/$adventureId"
              params={{ adventureId }}
              className="rounded-lg border border-line bg-raised px-3.5 py-2 text-sm hover:border-accent"
            >
              {t('journal.back')}
            </Link>
            <Link
              to="/adventures/$adventureId/chronicle"
              params={{ adventureId }}
              className="rounded-lg border border-line bg-raised px-3.5 py-2 text-sm hover:border-accent"
            >
              <span aria-hidden="true">📖 </span>
              {t('chronicle.open')}
            </Link>
            <Button aria-haspopup="dialog" onClick={illustrate}>
              <span aria-hidden="true">🎨</span>
              {t('illustrations.open')}
            </Button>
            <Button
              title={t('journal.exportHint')}
              disabled={exportLog.isPending}
              onClick={() => {
                exportLog.mutate();
              }}
            >
              {t('journal.export')}
            </Button>
          </>
        }
      >
        {t('journal.title')} · {adventure.data.adventure.title}
      </PageTitle>

      <form onSubmit={onSubmit} className="gme-card mb-8 flex flex-col gap-3 px-5 py-4">
        <TextArea
          label={t('journal.add')}
          placeholder={t('journal.placeholder')}
          value={body}
          maxLength={10_000}
          onChange={(e) => {
            setBody(e.target.value);
          }}
        />
        <div className="flex flex-wrap items-end gap-3">
          <SelectField
            label={t('journal.scene', { number: '' }).trim()}
            value={sceneId}
            className="min-w-40"
            onChange={(e) => {
              setSceneId(e.target.value);
            }}
          >
            <option value="">{t('journal.noScene')}</option>
            {scenes.map((s) => (
              <option key={s.id} value={s.id}>
                {t('journal.scene', { number: s.number })}
              </option>
            ))}
          </SelectField>
          <Button type="submit" variant="primary" disabled={!body.trim() || create.isPending}>
            {t('app.add')}
          </Button>
        </div>
      </form>

      {reveals.length > 0 ? (
        <section className="mb-8" aria-labelledby="journal-book">
          <h2 id="journal-book" className="mb-3 font-display text-xl font-semibold">
            {t('book.journalTitle')}
          </h2>
          <RevealList reveals={reveals} />
        </section>
      ) : null}

      {groups.length === 0 ? (
        <EmptyState title={t('journal.empty')} />
      ) : (
        <div className="flex flex-col gap-8">
          {groups.map((group) => (
            <section key={group.scene?.id ?? 'loose'}>
              <h2 className="mb-3 font-display text-xl font-semibold">
                {group.scene
                  ? t('journal.scene', { number: group.scene.number })
                  : t('journal.noScene')}
                {group.scene?.summary ? (
                  <span className="ml-2 text-base font-normal text-muted">
                    {group.scene.summary}
                  </span>
                ) : null}
              </h2>
              {group.illustrations.length > 0 ? (
                <div
                  className={cx(
                    'mb-3 grid grid-cols-1 gap-3',
                    group.illustrations.length > 1 && 'sm:grid-cols-2',
                  )}
                >
                  {group.illustrations.map((illustration) => (
                    <IllustrationCard
                      key={illustration.id}
                      campaignId={adventure.data.campaign.id}
                      illustration={illustration}
                      canEdit={canEdit(illustration.authorId)}
                    />
                  ))}
                </div>
              ) : null}
              <ul className="flex flex-col gap-3">
                {group.entries.map((entry) => (
                  <EntryItem
                    key={entry.id}
                    entry={entry}
                    shared={sharing.shared}
                    canEdit={canEdit(entry.authorId)}
                  />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
      <IllustrateDialog
        draft={illustrating}
        campaignId={adventure.data.campaign.id}
        adventureId={adventureId}
        onClose={() => {
          setIllustrating(null);
        }}
      />
    </>
  );
}
