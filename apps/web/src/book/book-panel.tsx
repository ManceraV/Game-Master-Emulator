/**
 * Jugar una aventura de la biblioteca sin Claude (D35, docs/13 §4): la escena en curso, lo que
 * pueden intentar, por dónde seguir y los combates, viajes, consejos y tablas del libro.
 *
 * El servidor manda solo la escena en curso y lo ya descubierto. Lo que sabe el GM se pide aparte,
 * al pulsar «Ver lo que sabe el GM», y solo lo ve quien subió la aventura.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useToast } from '../components/toast.tsx';
import { Badge, Button, Checkbox, SelectField, Spinner } from '../components/ui.tsx';
import { api } from '../lib/api.ts';
import { refreshCampaign } from '../lib/live.ts';
import { keys } from '../lib/queries.ts';
import type { BookPlay, BookPlayScene, BookResult } from '../lib/types.ts';
import type { SkillPreset } from '../table/tor/tor-tools.tsx';
import { useTorNames } from '../tor/ui.tsx';
import { RevealCard } from './reveal-card.tsx';

type Clue = BookPlayScene['clues'][number];
type Check = NonNullable<Clue['check']>;

/** Un paso de la aventura. Casi todos responden con lo que la mesa ve ahora. */
function useBookStep(adventureId: string, campaignId: string) {
  const queryClient = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: (call: () => Promise<BookPlay | null>) => call(),
    onSuccess: (result) => {
      if (result) queryClient.setQueryData(keys.bookPlay(adventureId), result);
      // Una pista puede añadir a las listas; un combate, un viaje o un consejo cambian la Compañía.
      refreshCampaign(queryClient, campaignId);
    },
    onError: toast.fail,
  });
}

/** «EXPLORACIÓN o BÚSQUEDA · −1d · cada héroe · Arriesgada»: qué se tira, no qué se gana. */
function useCheckText(): (check: Check) => string {
  const { t } = useTranslation();
  const { name } = useTorNames();
  return (check) => {
    const what =
      check.kind === 'skill'
        ? check.skills.map((s) => name('skills', s).toUpperCase()).join(` ${t('book.or')} `)
        : check.kind === 'shadow' && check.shadow
          ? `${name('rollKinds', 'shadow')} (${name('shadowSources', check.shadow.source)}, ${String(check.shadow.points)})`
          : name('rollKinds', check.kind);
    const dice =
      check.dice === 0 ? '' : `${check.dice > 0 ? '+' : '−'}${String(Math.abs(check.dice))}d`;
    return [
      what,
      dice,
      check.each ? t('book.each') : '',
      check.risk ? name('risks', check.risk) : '',
      check.text,
    ]
      .filter(Boolean)
      .join(' · ');
  };
}

function ClueRow({
  clue,
  text,
  readOnly,
  pending,
  onRoll,
  onResult,
}: {
  clue: Clue;
  text: string | null;
  readOnly: boolean;
  pending: boolean;
  /** Solo en The One Ring con héroes: abre la tirada con lo que pide la pista. */
  onRoll: (() => void) | null;
  onResult: (result: BookResult) => void;
}) {
  const { t } = useTranslation();
  const checkText = useCheckText();
  const known = clue.result !== null && clue.result !== 'failure';
  // Lo conseguido no se olvida: después de un éxito solo queda subirlo a gran éxito.
  const results: BookResult[] = known ? ['great'] : ['success', 'great', 'failure'];
  return (
    <li className="flex flex-col gap-1.5 rounded-lg border border-line px-3 py-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-medium">{clue.label}</p>
        {clue.result ? (
          <Badge className={clue.result === 'failure' ? 'border-danger' : 'border-accent'}>
            {t(`book.result.${clue.result}`)}
          </Badge>
        ) : null}
      </div>
      {clue.check ? <p className="text-xs text-muted">{checkText(clue.check)}</p> : null}
      {text ? <p className="text-sm whitespace-pre-line">{text}</p> : null}
      {readOnly || clue.result === 'great' ? null : (
        <div className="flex flex-wrap items-center gap-1.5">
          {onRoll && !known ? (
            <Button size="sm" onClick={onRoll} disabled={pending}>
              {t('book.roll')}
            </Button>
          ) : null}
          {results.map((result) => (
            <Button
              key={result}
              size="sm"
              variant={result === 'failure' ? 'ghost' : 'secondary'}
              className={result === 'failure' ? 'border border-line' : undefined}
              disabled={pending}
              onClick={() => {
                onResult(result);
              }}
            >
              {t(`book.mark.${result}`)}
            </Button>
          ))}
        </div>
      )}
    </li>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-xs font-semibold tracking-wide text-muted uppercase">{title}</h3>
      {children}
    </section>
  );
}

/** Lo que sabe el GM de la escena en curso: se pide solo al abrirlo y no se guarda. */
function GmNotes({ adventureId, scene }: { adventureId: string; scene: string }) {
  const { t } = useTranslation();
  const notes = useQuery({
    queryKey: ['bookNotes', adventureId, scene],
    queryFn: () => api('getBookNotes', { params: { adventureId } }),
    gcTime: 0,
    staleTime: 0,
  });
  if (notes.isPending) return <Spinner label={t('app.loading')} />;
  if (notes.isError) return <p className="text-sm text-danger">{notes.error.message}</p>;
  const { gm, entries } = notes.data;
  return (
    <div className="flex flex-col gap-3 text-sm">
      <p className="font-display text-base font-semibold">{notes.data.scene}</p>
      {gm ? <p className="whitespace-pre-line">{gm}</p> : null}
      {entries.length === 0 && !gm ? <p className="text-muted">{t('book.gmEmpty')}</p> : null}
      {entries.map((entry, i) => (
        <div key={`${entry.kind}-${String(i)}`} className="flex flex-col gap-1">
          <p className="font-medium">
            <span className="mr-1.5 text-xs text-muted uppercase">
              {t(`book.noteKinds.${entry.kind}`)}
            </span>
            {entry.title}
          </p>
          {entry.text ? <p className="whitespace-pre-line">{entry.text}</p> : null}
          {entry.image ? (
            <img
              src={entry.image}
              alt={entry.title}
              className="max-h-96 rounded-lg border border-line object-contain"
            />
          ) : null}
        </div>
      ))}
    </div>
  );
}

export interface BookPanelProps {
  adventureId: string;
  campaignId: string;
  play: BookPlay;
  readOnly: boolean;
  /** The One Ring con algún héroe: las pistas se pueden tirar desde aquí. */
  rollAs: string | null;
  onRoll: (preset: SkillPreset) => void;
  /** Tras empezar un combate, un viaje o un consejo: se abre su panel. */
  onStarted: (what: 'combat' | 'journey' | 'council') => void;
}

/** La aventura de la biblioteca en curso, para jugarla sin Claude. */
export function BookPanel({
  adventureId,
  campaignId,
  play,
  readOnly,
  rollAs,
  onRoll,
  onStarted,
}: BookPanelProps) {
  const { t } = useTranslation();
  const step = useBookStep(adventureId, campaignId);
  const [gmOpen, setGmOpen] = useState(false);
  const [adjust, setAdjust] = useState(true);
  const { book, scene } = play;
  const params = { adventureId };
  const pending = step.isPending;

  if (!book || !scene) return <p className="text-sm text-muted">{t('book.gone')}</p>;

  const textOf = (clue: Clue) =>
    play.reveals.find((r) => r.kind === 'clue' && r.key === `${scene.key}/${clue.key}`)?.text ??
    null;
  const back = play.visited.filter((v) => v.key !== scene.key);
  const move = (to: string) => {
    step.mutate(() => api('moveBook', { params, body: { to } }));
  };
  const started = (what: 'combat' | 'journey' | 'council') => ({
    onSuccess: () => {
      onStarted(what);
    },
  });
  const extras = scene.journeys.length + scene.councils.length + scene.tables.length;

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-col gap-1">
        <p className="text-xs tracking-wide text-muted uppercase">
          {scene.part ? `${book.title} · ${scene.part}` : book.title}
        </p>
        <h2 className="font-display text-2xl font-semibold">{scene.label}</h2>
      </header>

      {scene.read.length > 0 ? (
        <Section title={t('book.readAloud')}>
          <div className="flex flex-col gap-2 rounded-lg bg-raised px-4 py-3 font-display text-[1.05rem] leading-relaxed">
            {scene.read.map((paragraph, i) => (
              <p key={String(i)}>{paragraph}</p>
            ))}
          </div>
        </Section>
      ) : null}

      {scene.clues.length > 0 ? (
        <Section title={t('book.clues')}>
          <p className="text-xs text-muted">{t('book.cluesHint')}</p>
          <ul className="flex flex-col gap-2">
            {scene.clues.map((clue) => {
              const check = clue.check;
              return (
                <ClueRow
                  key={clue.key}
                  clue={clue}
                  text={textOf(clue)}
                  readOnly={readOnly}
                  pending={pending}
                  onRoll={
                    check && rollAs !== null
                      ? () => {
                          onRoll({
                            heroId: rollAs,
                            intent: clue.label,
                            kind: check.kind,
                            ...(check.skills[0] && { skill: check.skills[0] }),
                            ...(check.risk && { risk: check.risk }),
                            ...(check.shadow && { shadow: check.shadow }),
                          });
                        }
                      : null
                  }
                  onResult={(result) => {
                    step.mutate(() =>
                      api('openClue', { params: { ...params, key: clue.key }, body: { result } }),
                    );
                  }}
                />
              );
            })}
          </ul>
        </Section>
      ) : null}

      {scene.combats.length > 0 ? (
        <Section title={t('book.combats')}>
          {scene.combats.some((c) => c.fit) && !readOnly ? (
            <Checkbox
              label={t('book.adjust')}
              hint={t('book.adjustHint')}
              checked={adjust}
              onChange={(e) => {
                setAdjust(e.target.checked);
              }}
            />
          ) : null}
          <ul className="flex flex-col gap-2">
            {scene.combats.map((combat) => (
              <li
                key={combat.key}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="font-medium">{combat.label}</p>
                  {combat.fit ? (
                    <p className="text-xs text-muted">
                      {adjust
                        ? t('book.fit', {
                            count: combat.fit.heroes,
                            table: combat.fit.table,
                            foes: combat.fit.foes,
                            booked: combat.fit.booked,
                          })
                        : t('book.fitOff', { count: combat.fit.booked })}
                    </p>
                  ) : null}
                </div>
                {readOnly ? null : (
                  <Button
                    size="sm"
                    disabled={pending}
                    onClick={() => {
                      step.mutate(
                        () =>
                          api('startBookCombat', {
                            params: { ...params, key: combat.key },
                            body: { adjust },
                          }),
                        started('combat'),
                      );
                    }}
                  >
                    {combat.joins ? t('book.joinCombat') : t('book.startCombat')}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      {extras > 0 ? (
        <Section title={t('book.more')}>
          <div className="flex flex-wrap gap-2">
            {scene.journeys.map((j) => (
              <Button
                key={j.key}
                size="sm"
                disabled={readOnly || pending}
                onClick={() => {
                  step.mutate(async () => {
                    await api('startBookJourney', { params: { ...params, key: j.key } });
                    return null;
                  }, started('journey'));
                }}
              >
                {t('book.startJourney', { label: j.label })}
              </Button>
            ))}
            {scene.councils.map((c) => (
              <Button
                key={c.key}
                size="sm"
                disabled={readOnly || pending}
                onClick={() => {
                  step.mutate(
                    () => api('startBookCouncil', { params: { ...params, key: c.key } }),
                    started('council'),
                  );
                }}
              >
                {t('book.startCouncil', { label: c.label })}
              </Button>
            ))}
            {scene.tables.map((x) => (
              <Button
                key={x.key}
                size="sm"
                disabled={readOnly || pending}
                onClick={() => {
                  step.mutate(() => api('rollBookTable', { params: { ...params, key: x.key } }));
                }}
              >
                {t('book.rollTable', { label: x.label })}
              </Button>
            ))}
          </div>
        </Section>
      ) : null}

      {scene.exits.length > 0 ? (
        <Section title={t('book.exits')}>
          <div className="flex flex-wrap gap-2">
            {scene.exits.map((exit) => (
              <Button
                key={exit.to}
                variant="primary"
                size="sm"
                disabled={readOnly || pending}
                onClick={() => {
                  move(exit.to);
                }}
              >
                {exit.label}
                {exit.visited ? (
                  <span className="text-xs opacity-80">· {t('book.visited')}</span>
                ) : null}
              </Button>
            ))}
          </div>
        </Section>
      ) : null}

      {back.length > 0 && !readOnly ? (
        <SelectField
          label={t('book.goBack')}
          value=""
          disabled={pending}
          onChange={(e) => {
            if (e.target.value) move(e.target.value);
          }}
        >
          <option value="">—</option>
          {back.map((v) => (
            <option key={v.key} value={v.key}>
              {v.label}
            </option>
          ))}
        </SelectField>
      ) : null}

      <div className="flex flex-col gap-3 border-t border-line pt-4">
        {book.mine ? (
          <>
            <Button
              variant="ghost"
              size="sm"
              className="self-start border border-line"
              aria-expanded={gmOpen}
              onClick={() => {
                setGmOpen((open) => !open);
              }}
            >
              {gmOpen ? t('book.gmHide') : t('book.gmShow')}
            </Button>
            {gmOpen ? (
              <div className="flex flex-col gap-3 rounded-lg border border-danger/60 px-3 py-3">
                <p className="text-xs text-muted">{t('book.gmWarning')}</p>
                <GmNotes adventureId={adventureId} scene={scene.key} />
              </div>
            ) : null}
          </>
        ) : (
          <p className="text-xs text-muted">{t('book.gmOnly')}</p>
        )}
      </div>
    </div>
  );
}

/** Aviso en la Mesa: en qué escena del libro están y cuánto queda por intentar. */
export function BookBanner({ play, onOpen }: { play: BookPlay; onOpen: () => void }) {
  const { t } = useTranslation();
  if (!play.book) return null;
  const left = play.scene?.clues.filter((c) => c.result === null).length ?? 0;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-accent/60 bg-accent/5 px-3 py-2">
      <p className="min-w-0 text-sm">
        <span aria-hidden="true" className="mr-1.5 text-accent">
          ❦
        </span>
        <span className="font-semibold">{play.scene ? play.scene.label : play.book.title}</span>
        {left > 0 ? (
          <span className="text-muted"> · {t('book.cluesLeft', { count: left })}</span>
        ) : null}
      </p>
      <Button size="sm" variant="primary" aria-haspopup="dialog" onClick={onOpen}>
        {t('book.open')}
      </Button>
    </div>
  );
}

/** Lo descubierto, en el orden en que se supo: para el diario. */
export function RevealList({ reveals }: { reveals: BookPlay['reveals'] }) {
  return (
    <ul className="flex flex-col gap-2">
      {reveals.map((reveal) => (
        <li key={reveal.id}>
          <RevealCard reveal={reveal} compact />
        </li>
      ))}
    </ul>
  );
}
