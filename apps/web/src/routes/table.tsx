/**
 * La Mesa (docs/03 §3.4). Escritorio en tres columnas (estado · feed · ¿por qué?); en móvil el feed
 * ocupa la pantalla y el resto se abre en hojas.
 */
import { GENRES } from '@gme/content';
import type { ChaosFactor, TorMilestone } from '@gme/engine';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BookBanner, BookPanel } from '../book/book-panel.tsx';
import { RevealCard } from '../book/reveal-card.tsx';
import { ActorLine, AuthorLine, useTableSharing } from '../campaign/sharing.tsx';
import { useGlobalCommands } from '../components/app-shell.tsx';
import { type Command, CommandPalette, usePaletteHotkey } from '../components/command-palette.tsx';
import { ThemeToggle } from '../components/theme-toggle.tsx';
import { useToast } from '../components/toast.tsx';
import { Button, Dialog, Spinner, TextField } from '../components/ui.tsx';
import { FxLayer, useFxQueue } from '../fx/fx-layer.tsx';
import { useLocale } from '../i18n/index.ts';
import { IllustrateDialog, type IllustrateDraft } from '../illustrations/illustrate-dialog.tsx';
import { IllustrationCard } from '../illustrations/illustration-card.tsx';
import { illustrationsQuery } from '../illustrations/queries.ts';
import { PortraitButton } from '../portraits/portrait.tsx';
import { api, type CallArgs, isFinalError } from '../lib/api.ts';
import { useIsDesktop } from '../lib/media.ts';
import { useTheme } from '../lib/theme.ts';
import { safeExplain } from '../lib/plain-safe.ts';
import {
  adventureQuery,
  bookPlayQuery,
  campaignQuery,
  eventsQuery,
  flattenEvents,
  gmWebChatQuery,
  journalQuery,
  keys,
  meaningTablesQuery,
  type PlayName,
  sessionQuery,
  torCompanyQuery,
  usePlay,
} from '../lib/queries.ts';
import type {
  AdventureState,
  OracleEvent,
  SystemRollEventT,
  PreparedAdventure,
  TorPlayResponse,
} from '../lib/types.ts';
import { EventCard, NoteCard } from '../table/event-card.tsx';
import {
  CorrectButton,
  CorrectionDialog,
  type CorrectionDraft,
  CorrectionsBanner,
  UndoneGroup,
} from '../table/corrections.tsx';
import {
  buildFeed,
  cardTitle,
  elementNameLookup,
  type FeedItem,
  foldUndone,
  momentOf,
  sceneEvents,
} from '../table/event-helpers.ts';
import { type DialogKind, type ElementDraft, PlayDialogs } from '../table/play-dialogs.tsx';
import { GmTools } from '../table/gm-tools.tsx';
import { GmWebChatPanel } from '../table/gm-web-chat.tsx';
import type { KeyedActions } from '../table/keyed-panel.tsx';
import type { PerilActions } from '../table/peril-panel.tsx';
import { type ListSetRequest, ListSetsDialog } from '../table/list-sets-ui.tsx';
import { PreparedDialog } from '../table/prepared-panel.tsx';
import { PlayGuide, usePlayGuide } from '../table/play-guide.tsx';
import { QuestionBar } from '../table/question-bar.tsx';
import { SceneClosePanel } from '../table/scene-close.tsx';
import { FirstScenePanel, NextScenePanel, SceneBanner } from '../table/scene-panels.tsx';
import { type ListActions, StatePanel } from '../table/side-panels.tsx';
import type { TrackActions } from '../table/tracks-panel.tsx';
import { WhyPanel } from '../table/why-panel.tsx';
import { StoryContext } from '../table/story-context.tsx';
import { CombatBanner, CombatDialog } from '../table/tor/combat-panel.tsx';
import { JourneyBanner, JourneyDialog } from '../table/tor/journey-panel.tsx';
import { CompanyPanel } from '../table/tor/company-panel.tsx';
import { CouncilBanner, CouncilDialog } from '../table/tor/council-panel.tsx';
import { QuestBanner, QuestDialog } from '../table/tor/quest-panel.tsx';
import { HarmDialog, RestDialog } from '../table/tor/rest-panel.tsx';
import { MadnessBanner, ShadowDialog } from '../table/tor/shadow-panel.tsx';
import { useSound } from '../sound/engine.ts';
import { TableSounds } from '../sound/table-sounds.tsx';
import { GmVoiceProvider } from '../table/voice/gm-voice.tsx';
import { VoiceBanner, VoiceButton } from '../table/voice/voice-ui.tsx';
import { PhoneInvite } from '../push/phone-invite.tsx';
import {
  FellowshipBanner,
  FellowshipDialog,
  MilestoneDialog,
} from '../table/tor/fellowship-panel.tsx';
import {
  type SkillPreset,
  TellingBar,
  TorDialogs,
  type TorRun,
  type TorTool,
  TorToolbar,
} from '../table/tor/tor-tools.tsx';
import {
  DiceOverlay,
  preloadDice,
  RollingCard,
  useDiceQueue,
} from '../three/dice/dice-overlay.tsx';
import { AmbienceLayer, useAmbiencePulses } from '../three/ambience/ambience-layer.tsx';
import { isAccent, levelFromChaos, levelFromEye } from '../three/ambience/palette.ts';
import { useAmbience3d, useEffects3d, useSpecialFx } from '../three/effects.ts';
import { TolkienGlossaryButton } from '../tor/tolkien-glossary.tsx';
import { QueryError } from './query-error.tsx';

const route = getRouteApi('/authed/adventures/$adventureId');

function accentOf(genres: readonly string[]): string {
  return GENRES.find((g) => genres.includes(g.id))?.accent ?? 'amber';
}

function Header({
  state,
  onPalette,
  onLists,
  onFinish,
  onGuide,
  sharedWith = [],
}: {
  state: AdventureState;
  onPalette: () => void;
  onLists: () => void;
  onFinish: () => void;
  onGuide: () => void;
  /** Nombres de quienes comparten la mesa (vacío si se juega en solitario). */
  sharedWith?: readonly string[];
}) {
  const { t } = useTranslation();
  const scene = state.currentScene ?? state.scenes.at(-1) ?? null;
  return (
    <header className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line bg-bg/95 px-4 py-2.5">
      <Link
        to="/campaigns/$campaignId"
        params={{ campaignId: state.campaign.id }}
        className="text-muted hover:text-ink"
        aria-label={t('table.backToCampaign')}
      >
        ◀
      </Link>
      <h1 className="min-w-0 truncate font-display text-lg font-semibold">
        {state.campaign.title}
      </h1>
      <p className="hidden min-w-0 truncate text-sm text-muted sm:block">
        {state.campaign.rpgSystem} · {t('table.adventure', { number: state.adventure.number })}
        {scene ? ` · ${t('table.scene', { number: scene.number })}` : ''}
      </p>
      {sharedWith.length > 1 ? (
        <p
          className="hidden min-w-0 truncate rounded-full border border-accent px-2 py-0.5 text-xs md:block"
          data-testid="table-shared"
        >
          {t('sharing.tableShared', { names: sharedWith.join(', ') })}
        </p>
      ) : null}
      <div className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-0.5 sm:gap-1">
        <Button
          variant="ghost"
          size="sm"
          className="whitespace-nowrap"
          onClick={onGuide}
          aria-label={t('table.howToPlay')}
          title={t('table.howToPlay')}
        >
          <span
            aria-hidden="true"
            className="flex size-5 items-center justify-center rounded-full border border-current text-xs font-semibold"
          >
            ?
          </span>
          <span aria-hidden="true" className="max-md:hidden">
            {t('table.howToPlay')}
          </span>
        </Button>
        <VoiceButton />
        <Button variant="ghost" size="sm" className="whitespace-nowrap lg:hidden" onClick={onLists}>
          {t('table.listsSheet')}
        </Button>
        <Link
          to="/adventures/$adventureId/journal"
          params={{ adventureId: state.adventure.id }}
          className="rounded-lg px-2.5 py-1 text-sm whitespace-nowrap text-muted hover:bg-raised hover:text-ink"
        >
          {t('table.journal')}
        </Link>
        <Button
          variant="ghost"
          size="sm"
          className="whitespace-nowrap"
          onClick={onFinish}
          aria-label={state.phase === 'completed' ? t('table.reopen') : t('table.finish')}
        >
          <span aria-hidden="true" className="max-sm:hidden">
            {state.phase === 'completed' ? t('table.reopen') : t('table.finish')}
          </span>
          <span aria-hidden="true" className="sm:hidden">
            {state.phase === 'completed' ? t('table.reopenShort') : t('table.finishShort')}
          </span>
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="max-sm:hidden"
          onClick={onPalette}
          aria-label={t('palette.title')}
        >
          <span className="font-mono">⌘K</span>
        </Button>
        <ThemeToggle />
      </div>
    </header>
  );
}

export function TablePage() {
  const { t } = useTranslation();
  const locale = useLocale();
  const toast = useToast();
  const queryClient = useQueryClient();
  const isDesktop = useIsDesktop();
  const { adventureId } = route.useParams();
  const navigate = route.useNavigate();

  // Lo que hacen los demás y Claude llega por el canal en vivo (D23); si no hay, por sondeo (D14).
  const sharing = useTableSharing(
    queryClient.getQueryData(adventureQuery(adventureId).queryKey)?.campaign.id,
  );
  const adventure = useQuery(adventureQuery(adventureId, sharing.live));
  const eventsData = useInfiniteQuery(eventsQuery(adventureId, sharing.live));
  const journal = useQuery(journalQuery(adventureId, sharing.liveExtra));
  const illustrations = useQuery(illustrationsQuery(adventureId, sharing.liveExtra)).data;
  const tables = useQuery(meaningTablesQuery);
  const play = usePlay(adventureId);
  // The One Ring: la campaña dice el reglamento; la Compañía se refresca como el feed.
  const campaignId = adventure.data?.campaign.id ?? '';
  const campaign = useQuery({ ...campaignQuery(campaignId), enabled: campaignId !== '' });
  const isTor = campaign.data?.ruleset === 'tor-strider';
  const company = useQuery({
    ...torCompanyQuery(campaignId, sharing.live),
    enabled: isTor,
  });
  const [torTool, setTorTool] = useState<TorTool | null>(null);
  const [skillPreset, setSkillPreset] = useState<SkillPreset | null>(null);
  /** Héroe que muestra el panel «Sombra» (el del aviso, si se abrió desde ahí). */
  const [shadowHero, setShadowHero] = useState('');
  const openTorTool = (tool: TorTool) => {
    setSkillPreset(null);
    setTorTool(tool);
  };
  const [combatOpen, setCombatOpen] = useState(false);
  // Aventura de la biblioteca (D35): solo la escena en curso y lo descubierto.
  const bookPlay = useQuery({
    ...bookPlayQuery(adventureId, sharing.live),
    enabled: adventure.data?.book === true,
  }).data;
  const [bookOpen, setBookOpen] = useState(false);
  /** Al tirar por una pista, el libro se cierra y vuelve a abrirse al acabar la tirada. */
  const [backToBook, setBackToBook] = useState(false);
  const me = useQuery(sessionQuery).data;
  // GM de la app (D37): si está encendido en la campaña, su chat va arriba de los controles.
  const gmChat = useQuery(gmWebChatQuery(adventureId, sharing.live)).data;
  const effects = useEffects3d();
  const ambience = useAmbience3d();
  const specialFx = useSpecialFx();
  const sound = useSound();
  const theme = useTheme();

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [whyOpen, setWhyOpen] = useState(false);
  const [listsOpen, setListsOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const [dialog, setDialog] = useState<DialogKind | null>(null);
  const [dialogTable, setDialogTable] = useState<string | undefined>(undefined);
  const [elementDraft, setElementDraft] = useState<ElementDraft>({ list: 'threads', name: '' });
  const [retconTarget, setRetconTarget] = useState<OracleEvent | null>(null);
  const [retconReason, setRetconReason] = useState('');
  const [correction, setCorrection] = useState<CorrectionDraft | null>(null);
  const [illustrating, setIllustrating] = useState<IllustrateDraft | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [note, setNote] = useState('');
  /** Texto seleccionado en la nota, para llevarlo a una lista. */
  const [noteSelection, setNoteSelection] = useState('');
  const [announcement, setAnnouncement] = useState('');
  const [freshIds, setFreshIds] = useState<ReadonlySet<string>>(() => new Set());
  const [editingPrepared, setEditingPrepared] = useState(false);
  const [listSetsOpen, setListSetsOpen] = useState(false);
  const guide = usePlayGuide();
  const feedEnd = useRef<HTMLDivElement>(null);
  const questionRef = useRef<HTMLInputElement>(null);

  const state = adventure.data;
  const events = useMemo(() => flattenEvents(eventsData.data), [eventsData.data]);
  const elementName = useMemo(() => elementNameLookup(state), [state]);
  const seqById = useMemo(() => new Map(events.map((e) => [e.id, e.seq])), [events]);
  const tableNames = useMemo(
    () => new Map(tables.data?.tables.map((x) => [x.id, x.name]) ?? []),
    [tables.data],
  );
  const tableNameOf = useCallback((id: string) => tableNames.get(id), [tableNames]);
  const feed = useMemo(
    () =>
      foldUndone(
        buildFeed(
          events,
          journal.data?.entries ?? [],
          illustrations?.illustrations ?? [],
          bookPlay?.reveals ?? [],
        ),
      ),
    [events, journal.data, illustrations, bookPlay],
  );
  const selected = events.find((e) => e.id === selectedId) ?? events.at(-1) ?? null;
  /** Hitos ya dados: por tarjeta que los sugirió y por escena (uno por escena: se avisa). */
  const milestonesGiven = useMemo(() => {
    const awarded = new Set<string>();
    const scenes = new Set<string>();
    for (const e of events) {
      if (e.kind !== 'systemRoll' || e.value.action !== 'milestone' || e.retconnedBy) continue;
      if (e.value.sourceEventId) awarded.add(e.value.sourceEventId);
      if (e.sceneId) scenes.add(e.sceneId);
    }
    return { awarded, scenes };
  }, [events]);

  // Dados 3D (docs/09): cada tirada nueva, propia o de la mesa compartida, rueda en una bandeja.
  const dice = useDiceQueue({
    scope: adventureId,
    events,
    ready: eventsData.isSuccess,
    active: effects.active,
    meId: me?.id ?? null,
  });
  useEffect(() => {
    if (!effects.active) return;
    // Se descarga la escena en un momento tranquilo para que la primera tirada no espere.
    const timer = window.setTimeout(preloadDice, 1500);
    return () => {
      window.clearTimeout(timer);
    };
  }, [effects.active]);
  // Ambiente de mesa (docs/09 §4): la llama reacciona a lo nuevo cuando su tarjeta ya se ve.
  const pulse = useAmbiencePulses({
    scope: adventureId,
    events,
    ready: eventsData.isSuccess,
    veiled: dice.veiled,
  });
  // Efectos especiales (docs/09 §7): resultados, la runa, el Ojo y las palabras de inspiración.
  const fx = useFxQueue({
    scope: adventureId,
    events,
    ready: eventsData.isSuccess,
    veiled: dice.veiled,
    active: specialFx.active || sound.on,
    locale,
  });

  const { run: runPlay } = play;
  /** Lanza una jugada, anuncia el resultado y muestra los errores. */
  const run = useCallback(
    async <N extends PlayName>(name: N, args: CallArgs<N>) => {
      try {
        const response = await runPlay(name, args);
        setFreshIds(new Set(response.events.map((e) => e.id)));
        const last = response.events.at(-1);
        if (last) {
          setSelectedId(last.id);
          setAnnouncement(
            safeExplain(last, locale, { elementName: elementNameLookup(response.state) }),
          );
        }
        return response;
      } catch (error) {
        toast.fail(error);
        throw error;
      }
    },
    [runPlay, locale, toast],
  );

  /** Jugadas de The One Ring: además del feed, actualizan la Compañía (Esperanza, Ojo…). */
  const runTor = useCallback<TorRun>(
    async (name, args) => {
      const response = (await run(name, args)) as TorPlayResponse;
      queryClient.setQueryData(keys.torCompany(response.company.campaignId), response.company);
      return response;
    },
    [run, queryClient],
  );

  useEffect(() => {
    feedEnd.current?.scrollIntoView({ block: 'end' });
  }, [feed.length]);

  const openPalette = useCallback(() => {
    setPaletteOpen(true);
  }, []);
  usePaletteHotkey(openPalette);
  const globalCommands = useGlobalCommands();

  const addNote = useMutation({
    mutationFn: (body: { body: string; sceneId?: string; linkedEventIds?: string[] }) =>
      api('createJournalEntry', { params: { adventureId }, body }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.journal(adventureId) }),
    onError: toast.fail,
  });

  const savePrepared = useMutation({
    mutationFn: (preparedAdventure: PreparedAdventure) =>
      api('updateAdventure', { params: { adventureId }, body: { preparedAdventure } }),
    onSuccess: (next) => {
      queryClient.setQueryData(keys.adventure(adventureId), next);
      setEditingPrepared(false);
    },
    onError: toast.fail,
  });

  const finish = useMutation({
    mutationFn: (status: 'active' | 'completed') =>
      api('updateAdventure', { params: { adventureId }, body: { status } }),
    onSuccess: (next) => {
      queryClient.setQueryData(keys.adventure(adventureId), next);
    },
    onError: toast.fail,
  });

  if (adventure.isPending) {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <Spinner label={t('app.loading')} />
      </div>
    );
  }
  if (!state || isFinalError(adventure.error)) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16">
        <QueryError error={adventure.error} onRetry={() => void adventure.refetch()} />
      </div>
    );
  }

  const params = { adventureId };
  const openDialog = (kind: DialogKind, tableId?: string) => {
    setDialogTable(tableId);
    setDialog(kind);
  };
  const inScene = state.phase === 'inScene';
  // Mientras ruedan los dados, la explicación tampoco adelanta el resultado.
  const whyPanel =
    selected && dice.veiled.has(selected.id) ? (
      <p className="text-sm text-muted">{t('dice.rolling')}</p>
    ) : (
      <WhyPanel event={selected} elementName={elementName} tableName={tableNameOf} />
    );
  const readOnly = state.phase === 'completed';
  const prepared = state.ruleSettings.preparedAdventure;
  // Con Claude al otro lado, lo primero es decírselo; jugando solo en la web, volver atrás.
  const claudePlays = events.some((e) => e.actorType === 'mcpClient');
  const currentSceneEvents = state.currentScene ? sceneEvents(events, state.currentScene.id) : [];

  /** Ilustrar el momento de una tarjeta o, sin tarjeta, lo último que se contó. */
  const illustrate = (event?: OracleEvent) => {
    const told = event ?? currentSceneEvents.findLast((e) => e.kind === 'narration');
    const style = illustrations?.illustrations.findLast((i) => i.style)?.style;
    setIllustrating({
      description: told
        ? momentOf(told, t, locale, elementName)
        : (state.currentScene?.expectedText ?? state.scenes.at(-1)?.summary ?? ''),
      ...(told ? { eventId: told.id } : {}),
      ...(style ? { style } : {}),
    });
  };

  const runListSet = (body: ListSetRequest) => run('updateListSet', { params, body });

  const listActions: ListActions = {
    onAdd: (list) => {
      setElementDraft({ list, name: '' });
      openDialog('element');
    },
    onReinforce: (list, elementId) => {
      void run('updateList', { params, body: { op: 'reinforce', list, elementId } }).catch(
        () => undefined,
      );
    },
    onRemove: (list, elementId, everywhere) => {
      void run('updateList', {
        params,
        body: { op: 'remove', list, elementId, ...(everywhere ? { everywhere } : {}) },
      }).catch(() => undefined);
    },
    onRoll: (list) => {
      void run('rollOnList', { params, body: { list } }).catch(() => undefined);
    },
    onUseLists: (listIds) => {
      void runListSet({ op: 'use', listIds }).catch(() => undefined);
    },
    onManageLists: () => {
      setListSetsOpen(true);
    },
  };

  const trackActions: TrackActions = {
    onCreate: (threadId, length) =>
      run('updateTrack', { params, body: { op: 'create', threadId, length } }),
    onProgress: (trackId, kind) => {
      void run('addTrackProgress', { params, body: { trackId, kind } }).catch(() => undefined);
    },
    onDiscover: (trackId, odds) => run('discoveryCheck', { params, body: { trackId, odds } }),
    onRemove: (trackId) => {
      void run('updateTrack', { params, body: { op: 'remove', trackId } }).catch(() => undefined);
    },
  };

  const keyedOp = (op: 'trigger' | 'done' | 'remove') => (keyedId: string) => {
    void run('updateKeyedScene', { params, body: { op, keyedId } }).catch(() => undefined);
  };
  const keyedActions: KeyedActions = {
    onCreate: (draft) => run('updateKeyedScene', { params, body: { op: 'create', ...draft } }),
    onTrigger: keyedOp('trigger'),
    onDone: keyedOp('done'),
    onRemove: keyedOp('remove'),
  };

  const perilActions: PerilActions = {
    onSpend: (note) => run('spendPerilPoint', { params, body: note ? { note } : {} }),
    onSession: (op) => {
      void run('playSession', { params, body: { op } }).catch(() => undefined);
    },
  };

  const onWhy = (event: OracleEvent) => {
    setSelectedId(event.id);
    if (!isDesktop) setWhyOpen(true);
  };

  const commands: Command[] = [
    ...(bookPlay?.book
      ? [
          {
            id: 'book',
            label: t('palette.commands.book'),
            keywords: 'libro aventura escena pista salida book adventure scene clue exit',
            run: () => {
              setBookOpen(true);
            },
          },
        ]
      : []),
    ...(inScene
      ? [
          {
            id: 'ask',
            label: t('palette.commands.ask'),
            keywords: 'pregunta question',
            run: () => questionRef.current?.focus(),
          },
          {
            id: 'event',
            label: t('palette.commands.event'),
            keywords: 'evento event',
            run: () => {
              openDialog('event');
            },
          },
          ...(tables.data?.tables ?? []).map((table) => ({
            id: `meaning-${table.id}`,
            label: t('palette.commands.meaning', { table: table.name }),
            keywords: 'tabla table significado meaning',
            run: () => {
              openDialog('meaning', table.id);
            },
          })),
          {
            id: 'list-threads',
            label: t('palette.commands.listThreads'),
            keywords: 'lista list',
            run: () => {
              listActions.onRoll('threads');
            },
          },
          {
            id: 'list-characters',
            label: t('palette.commands.listCharacters'),
            keywords: 'lista list',
            run: () => {
              listActions.onRoll('characters');
            },
          },
          {
            id: 'npc',
            label: t('palette.commands.npc'),
            keywords: 'pnj npc',
            run: () => {
              openDialog('npc');
            },
          },
          {
            id: 'dice',
            label: t('palette.commands.dice'),
            keywords: 'dados dice',
            run: () => {
              openDialog('dice');
            },
          },
          {
            id: 'close-scene',
            label: t('palette.commands.closeScene'),
            keywords: 'cerrar escena end scene',
            run: () => {
              setClosing(true);
            },
          },
        ]
      : []),
    ...(readOnly && !state.session.active
      ? []
      : [
          {
            id: 'session',
            label: state.session.active
              ? t('palette.commands.endSession', { number: state.session.number })
              : t('palette.commands.startSession'),
            keywords: 'sesión session',
            run: () => {
              perilActions.onSession(state.session.active ? 'end' : 'start');
            },
          },
        ]),
    ...(readOnly
      ? []
      : [
          {
            id: 'correct',
            label: t('palette.commands.correct'),
            keywords: 'corregir corrección gm historia correct fix story',
            run: () => {
              setCorrection({ way: 'note' });
            },
          },
          {
            id: 'go-back',
            label: t('palette.commands.goBack'),
            keywords: 'deshacer volver atrás backtrack undo back',
            run: () => {
              setCorrection({ way: 'back' });
            },
          },
          {
            id: 'list-sets',
            label: t('palette.commands.listSets'),
            keywords: 'listas lists hilos personajes threads characters',
            run: () => {
              setListSetsOpen(true);
            },
          },
          {
            id: 'prepared',
            label: t('palette.commands.prepared'),
            keywords: 'preparada libro módulo disminuidor prepared module book diminisher',
            run: () => {
              setEditingPrepared(true);
            },
          },
        ]),
    {
      id: 'illustrate',
      label: t('palette.commands.illustrate'),
      keywords: 'ilustrar imagen dibujo momento illustrate picture image',
      run: () => {
        illustrate();
      },
    },
    {
      id: 'journal',
      label: t('palette.commands.journal'),
      keywords: 'diario journal',
      run: () => void navigate({ to: '/adventures/$adventureId/journal', params }),
    },
    {
      id: 'chronicle',
      label: t('palette.commands.chronicle'),
      keywords: 'crónica libro pdf imprimir chronicle book print',
      run: () => void navigate({ to: '/adventures/$adventureId/chronicle', params }),
    },
    ...globalCommands,
  ];

  const statePanel = (
    <div className="flex flex-col gap-6">
      {isTor && company.data ? <CompanyPanel company={company.data} /> : null}
      <StatePanel
        state={state}
        elementName={elementName}
        actions={listActions}
        portraitOf={(id, name) => (
          <PortraitButton
            campaignId={state.campaign.id}
            character={{ id, name, hint: state.elements.find((e) => e.id === id)?.notes }}
          />
        )}
        trackActions={trackActions}
        keyedActions={keyedActions}
        perilActions={perilActions}
        onEditPrepared={() => {
          setEditingPrepared(true);
        }}
        pending={play.isPending}
        onOverrideChaos={(chaosFactor, reason) =>
          run('overrideChaos', {
            params,
            body: { chaosFactor: chaosFactor as ChaosFactor, reason },
          })
        }
      />
    </div>
  );

  const cardHandlers = readOnly
    ? { onIllustrate: illustrate }
    : {
        onRetcon: (event: OracleEvent) => {
          setRetconTarget(event);
        },
        onCorrect: (event: OracleEvent, way: CorrectionDraft['way']) => {
          setCorrection({ way, event });
        },
        onIllustrate: illustrate,
        onAddToJournal: (event: OracleEvent) => {
          addNote.mutate(
            {
              body: `${cardTitle(event, t, locale, elementName)}\n${safeExplain(event, locale, { elementName })}`,
              ...(event.sceneId ? { sceneId: event.sceneId } : {}),
              linkedEventIds: [event.id],
            },
            {
              onSuccess: () => {
                toast.notify(t('table.feed.addedToJournal'));
              },
            },
          );
        },
        onCreateElement: (event: OracleEvent, list: 'threads' | 'characters') => {
          setElementDraft({ list, name: cardTitle(event, t, locale, elementName) });
          openDialog('element');
        },
        onTorRetry: (event: SystemRollEventT) => {
          const v = event.value;
          const input = event.input;
          if (v.action !== 'roll' || input.action !== 'roll') return;
          setSkillPreset({
            heroId: v.heroId,
            ...(input.intent ? { intent: input.intent } : {}),
            ...(input.skill ? { triedSkill: input.skill } : {}),
            ...(input.risk ? { risk: input.risk } : {}),
          });
          setTorTool('skill');
        },
        onTorQuest: () => {
          openTorTool('quest');
        },
        ...(isTor
          ? {
              torMilestones: {
                ...milestonesGiven,
                pending: play.isPending,
                award: (event: SystemRollEventT, milestone: TorMilestone) => {
                  void runTor('torMilestone', {
                    params,
                    body: { milestone, sourceEventId: event.id },
                  }).catch(() => undefined);
                },
              },
            }
          : {}),
      };

  const ownsTable = !sharing.shared || sharing.members.some((m) => m.you && m.role === 'owner');
  const renderItem = (item: FeedItem) => (
    <li key={item.id}>
      {sharing.shared && item.type === 'event' ? <ActorLine event={item.event} /> : null}
      {sharing.shared && item.type === 'note' ? <AuthorLine name={item.entry.authorName} /> : null}
      {item.type === 'reveal' ? (
        <RevealCard reveal={item.reveal} />
      ) : item.type === 'illustration' ? (
        <IllustrationCard
          campaignId={state.campaign.id}
          illustration={item.illustration}
          canEdit={item.illustration.authorId === me?.id || ownsTable}
          maxHeight={40}
        />
      ) : item.type === 'event' && dice.veiled.has(item.event.id) ? (
        <RollingCard />
      ) : item.type === 'event' ? (
        <EventCard
          event={item.event}
          elementName={elementName}
          eventSeq={(id) => seqById.get(id)}
          tableName={(id) => tableNames.get(id) ?? id}
          selected={selected?.id === item.event.id}
          fresh={freshIds.has(item.event.id)}
          onWhy={onWhy}
          {...cardHandlers}
        />
      ) : (
        <NoteCard
          entry={item.entry}
          {...(readOnly
            ? {}
            : {
                onCreateElement: (text: string, list: 'threads' | 'characters') => {
                  setElementDraft({ list, name: text });
                  openDialog('element');
                },
              })}
        />
      )}
    </li>
  );

  const accent = accentOf(state.campaign.genres);
  // Tensión del ambiente: la Conciencia del Ojo en The One Ring; el Caos en el resto.
  const tension = isTor
    ? company.data
      ? levelFromEye(company.data.eye)
      : 0
    : levelFromChaos(state.adventure.chaosFactor);

  return (
    <GmVoiceProvider
      campaignId={state.campaign.id}
      adventureId={adventureId}
      events={events}
      ready={eventsData.isSuccess}
    >
      {/* `isolate`: el ambiente (z negativo) queda encima del fondo de la Mesa y debajo de todo lo demás. */}
      <div
        data-accent={accent}
        className="gme-paper gme-safe-x gme-safe-top isolate flex h-dvh flex-col"
      >
        {ambience.active ? (
          <AmbienceLayer
            accent={isAccent(accent) ? accent : 'amber'}
            theme={theme}
            level={tension}
            pulse={pulse}
            still={ambience.still}
            software={ambience.software}
          />
        ) : null}
        <a
          href="#question"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[70] focus:rounded-md focus:bg-accent focus:px-3 focus:py-2 focus:text-accent-ink"
        >
          {t('app.skipToContent')}
        </a>
        <Header
          state={state}
          sharedWith={sharing.members.map((m) => m.displayName)}
          onGuide={guide.show}
          onPalette={openPalette}
          onLists={() => {
            setListsOpen(true);
          }}
          onFinish={() => {
            if (state.phase === 'completed') finish.mutate('active');
            else if (window.confirm(t('table.finishConfirm'))) finish.mutate('completed');
          }}
        />
        <VoiceBanner />
        <PhoneInvite worthIt={claudePlays || sharing.shared} />
        <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] lg:grid-cols-[17rem_minmax(0,1fr)_21rem]">
          <aside className="hidden min-w-0 overflow-x-hidden overflow-y-auto border-r border-line px-4 py-5 lg:block">
            {statePanel}
          </aside>

          <main id="main" className="flex min-h-0 min-w-0 flex-col">
            <div
              className="min-h-[30%] flex-1 overflow-y-auto px-4 py-4"
              aria-label={t('table.feed.label')}
              role="log"
            >
              {eventsData.hasNextPage ? (
                <div className="mb-3 flex justify-center">
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={eventsData.isFetchingNextPage}
                    onClick={() => void eventsData.fetchNextPage()}
                  >
                    {t('table.feed.loadOlder')}
                  </Button>
                </div>
              ) : null}
              {eventsData.isPending ? <Spinner label={t('app.loading')} /> : null}
              {!eventsData.isPending && feed.length === 0 ? (
                <p className="py-10 text-center text-muted">{t('table.feed.empty')}</p>
              ) : null}
              <ol className="mx-auto flex max-w-3xl flex-col gap-3">
                {feed.map((item) =>
                  item.type === 'undone' ? (
                    <li key={item.id}>
                      <UndoneGroup count={item.items.length} reason={item.reason}>
                        {item.items.map(renderItem)}
                      </UndoneGroup>
                    </li>
                  ) : (
                    renderItem(item)
                  ),
                )}
              </ol>
              <div ref={feedEnd} />
            </div>

            <div aria-live="polite" className="sr-only">
              {announcement}
            </div>

            <section
              id="question"
              className="min-h-0 overflow-y-auto border-t border-line bg-surface/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
            >
              <div className="mx-auto flex max-w-3xl flex-col gap-3">
                {gmChat?.enabled && !readOnly ? (
                  <GmWebChatPanel adventureId={adventureId} chat={gmChat} />
                ) : null}
                {readOnly ? null : (
                  <CorrectionsBanner
                    state={state}
                    pending={play.isPending}
                    onResolve={(correctionId) => {
                      void run('correctGm', {
                        params,
                        body: { op: 'resolve', correctionId },
                      }).catch(() => undefined);
                    }}
                  />
                )}
                {bookPlay?.book ? (
                  <BookBanner
                    play={bookPlay}
                    onOpen={() => {
                      setBookOpen(true);
                    }}
                  />
                ) : null}
                {isTor && company.data && !readOnly ? (
                  <CombatBanner
                    company={company.data}
                    onOpen={() => {
                      setCombatOpen(true);
                    }}
                  />
                ) : null}
                {isTor && company.data && !readOnly ? (
                  <MadnessBanner
                    company={company.data}
                    onOpen={(heroId) => {
                      setShadowHero(heroId);
                      openTorTool('shadow');
                    }}
                  />
                ) : null}
                {isTor && company.data && !readOnly ? (
                  <QuestBanner
                    company={company.data}
                    onOpen={() => {
                      openTorTool('quest');
                    }}
                  />
                ) : null}
                {isTor && company.data && !readOnly ? (
                  <CouncilBanner
                    company={company.data}
                    onOpen={() => {
                      openTorTool('council');
                    }}
                  />
                ) : null}
                {isTor && company.data && !readOnly ? (
                  <FellowshipBanner
                    company={company.data}
                    offerStart={!inScene}
                    onOpen={() => {
                      openTorTool('fellowship');
                    }}
                  />
                ) : null}
                {isTor && company.data && !readOnly && !company.data.combat ? (
                  <JourneyBanner
                    company={company.data}
                    events={events}
                    veiled={dice.veiled}
                    onOpen={() => {
                      openTorTool('journey');
                    }}
                  />
                ) : null}
                {state.phase === 'needsFirstScene' ? (
                  <FirstScenePanel
                    // Al llegar la escena del libro, el panel vuelve a empezar con ella como idea.
                    key={bookPlay?.scene?.key ?? 'none'}
                    {...(bookPlay?.scene ? { idea: bookPlay.scene.label } : {})}
                    prepared={prepared.enabled}
                    tables={tables.data}
                    pending={play.isPending}
                    onStart={(body) => {
                      void run('startFirstScene', { params, body }).catch(() => undefined);
                    }}
                  />
                ) : null}
                {state.phase === 'betweenScenes' ? (
                  <NextScenePanel
                    prepared={prepared.enabled}
                    pending={play.isPending}
                    state={state}
                    onStart={(expectedScene, useLists) =>
                      run('startScene', {
                        params,
                        body: { expectedScene, ...(useLists.length > 0 ? { useLists } : {}) },
                      })
                    }
                  />
                ) : null}
                {readOnly ? (
                  <p className="text-sm text-muted">
                    {t('table.completed')}{' '}
                    <Link
                      to="/adventures/$adventureId/chronicle"
                      params={params}
                      className="text-ink underline underline-offset-4 hover:text-accent"
                    >
                      {t('chronicle.open')}
                    </Link>
                  </p>
                ) : null}
                {!readOnly && !inScene && events.length > 0 ? (
                  <CorrectButton
                    className="self-end"
                    onClick={() => {
                      setCorrection({ way: 'back' });
                    }}
                  />
                ) : null}
                {inScene && state.currentScene ? (
                  <>
                    <SceneBanner
                      scene={state.currentScene}
                      pending={play.isPending}
                      onAdjust={() => {
                        void run('rollSceneAdjustment', { params, body: {} }).catch(
                          () => undefined,
                        );
                      }}
                    />
                    <StoryContext state={state} elementName={elementName} />
                    {isTor ? (
                      <>
                        <TellingBar
                          adventureId={adventureId}
                          inputRef={questionRef}
                          run={runTor}
                          pending={play.isPending}
                        />
                        <TorToolbar
                          onOpen={openTorTool}
                          onCombat={() => {
                            setCombatOpen(true);
                          }}
                        />
                        <TolkienGlossaryButton className="self-start" />
                      </>
                    ) : (
                      <QuestionBar
                        inputRef={questionRef}
                        chaosFactor={state.adventure.chaosFactor}
                        settings={state.ruleSettings}
                        pending={play.isPending}
                        onAsk={(input) => run('askFateQuestion', { params, body: input })}
                      />
                    )}
                    <GmTools
                      onOpen={(tool) => {
                        openDialog(tool);
                      }}
                      onCorrect={() => {
                        setCorrection({ way: claudePlays ? 'note' : 'back' });
                      }}
                      onIllustrate={() => {
                        illustrate();
                      }}
                      onCloseScene={() => {
                        setClosing(true);
                      }}
                    />
                    <form
                      className="flex gap-2"
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!note.trim() || !state.currentScene) return;
                        addNote.mutate(
                          { body: note.trim(), sceneId: state.currentScene.id },
                          {
                            onSuccess: () => {
                              setNote('');
                            },
                          },
                        );
                      }}
                    >
                      <TextField
                        label={<span className="sr-only">{t('table.note.label')}</span>}
                        hint={
                          <span className="max-sm:hidden short:hidden">{t('table.note.hint')}</span>
                        }
                        className="flex-1"
                        placeholder={t('table.note.placeholder')}
                        value={note}
                        maxLength={10_000}
                        onChange={(e) => {
                          setNote(e.target.value);
                        }}
                        onSelect={(e) => {
                          const input = e.currentTarget;
                          setNoteSelection(
                            input.value
                              .slice(input.selectionStart ?? 0, input.selectionEnd ?? 0)
                              .trim(),
                          );
                        }}
                      />
                      <Button
                        type="submit"
                        size="sm"
                        variant="ghost"
                        className="self-start sm:mt-1"
                        disabled={!note.trim()}
                      >
                        ✎ {t('table.note.submit')}
                      </Button>
                    </form>
                    <div className="-mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                      {(['characters', 'threads'] as const).map((list) => (
                        <Button
                          key={list}
                          size="sm"
                          variant="ghost"
                          className="border border-line"
                          onClick={() => {
                            setElementDraft({ list, name: noteSelection || note.trim() });
                            openDialog('element');
                          }}
                        >
                          {list === 'characters'
                            ? t('table.note.addCharacter')
                            : t('table.note.addThread')}
                        </Button>
                      ))}
                      <p className="min-w-0 flex-1 basis-48 text-xs text-muted">
                        {t('table.note.toLists')}
                      </p>
                    </div>
                  </>
                ) : null}
              </div>
            </section>
          </main>

          <aside
            className="hidden min-w-0 overflow-x-hidden overflow-y-auto border-l border-line px-4 py-5 lg:block"
            aria-labelledby="why-title"
          >
            <h2
              id="why-title"
              className="mb-3 text-xs font-semibold tracking-wide text-muted uppercase"
            >
              {t('table.why.title')}
            </h2>
            {whyPanel}
          </aside>
        </div>

        <Dialog
          open={listsOpen && !isDesktop}
          onClose={() => {
            setListsOpen(false);
          }}
          title={t('table.listsSheet')}
          placement="bottom"
        >
          {statePanel}
        </Dialog>
        <Dialog
          open={whyOpen && !isDesktop}
          onClose={() => {
            setWhyOpen(false);
          }}
          title={t('table.why.title')}
          placement="bottom"
        >
          {whyPanel}
        </Dialog>

        <Dialog
          open={closing && inScene}
          onClose={() => {
            setClosing(false);
          }}
          title={t('sceneClose.title', { number: state.currentScene?.number ?? 0 })}
          placement="side"
        >
          <SceneClosePanel
            state={state}
            events={currentSceneEvents}
            elementName={elementName}
            pending={play.isPending}
            onSubmit={(body) => {
              void run('endScene', { params, body }).then(
                () => {
                  setClosing(false);
                },
                () => undefined,
              );
            }}
          />
        </Dialog>

        <Dialog
          open={retconTarget !== null}
          onClose={() => {
            setRetconTarget(null);
          }}
          title={t('table.feed.retconTitle')}
        >
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (!retconTarget || !retconReason.trim()) return;
              void run('retcon', {
                params: { eventId: retconTarget.id },
                body: { reason: retconReason.trim() },
              }).then(
                () => {
                  setRetconTarget(null);
                  setRetconReason('');
                },
                () => undefined,
              );
            }}
          >
            <p className="text-sm text-muted">{t('table.feed.retconHint')}</p>
            <TextField
              data-autofocus
              label={t('table.feed.retconReason')}
              value={retconReason}
              maxLength={500}
              required
              onChange={(e) => {
                setRetconReason(e.target.value);
              }}
            />
            <Button
              type="submit"
              variant="danger"
              className="self-end"
              disabled={!retconReason.trim() || play.isPending}
            >
              {t('table.feed.retcon')}
            </Button>
          </form>
        </Dialog>

        <CorrectionDialog
          draft={readOnly ? null : correction}
          onClose={() => {
            setCorrection(null);
          }}
          state={state}
          titleOf={(event) => cardTitle(event, t, locale, elementName)}
          pending={play.isPending}
          onNote={(text, targetEventId) =>
            run('correctGm', {
              params,
              body: { op: 'add', text, ...(targetEventId ? { targetEventId } : {}) },
            })
          }
          onBack={(target, reason) =>
            run('backtrack', { params, body: { ...target, ...(reason ? { reason } : {}) } })
          }
        />

        <IllustrateDialog
          draft={illustrating}
          campaignId={state.campaign.id}
          adventureId={adventureId}
          onClose={() => {
            setIllustrating(null);
          }}
        />

        <PlayDialogs
          open={dialog}
          onClose={() => {
            setDialog(null);
          }}
          state={state}
          run={run}
          pending={play.isPending}
          tables={tables.data}
          elementName={elementName}
          elementDraft={elementDraft}
          {...(dialogTable ? { meaningTableId: dialogTable } : {})}
        />

        {bookPlay?.book ? (
          <Dialog
            open={bookOpen}
            onClose={() => {
              setBookOpen(false);
            }}
            title={t('book.title')}
            placement="side"
          >
            <BookPanel
              adventureId={adventureId}
              campaignId={state.campaign.id}
              play={bookPlay}
              readOnly={readOnly}
              rollAs={isTor ? (company.data?.heroes[0]?.id ?? null) : null}
              onRoll={(preset) => {
                setBookOpen(false);
                setBackToBook(true);
                setSkillPreset(preset);
                setTorTool('skill');
              }}
              onStarted={(what) => {
                setBookOpen(false);
                if (what === 'combat') setCombatOpen(true);
                else openTorTool(what);
              }}
            />
          </Dialog>
        ) : null}

        {isTor && company.data ? (
          <TorDialogs
            open={torTool}
            onClose={() => {
              setTorTool(null);
              if (backToBook) {
                setBackToBook(false);
                setBookOpen(true);
              }
            }}
            skillPreset={skillPreset}
            company={company.data}
            adventureId={adventureId}
            run={runTor}
            pending={play.isPending}
          />
        ) : null}
        {isTor && company.data ? (
          <JourneyDialog
            open={torTool === 'journey' && !readOnly}
            onClose={() => {
              setTorTool(null);
            }}
            company={company.data}
            events={events}
            veiled={dice.veiled}
            adventureId={adventureId}
            run={runTor}
            pending={play.isPending}
          />
        ) : null}
        {isTor && company.data ? (
          <CouncilDialog
            open={torTool === 'council' && !readOnly}
            onClose={() => {
              setTorTool(null);
            }}
            company={company.data}
            adventureId={adventureId}
            run={runTor}
            pending={play.isPending}
          />
        ) : null}
        {isTor && company.data ? (
          <QuestDialog
            open={torTool === 'quest' && !readOnly}
            onClose={() => {
              setTorTool(null);
            }}
            company={company.data}
            adventureId={adventureId}
            run={runTor}
            pending={play.isPending}
          />
        ) : null}
        {isTor && company.data ? (
          <RestDialog
            open={torTool === 'rest' && !readOnly}
            onClose={() => {
              setTorTool(null);
            }}
            company={company.data}
            adventureId={adventureId}
            run={runTor}
            pending={play.isPending}
          />
        ) : null}
        {isTor && company.data ? (
          <HarmDialog
            open={torTool === 'harm' && !readOnly}
            onClose={() => {
              setTorTool(null);
            }}
            company={company.data}
            adventureId={adventureId}
            run={runTor}
            pending={play.isPending}
          />
        ) : null}
        {isTor && company.data ? (
          <ShadowDialog
            open={torTool === 'shadow' && !readOnly}
            onClose={() => {
              setTorTool(null);
            }}
            heroId={shadowHero}
            onHero={setShadowHero}
            company={company.data}
            events={events}
            adventureId={adventureId}
            run={runTor}
            pending={play.isPending}
          />
        ) : null}
        {isTor && company.data ? (
          <FellowshipDialog
            open={torTool === 'fellowship' && !readOnly}
            onClose={() => {
              setTorTool(null);
            }}
            company={company.data}
            adventureId={adventureId}
            run={runTor}
            pending={play.isPending}
          />
        ) : null}
        {isTor && company.data ? (
          <MilestoneDialog
            open={torTool === 'milestone' && !readOnly}
            onClose={() => {
              setTorTool(null);
            }}
            company={company.data}
            adventureId={adventureId}
            run={runTor}
            pending={play.isPending}
            sceneMilestone={
              state.currentScene ? milestonesGiven.scenes.has(state.currentScene.id) : false
            }
          />
        ) : null}
        {isTor && company.data ? (
          <CombatDialog
            open={combatOpen && !readOnly}
            onClose={() => {
              setCombatOpen(false);
            }}
            company={company.data}
            events={events}
            veiled={dice.veiled}
            adventureId={adventureId}
            run={runTor}
            pending={play.isPending}
          />
        ) : null}

        <ListSetsDialog
          open={listSetsOpen && !readOnly}
          onClose={() => {
            setListSetsOpen(false);
          }}
          state={state}
          elementName={elementName}
          run={runListSet}
          pending={play.isPending}
        />

        {editingPrepared && !readOnly ? (
          <PreparedDialog
            value={prepared}
            pending={savePrepared.isPending}
            onClose={() => {
              setEditingPrepared(false);
            }}
            onSave={(value) => {
              savePrepared.mutate(value);
            }}
          />
        ) : null}

        <PlayGuide open={guide.open} onClose={guide.close} />

        {effects.active ? (
          <DiceOverlay roll={dice.current} onDone={dice.next} onReveal={dice.reveal} />
        ) : null}

        <FxLayer
          fx={fx.current}
          still={specialFx.still}
          visual={specialFx.active}
          onDone={fx.next}
        />
        <TableSounds
          scope={adventureId}
          events={events}
          ready={eventsData.isSuccess}
          dice3d={effects.active}
        />

        <CommandPalette
          open={paletteOpen}
          onClose={() => {
            setPaletteOpen(false);
          }}
          commands={commands}
        />
      </div>
    </GmVoiceProvider>
  );
}
