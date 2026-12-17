/**
 * Efectos especiales sobre la Mesa (docs/09 §7): un éxito, un fracaso, la runa de Gandalf, el Ojo
 * de Sauron o las palabras de inspiración. Este módulo va en el paquete principal; lo que pinta se
 * descarga aparte.
 *
 * Es decorativo: la tarjeta ya lo dice todo. No recibe foco ni clics, se oculta a los lectores de
 * pantalla y se quita en cuanto alguien toca algo.
 */
import type { Locale } from '@gme/content';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { OracleEvent } from '../lib/types.ts';
import { soundOf } from '../sound/cues.ts';
import { playSound } from '../sound/engine.ts';
import type { Playing } from '../sound/synth.ts';
import { revealedSince, topSeq } from '../three/reveal.ts';
import { cuesOf, type FxCue } from './cues.ts';

/** Efectos en espera como mucho: si la mesa va deprisa, se ven los últimos. */
const MAX_QUEUE = 3;
/** Por si la pestaña se queda atrás o algo falla: la capa nunca se queda puesta. */
const SAFETY_MS = 8000;
const SKIP_MS = 180;
/** Primero se ve lo que salió en los dados; luego llega el efecto. */
const LEAD_MS = 450;
/** Sin la imagen, cuánto se espera antes de que suene el siguiente. */
const SOUND_ONLY_MS = { sign: 1400, words: 2200 } as const;

interface QueueOptions {
  /** Aventura: al cambiar, se olvida lo visto. */
  scope: string;
  events: readonly OracleEvent[];
  /** El feed ya cargó: lo que haya entonces es historia y no da efectos. */
  ready: boolean;
  /** Eventos cuya tarjeta espera a los dados: su efecto llega cuando se paran. */
  veiled: ReadonlySet<string>;
  active: boolean;
  locale: Locale;
}

export interface QueuedFx {
  id: string;
  cue: FxCue;
}

interface Tracked {
  scope: string;
  maxSeq: number;
  queue: QueuedFx[];
}

/**
 * Efectos de lo que va llegando, propio o de la mesa compartida. Como la cola de dados, se calcula
 * al pintar a partir de lo visto la vez anterior.
 */
export function useFxQueue({ scope, events, ready, veiled, active, locale }: QueueOptions) {
  const [tracked, setTracked] = useState<Tracked | null>(null);
  if (ready) {
    if (tracked?.scope !== scope) {
      setTracked({ scope, maxSeq: topSeq(events), queue: [] });
    } else {
      const visible = revealedSince(events, tracked.maxSeq, veiled);
      const last = visible.at(-1);
      if (last) {
        const fresh = active
          ? cuesOf(visible, locale).map((cue) => ({ id: `${last.id}:${cue.kind}`, cue }))
          : [];
        setTracked({
          scope,
          maxSeq: last.seq,
          queue: [...tracked.queue, ...fresh].slice(-MAX_QUEUE),
        });
      }
    }
  }
  const next = useCallback(() => {
    setTracked((s) => (s ? { ...s, queue: s.queue.slice(1) } : s));
  }, []);
  return { current: tracked?.scope === scope ? (tracked.queue[0] ?? null) : null, next };
}

const describe = (cue: FxCue): string =>
  cue.kind === 'sign' ? cue.sign : cue.words.map((w) => `${w.text}=${w.theme ?? '—'}`).join(' ');

export function FxLayer({
  fx,
  still,
  visual = true,
  onDone,
}: {
  fx: QueuedFx | null;
  still: boolean;
  /** Con los efectos apagados solo queda el sonido. */
  visual?: boolean;
  onDone: () => void;
}) {
  if (!fx) return null;
  if (!visual) return <FxSound key={fx.id} cue={fx.cue} onDone={onDone} />;
  // Cada efecto estrena lienzo: así uno nunca pinta sobre los restos del anterior.
  return <FxPlayer key={fx.id} cue={fx.cue} still={still} onDone={onDone} />;
}

function FxSound({ cue, onDone }: { cue: FxCue; onDone: () => void }) {
  useEffect(() => {
    const start = window.setTimeout(() => playSound(soundOf(cue)), LEAD_MS);
    const end = window.setTimeout(onDone, LEAD_MS + SOUND_ONLY_MS[cue.kind]);
    return () => {
      window.clearTimeout(start);
      window.clearTimeout(end);
    };
  }, [cue, onDone]);
  return null;
}

function FxPlayer({ cue, still, onDone }: { cue: FxCue; still: boolean; onDone: () => void }) {
  const { t } = useTranslation();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<'loading' | 'playing' | 'leaving'>('loading');
  /** Lo que suena con el efecto; `false` si alguien lo quitó antes de empezar. */
  const sound = useRef<Playing | false | null>(null);
  const sign = cue.kind === 'sign' ? cue.sign : null;
  const caption = sign === 'rune' ? t('fx.rune') : sign === 'eye' ? t('fx.eye') : null;

  useEffect(() => {
    const target = canvas.current;
    // Con la pestaña oculta no hay nadie mirando: no se guarda para después.
    if (!target || document.visibilityState === 'hidden') {
      onDone();
      return;
    }
    let stop: (() => void) | null = null;
    let left = false;
    const safety = window.setTimeout(onDone, SAFETY_MS);
    const lead = new Promise((resolve) => window.setTimeout(resolve, LEAD_MS));
    void Promise.all([import('./scene.ts'), lead]).then(
      ([{ playFx }]) => {
        if (left) return;
        stop = playFx(target, cue, {
          caption,
          still,
          onStart: () => {
            if (sound.current === null) sound.current = playSound(soundOf(cue));
            // Si alguien ya tocó algo, se sigue yendo.
            setState((s) => (s === 'leaving' ? s : 'playing'));
          },
          onDone,
        });
      },
      (error: unknown) => {
        console.warn('Efectos especiales no disponibles:', error);
        if (!left) onDone();
      },
    );
    return () => {
      left = true;
      window.clearTimeout(safety);
      stop?.();
    };
  }, [cue, caption, still, onDone]);

  // Un clic o una tecla lo quitan; no los consume: quien escribe sigue escribiendo.
  useEffect(() => {
    const leave = (): void => {
      if (sound.current) sound.current.stop();
      sound.current = false;
      setState('leaving');
    };
    window.addEventListener('pointerdown', leave, { capture: true });
    window.addEventListener('keydown', leave, { capture: true });
    return () => {
      window.removeEventListener('pointerdown', leave, { capture: true });
      window.removeEventListener('keydown', leave, { capture: true });
    };
  }, []);
  useEffect(() => {
    if (state !== 'leaving') return;
    const timer = window.setTimeout(onDone, SKIP_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [state, onDone]);

  return (
    <canvas
      ref={canvas}
      aria-hidden="true"
      data-testid="fx-layer"
      data-state={state}
      data-cue={describe(cue)}
      // Encima de los dados (z-55), que siguen a la vista un momento, y debajo de los avisos (z-60).
      className={`pointer-events-none fixed inset-0 z-[56] size-full transition-opacity duration-200 ${
        state === 'leaving' ? 'opacity-0' : 'opacity-100'
      }`}
    />
  );
}
