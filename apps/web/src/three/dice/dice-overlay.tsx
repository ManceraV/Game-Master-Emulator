/**
 * Dados 3D sobre la Mesa (docs/09 §Dados). Este módulo va en el paquete principal; la escena con
 * Three.js se descarga aparte la primera vez que hace falta.
 *
 * Es decorativo: la tarjeta del feed ya dice el resultado y su explicación, así que la capa no
 * recibe foco ni clics (salvo «Saltar») y se oculta a los lectores de pantalla.
 */
import { internalLabel, type Locale } from '@gme/content';
import {
  Component,
  type ErrorInfo,
  lazy,
  type ReactNode,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import { actorText } from '../../campaign/sharing.tsx';
import { useLocale } from '../../i18n/index.ts';
import type { OracleEvent } from '../../lib/types.ts';
import { topSeq } from '../reveal.ts';
import { resinFor } from './palette.ts';
import { type DicePlan, dieLabels, type PlannedGroup, planDice } from './plan.ts';

/** La tipografía de los números (la de los títulos): el atlas se pinta cuando ya está. */
const DICE_FONT = '600 64px "Fraunces Variable"';

function loadScene() {
  const font =
    'fonts' in document ? document.fonts.load(DICE_FONT).catch(() => []) : Promise.resolve([]);
  return Promise.all([import('./dice-scene.tsx'), font]).then(([scene]) => scene);
}
const DiceScene = lazy(loadScene);

/** Descarga la escena y la tipografía antes de la primera tirada, sin bloquear nada. */
export function preloadDice(): void {
  void loadScene();
}

/** Cuánto se quedan los dados quietos a la vista antes de irse, y cuánto dura el fundido. */
const HOLD_MS = 1600;
const FADE_MS = 300;
/**
 * Por si algo se atasca (WebGL perdido, pestaña en segundo plano…): la capa nunca se queda. Hay un
 * plazo para cargar (Three.js, la fuente y la física) y otro, desde que ruedan, para pararse: una
 * tirada dura 5 s como mucho, más margen para los equipos lentos.
 */
const LOAD_SAFETY_MS = 12_000;
const PLAY_SAFETY_MS = 10_000;
/** Tiradas en espera como mucho; si llegan más (mesa compartida), se descartan las viejas. */
const MAX_QUEUE = 3;

export interface DiceRollView {
  id: string;
  /** Eventos que se tiran juntos: sus tarjetas esperan a que paren los dados. */
  eventIds: string[];
  plan: DicePlan;
  /** Quién tiró, si no fue la persona que mira («Ana jugó», «Jugada de Claude…»). */
  who: string | null;
}

interface QueueOptions {
  /** Aventura: al cambiar, se olvida lo visto. */
  scope: string;
  events: readonly OracleEvent[];
  /** El feed ya cargó: lo que haya entonces es historia y no se anima. */
  ready: boolean;
  active: boolean;
  meId: string | null;
}

/** Lo que lleva visto la cola: el último evento y las tiradas que esperan. */
interface Tracked {
  scope: string;
  maxSeq: number;
  queue: DiceRollView[];
}

/**
 * Cola de tiradas nuevas: las que llegan después de abrir la Mesa (propias o de la mesa
 * compartida). Los eventos de una misma llegada se tiran juntos.
 *
 * Se calcula al pintar (con lo visto la vez anterior), no en un efecto: así un evento nuevo ya
 * está tapado en el mismo render en que llega, y nada que dependa de `veiled` (la tarjeta, la vela,
 * las miniaturas del combate) lo ve antes de tiempo.
 */
export function useDiceQueue({ scope, events, ready, active, meId }: QueueOptions) {
  const { t } = useTranslation();
  const [tracked, setTracked] = useState<Tracked | null>(null);
  /** Tirada en pantalla cuyos dados ya pararon: su tarjeta ya se puede ver. */
  const [revealed, setRevealed] = useState<string | null>(null);

  if (ready) {
    const top = topSeq(events);
    if (tracked?.scope !== scope) {
      setTracked({ scope, maxSeq: top, queue: [] });
    } else if (top > tracked.maxSeq) {
      const since = tracked.maxSeq;
      const fresh = events.filter((e) => e.seq > since && e.rolls.length > 0);
      let queue = tracked.queue;
      if (active && fresh.length > 0) {
        const other = fresh.find((e) => e.actorType === 'mcpClient' || e.actorId !== meId);
        const view: DiceRollView = {
          id: fresh.map((e) => e.id).join('+'),
          eventIds: fresh.map((e) => e.id),
          plan: planDice(fresh.flatMap((e) => e.rolls)),
          who: other ? actorText(other, t) : null,
        };
        if (view.plan.dice.length > 0) queue = [...queue, view].slice(-MAX_QUEUE);
      }
      setTracked({ scope, maxSeq: top, queue });
    }
  }
  const queue = useMemo(() => (tracked?.scope === scope ? tracked.queue : []), [tracked, scope]);

  const next = useCallback(() => {
    setTracked((s) => (s ? { ...s, queue: s.queue.slice(1) } : s));
  }, []);
  const reveal = useCallback((id: string) => {
    setRevealed(id);
  }, []);
  /** Eventos cuyas tarjetas esperan a los dados: así el feed no adelanta el resultado. */
  const veiled = useMemo(
    () => new Set(queue.flatMap((view) => (view.id === revealed ? [] : view.eventIds))),
    [queue, revealed],
  );
  return { current: queue[0] ?? null, next, reveal, veiled };
}

/** Lo que ocupa la tarjeta mientras sus dados ruedan. */
export function RollingCard() {
  const { t } = useTranslation();
  return (
    <div className="gme-card flex items-center gap-2 px-4 py-5 text-sm text-muted">
      <span aria-hidden="true" className="animate-pulse">
        ⚄
      </span>
      {t('dice.rolling')}
    </div>
  );
}

/** Si la escena falla (sin WebGL, error de carga…), se cierra la capa y no se vuelve a intentar. */
class SceneBoundary extends Component<{ onError: () => void; children: ReactNode }> {
  override state = { failed: false };
  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }
  override componentDidCatch(error: unknown, info: ErrorInfo): void {
    console.warn('Dados 3D desactivados en esta sesión:', error, info.componentStack);
    this.props.onError();
  }
  override render(): ReactNode {
    return this.state.failed ? null : this.props.children;
  }
}

function capitalize(text: string, locale: Locale): string {
  return text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);
}

function useGroupText() {
  const { t } = useTranslation();
  const locale = useLocale();
  return useCallback(
    (group: PlannedGroup): { name: string; values: string } => {
      const known = internalLabel('rollPurpose', group.purpose, locale);
      const name =
        group.tor === 'success'
          ? t('dice.successDice')
          : known === group.purpose || group.purpose === 'dice.expression'
            ? `d${String(group.sides)}`
            : capitalize(known, locale);
      const values = group.results
        .map((r) => {
          if (group.tor === 'feat' && r === 11) return t('dice.eye');
          if (group.tor === 'feat' && r === 12) return t('dice.rune');
          if (group.tor === 'success' && r === 6) return '6 ✦';
          return String(r);
        })
        .join(', ');
      return { name, values };
    },
    [t, locale],
  );
}

function Caption({ roll, settled }: { roll: DiceRollView; settled: boolean }) {
  const { t } = useTranslation();
  const text = useGroupText();
  const chip =
    'flex items-center gap-1.5 rounded-full bg-black/65 px-3 py-1 text-white shadow backdrop-blur-sm';
  return (
    <ul className="flex min-h-8 flex-wrap justify-center gap-1.5 text-sm">
      {roll.who ? <li className={chip}>{roll.who}</li> : null}
      {settled
        ? roll.plan.groups.map((group, i) => {
            const { name, values } = text(group);
            return (
              <li key={`${group.purpose}-${String(group.sides)}`} className={chip}>
                <span
                  className="size-2.5 shrink-0 rounded-full ring-1 ring-white/40"
                  style={{ background: resinFor(roll.plan, i).body }}
                />
                <span>
                  {name}: <strong className="font-semibold">{values}</strong>
                </span>
              </li>
            );
          })
        : null}
      {settled && roll.plan.hidden > 0 ? (
        <li className={chip}>{t('dice.hidden', { count: roll.plan.hidden })}</li>
      ) : null}
    </ul>
  );
}

export function DiceOverlay({
  roll,
  onDone,
  onReveal,
}: {
  roll: DiceRollView | null;
  onDone: () => void;
  /** Los dados de `roll` pararon: ya se puede mostrar su tarjeta. */
  onReveal: (id: string) => void;
}) {
  const { t } = useTranslation();
  // La escena se monta con la primera tirada y se queda (oculta y sin pintar) para las siguientes.
  const [mounted, setMounted] = useState(false);
  const [failed, setFailed] = useState(false);
  const [shown, setShown] = useState<{
    id: string | null;
    playing: boolean;
    faces: string[] | null;
    leaving: boolean;
  }>({ id: null, playing: false, faces: null, leaving: false });
  if (roll && !mounted && !failed) setMounted(true);
  if ((roll?.id ?? null) !== shown.id)
    setShown({ id: roll?.id ?? null, playing: false, faces: null, leaving: false });

  const onStart = useCallback(() => {
    setShown((s) => (s.playing ? s : { ...s, playing: true }));
  }, []);
  const onSettled = useCallback((faces: string[]) => {
    setShown((s) => ({ ...s, faces }));
  }, []);
  const onError = useCallback(() => {
    setFailed(true);
    setMounted(false);
    onDone();
  }, [onDone]);

  const settled = shown.faces !== null;
  const playing = shown.playing;
  const leaving = shown.leaving;
  useEffect(() => {
    if (!roll || settled) return;
    const safety = window.setTimeout(onDone, playing ? PLAY_SAFETY_MS : LOAD_SAFETY_MS);
    return () => {
      window.clearTimeout(safety);
    };
  }, [roll, playing, settled, onDone]);

  useEffect(() => {
    if (!roll) return;
    // En captura y sin propagar: Escape salta los dados sin cerrar el diálogo de debajo.
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      onDone();
    };
    window.addEventListener('keydown', onKey, { capture: true });
    return () => {
      window.removeEventListener('keydown', onKey, { capture: true });
    };
  }, [roll, onDone]);

  useEffect(() => {
    if (settled && shown.id) onReveal(shown.id);
  }, [settled, shown.id, onReveal]);
  useEffect(() => {
    if (!settled) return;
    const hold = window.setTimeout(() => {
      setShown((s) => ({ ...s, leaving: true }));
    }, HOLD_MS);
    return () => {
      window.clearTimeout(hold);
    };
  }, [settled]);
  useEffect(() => {
    if (!leaving) return;
    const fade = window.setTimeout(onDone, FADE_MS);
    return () => {
      window.clearTimeout(fade);
    };
  }, [leaving, onDone]);

  // Tras un fallo la capa no se muestra más, pero la cola tiene que seguir vaciándose.
  useEffect(() => {
    if (failed && roll) onDone();
  }, [failed, roll, onDone]);

  const expected = useMemo(
    () => roll?.plan.dice.map((d) => dieLabels(d.kind)[d.value] ?? '').join(' ') ?? '',
    [roll],
  );

  if (!mounted || failed) return null;
  const visible = roll !== null && !leaving;
  return (
    <div
      aria-hidden="true"
      data-testid="dice-overlay"
      data-state={roll ? (settled ? 'settled' : 'rolling') : 'idle'}
      data-expected={expected}
      data-faces={shown.faces?.join(' ') ?? ''}
      // Por encima de los diálogos (z-50: el panel de combate) y por debajo de los avisos (z-60).
      className={`pointer-events-none fixed inset-0 z-[55] flex items-center justify-center p-3 transition-opacity duration-300 ${
        visible ? 'opacity-100' : 'opacity-0'
      } ${roll ? '' : 'invisible'}`}
    >
      <div className="absolute inset-0 bg-black/35" />
      <div className="relative flex w-full max-w-3xl flex-col gap-2">
        <div className="relative mx-auto aspect-[4/5] max-h-[64dvh] w-full sm:aspect-[16/10]">
          <SceneBoundary onError={onError}>
            <Suspense fallback={null}>
              <DiceScene roll={roll} onStart={onStart} onSettled={onSettled} />
            </Suspense>
          </SceneBoundary>
          {roll ? (
            <button
              type="button"
              tabIndex={-1}
              onClick={onDone}
              className="pointer-events-auto absolute top-2 right-2 rounded-full bg-black/60 px-3 py-1 text-sm text-white backdrop-blur-sm hover:bg-black/75"
            >
              {t('dice.skip')}
            </button>
          ) : null}
        </div>
        {roll ? <Caption roll={roll} settled={settled} /> : null}
      </div>
    </div>
  );
}
