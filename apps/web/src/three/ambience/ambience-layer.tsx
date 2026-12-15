/**
 * Ambiente de mesa detrás de la Mesa (docs/09 §4). Este módulo va en el paquete principal; la
 * escena con Three.js se descarga aparte, un momento después de abrir la Mesa.
 *
 * Es decorativo: sin foco, sin clics y oculto a los lectores de pantalla. Si falla, desaparece y
 * queda el fondo de siempre.
 */
import {
  Component,
  type ErrorInfo,
  lazy,
  type ReactNode,
  Suspense,
  useCallback,
  useEffect,
  useState,
  useSyncExternalStore,
} from 'react';
import type { OracleEvent } from '../../lib/types.ts';
import { type PulseKind, strongestPulse } from './cues.ts';
import type { Accent, AmbienceTheme } from './palette.ts';

const AmbienceScene = lazy(() => import('./ambience-scene.tsx'));

/** Espera antes de cargar la escena: primero, la Mesa y sus datos. */
const MOUNT_DELAY_MS = 600;

export interface Pulse {
  kind: PulseKind;
  /** Contador: cada pulso nuevo lo sube, aunque se repita el tipo. */
  n: number;
}

interface PulseOptions {
  /** Aventura: al cambiar, se olvida lo visto. */
  scope: string;
  events: readonly OracleEvent[];
  /** El feed ya cargó: lo que haya entonces es historia y no agita nada. */
  ready: boolean;
  /** Eventos cuya tarjeta espera a los dados: su pulso llega cuando se paran. */
  veiled: ReadonlySet<string>;
}

/** Eventos nuevos desde `since` cuya tarjeta ya se ve (se paran en el primero tapado). */
function revealedSince(
  events: readonly OracleEvent[],
  since: number,
  veiled: ReadonlySet<string>,
): OracleEvent[] {
  const fresh = events.filter((e) => e.seq > since).sort((a, b) => a.seq - b.seq);
  const visible: OracleEvent[] = [];
  for (const event of fresh) {
    if (veiled.has(event.id)) break;
    visible.push(event);
  }
  return visible;
}

/**
 * Pulsos de los eventos nuevos, en orden, cuando su tarjeta ya se ve: así la llama reacciona
 * al resultado y no antes de que paren los dados. Se calcula al pintar (con el estado de la
 * vez anterior), sin efectos.
 */
export function useAmbiencePulses({ scope, events, ready, veiled }: PulseOptions): Pulse | null {
  const [seen, setSeen] = useState<{ scope: string; maxSeq: number; pulse: Pulse | null } | null>(
    null,
  );
  if (ready) {
    if (seen?.scope !== scope) {
      setSeen({ scope, maxSeq: events.reduce((max, e) => Math.max(max, e.seq), -1), pulse: null });
    } else {
      const visible = revealedSince(events, seen.maxSeq, veiled);
      const last = visible.at(-1);
      if (last) {
        const kind = strongestPulse(visible);
        setSeen({
          scope,
          maxSeq: last.seq,
          pulse: kind ? { kind, n: (seen.pulse?.n ?? 0) + 1 } : seen.pulse,
        });
      }
    }
  }
  return seen?.scope === scope ? seen.pulse : null;
}

function subscribeVisibility(onChange: () => void): () => void {
  document.addEventListener('visibilitychange', onChange);
  return () => {
    document.removeEventListener('visibilitychange', onChange);
  };
}

/** Pestaña oculta (otra pestaña, ventana minimizada): la escena no pinta. */
export function useDocumentHidden(): boolean {
  return useSyncExternalStore(
    subscribeVisibility,
    () => document.visibilityState === 'hidden',
    () => false,
  );
}

class SceneBoundary extends Component<{ onError: () => void; children: ReactNode }> {
  override state = { failed: false };
  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }
  override componentDidCatch(error: unknown, info: ErrorInfo): void {
    console.warn('Ambiente 3D desactivado en esta sesión:', error, info.componentStack);
    this.props.onError();
  }
  override render(): ReactNode {
    return this.state.failed ? null : this.props.children;
  }
}

export interface AmbienceLayerProps {
  accent: Accent;
  theme: AmbienceTheme;
  level: number;
  pulse: Pulse | null;
  still: boolean;
  software: boolean;
}

export function AmbienceLayer({
  accent,
  theme,
  level,
  pulse,
  still,
  software,
}: AmbienceLayerProps) {
  const [mounted, setMounted] = useState(false);
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  const hidden = useDocumentHidden();

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setMounted(true);
    }, MOUNT_DELAY_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, []);
  const onReady = useCallback(() => {
    setReady(true);
  }, []);
  const onError = useCallback(() => {
    setFailed(true);
  }, []);

  if (failed) return null;
  const state = !ready ? 'loading' : hidden ? 'paused' : still ? 'still' : 'running';
  return (
    <div
      aria-hidden="true"
      data-testid="ambience"
      data-state={state}
      data-level={level.toFixed(2)}
      data-pulse={pulse?.kind ?? ''}
      // Detrás de todo el contenido de la Mesa (la raíz de la Mesa aísla el apilamiento).
      className={`pointer-events-none fixed inset-0 -z-10 transition-opacity duration-1000 ${
        ready ? 'opacity-100' : 'opacity-0'
      }`}
    >
      {mounted ? (
        <SceneBoundary onError={onError}>
          <Suspense fallback={null}>
            <AmbienceScene
              accent={accent}
              theme={theme}
              level={level}
              pulse={pulse}
              paused={hidden}
              still={still}
              software={software}
              onReady={onReady}
            />
          </Suspense>
        </SceneBoundary>
      ) : null}
    </div>
  );
}
