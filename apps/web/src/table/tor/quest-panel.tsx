/**
 * Misiones de Mecenas de Strider Mode en la Mesa (docs/07 §Misiones): el aviso de la misión en curso
 * y el panel «Misión». Sin misión, la mesa elige Mecenas (si la Compañía no tiene, ese pasa a serlo)
 * y pide una de sus seis: la que elija, la del dado o la siguiente que no cumplió. Con misión, el
 * panel muestra el encargo y sus preguntas (la Tabla del Saber puede inspirar las respuestas), las
 * notas de la mesa y el final: cumplida o abandonada.
 */
import { torQuest } from '@gme/content';
import { TOR_PATRONS, TOR_QUEST_COUNT, type TorPatron } from '@gme/engine';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useToast } from '../../components/toast.tsx';
import { Button, cx, Dialog, TextArea } from '../../components/ui.tsx';
import { useLocale } from '../../i18n/index.ts';
import { api } from '../../lib/api.ts';
import { safeExplain } from '../../lib/plain-safe.ts';
import { keys } from '../../lib/queries.ts';
import type { TorCompany } from '../../lib/types.ts';
import { OptionCard, useTorNames } from '../../tor/ui.tsx';
import type { TorRun } from './tor-tools.tsx';

const ignore = () => undefined;

type Quest = NonNullable<TorCompany['quest']>;

interface PlayProps {
  company: TorCompany;
  adventureId: string;
  run: TorRun;
  pending: boolean;
}

const QUESTS = Array.from({ length: TOR_QUEST_COUNT }, (_, i) => i + 1);

// ── Aviso en la Mesa ───────────────────────────────────────────────────────

export function QuestBanner({ company, onOpen }: { company: TorCompany; onOpen: () => void }) {
  const { t } = useTranslation();
  const { name, locale } = useTorNames();
  const q = company.quest;
  if (!q) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line px-3 py-2">
      <p className="min-w-0 text-sm">
        <span aria-hidden="true" className="mr-1.5 text-accent">
          ⚑
        </span>
        <span className="font-semibold">
          {t('tor.quest.banner', { patron: name('patrons', q.patron) })}
        </span>{' '}
        {torQuest(q.patron, q.number, locale).task}
      </p>
      <Button size="sm" aria-haspopup="dialog" onClick={onOpen}>
        {t('tor.quest.open')}
      </Button>
    </div>
  );
}

// ── Diálogo ────────────────────────────────────────────────────────────────

export function QuestDialog({
  open,
  onClose,
  ...props
}: PlayProps & { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const locale = useLocale();
  const { run } = props;
  const [last, setLast] = useState<readonly string[]>([]);
  /** Cada paso deja su resultado a la vista; al terminar la misión, el panel se cierra. */
  const act = useCallback<TorRun>(
    async (name, args) => {
      const response = await run(name, args);
      setLast(response.events.map((e) => safeExplain(e, locale)));
      if (name === 'torQuestEnd') {
        setLast([]);
        onClose();
      }
      return response;
    },
    [run, locale, onClose],
  );
  const quest = props.company.quest;
  return (
    <Dialog
      open={open}
      onClose={() => {
        setLast([]);
        onClose();
      }}
      placement="side"
      title={quest ? t('tor.quest.title') : t('tor.quest.startTitle')}
    >
      <div className="flex flex-col gap-4">
        {last.length > 0 ? (
          <div aria-live="polite" className="rounded-lg border border-line bg-raised px-3 py-2">
            {last.map((line) => (
              <p key={line} className="text-sm">
                {line}
              </p>
            ))}
          </div>
        ) : null}
        {quest ? (
          <QuestPanel {...props} run={act} quest={quest} />
        ) : (
          <StartForm {...props} run={act} />
        )}
      </div>
    </Dialog>
  );
}

// ── Pedir una misión ───────────────────────────────────────────────────────

function StartForm({ company, adventureId, run, pending }: PlayProps) {
  const { t } = useTranslation();
  const { name, description, locale } = useTorNames();
  const [patron, setPatron] = useState<TorPatron>(company.patron ?? 'gandalf');
  const [picked, setPicked] = useState<number | null>(null);
  const done = new Set(company.questsDone.filter((q) => q.patron === patron).map((q) => q.number));
  const next = QUESTS.find((n) => !done.has(n));
  const start = (body: { how: 'pick' | 'roll' | 'next'; number?: number }) => {
    void run('torQuestStart', {
      params: { adventureId },
      body: { patron, ...body },
    }).then(ignore, ignore);
  };
  const blocked = pending || company.combat !== null;
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted">{t('tor.quest.explain')}</p>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">{t('tor.quest.patron')}</legend>
        <div
          role="radiogroup"
          aria-label={t('tor.quest.patron')}
          className="grid grid-cols-1 gap-2 sm:grid-cols-2"
        >
          {TOR_PATRONS.map((p) => (
            <OptionCard
              key={p}
              selected={patron === p}
              onSelect={() => {
                setPatron(p);
                setPicked(null);
              }}
              title={name('patrons', p)}
              {...(company.patron === p ? { aside: t('tor.quest.ours') } : {})}
            >
              {description('patrons', p)}
            </OptionCard>
          ))}
        </div>
        {company.patron === null ? (
          <p className="text-xs text-muted">{t('tor.quest.adopt')}</p>
        ) : null}
      </fieldset>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">
          {t('tor.quest.quests', { patron: name('patrons', patron) })}
        </legend>
        <div
          role="radiogroup"
          aria-label={t('tor.quest.quests', { patron: name('patrons', patron) })}
          className="flex flex-col gap-2"
        >
          {QUESTS.map((n) => {
            const quest = torQuest(patron, n, locale);
            return (
              <OptionCard
                key={n}
                selected={picked === n}
                onSelect={() => {
                  setPicked(n);
                }}
                title={`${String(n)}. ${quest.task}`}
                {...(done.has(n) ? { aside: t('tor.quest.done') } : {})}
              >
                {quest.questions.join(' ')}
              </OptionCard>
            );
          })}
        </div>
      </fieldset>
      {company.combat ? <p className="text-sm text-no">{t('tor.quest.inCombat')}</p> : null}
      <div className="flex flex-wrap justify-end gap-2">
        <Button
          disabled={blocked || next === undefined}
          title={t('tor.quest.nextHint')}
          onClick={() => {
            start({ how: 'next' });
          }}
        >
          {next === undefined ? t('tor.quest.noNext') : t('tor.quest.next', { n: next })}
        </Button>
        <Button
          disabled={blocked}
          title={t('tor.quest.rollHint')}
          onClick={() => {
            start({ how: 'roll' });
          }}
        >
          {t('tor.quest.roll')}
        </Button>
        <Button
          variant="primary"
          disabled={blocked || picked === null}
          onClick={() => {
            if (picked !== null) start({ how: 'pick', number: picked });
          }}
        >
          {t('tor.quest.pick')}
        </Button>
      </div>
    </div>
  );
}

// ── La misión en curso ─────────────────────────────────────────────────────

function QuestPanel({ company, adventureId, run, pending, quest }: PlayProps & { quest: Quest }) {
  const { t } = useTranslation();
  const { name, locale } = useTorNames();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [notes, setNotes] = useState(quest.notes);
  const [abandoning, setAbandoning] = useState(false);
  const text = torQuest(quest.patron, quest.number, locale);
  const save = useMutation({
    mutationFn: () =>
      api('updateTorCompany', {
        params: { campaignId: company.campaignId },
        body: { questNotes: notes.trim() },
      }),
    onSuccess: (next) => {
      queryClient.setQueryData(keys.torCompany(company.campaignId), next);
      toast.notify(t('tor.quest.notesSaved'));
    },
    onError: toast.fail,
  });
  const end = (outcome: 'completed' | 'abandoned') => {
    void run('torQuestEnd', { params: { adventureId }, body: { outcome } }).then(ignore, ignore);
  };
  return (
    <div className="flex flex-col gap-4">
      <section className="flex flex-col gap-2 rounded-lg border border-accent/50 bg-accent/5 px-3 py-3">
        <p className="text-xs text-muted">
          {t('tor.quest.from', { patron: name('patrons', quest.patron), n: quest.number })}
        </p>
        <p className="font-display text-lg">{text.task}</p>
        <ul className="flex flex-col gap-2">
          {text.questions.map((question) => (
            <li key={question} className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm">{question}</span>
              <Button
                size="sm"
                variant="ghost"
                disabled={pending}
                title={t('tor.quest.inspireHint')}
                onClick={() => {
                  void run('torLore', {
                    params: { adventureId },
                    body: { context: question },
                  }).then(ignore, ignore);
                }}
              >
                {t('tor.quest.inspire')}
              </Button>
            </li>
          ))}
        </ul>
        <p className="text-xs text-muted">{t('tor.quest.answerHint')}</p>
      </section>
      <div className="flex flex-col gap-2">
        <TextArea
          label={t('tor.quest.notes')}
          placeholder={t('tor.quest.notesPlaceholder')}
          value={notes}
          maxLength={2000}
          rows={3}
          onChange={(e) => {
            setNotes(e.target.value);
          }}
        />
        <Button
          size="sm"
          className="self-end"
          disabled={save.isPending || notes.trim() === quest.notes}
          onClick={() => {
            save.mutate();
          }}
        >
          {t('tor.quest.saveNotes')}
        </Button>
      </div>
      <div className={cx('flex flex-col gap-2', abandoning && 'rounded-lg border border-line p-3')}>
        {abandoning ? (
          <>
            <p className="text-sm">{t('tor.quest.abandonConfirm')}</p>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="primary"
                disabled={pending}
                onClick={() => {
                  end('abandoned');
                }}
              >
                {t('tor.quest.abandon')}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setAbandoning(false);
                }}
              >
                {t('app.cancel')}
              </Button>
            </div>
          </>
        ) : (
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setAbandoning(true);
              }}
            >
              {t('tor.quest.abandon')}
            </Button>
            <Button
              variant="primary"
              disabled={pending}
              title={t('tor.quest.completeHint')}
              onClick={() => {
                end('completed');
              }}
            >
              {t('tor.quest.complete')}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
