/**
 * Campo de batalla del combate de The One Ring (docs/09 §5): en 3D, con miniaturas, si los efectos
 * 3D están encendidos; si no, el escenario 2D de siempre. Este módulo va en el paquete principal;
 * la escena con Three.js se descarga aparte al abrir el combate.
 *
 * En 3D, el escenario 2D sigue en la página, solo para lectores de pantalla: dice lo mismo que las
 * miniaturas y sus etiquetas, con la estructura de franjas y grupos. Mientras la escena carga (o si
 * falla), se ve el 2D.
 */
import {
  Component,
  type ErrorInfo,
  lazy,
  type ReactNode,
  Suspense,
  useCallback,
  useState,
} from 'react';
import { useMediaQuery } from '../../lib/media.ts';
import { useTheme } from '../../lib/theme.ts';
import type { OracleEvent } from '../../lib/types.ts';
import { CombatStage } from '../../table/tor/combat-stage.tsx';
import type { CombatStageState } from '../../table/tor/combat-state.ts';
import { softwareWebGl, useEffects3d } from '../effects.ts';
import { type GestureBatch, useCombatPlayback } from './gestures.ts';

const CombatScene = lazy(() => import('./combat-scene.tsx'));

type Phase = 'loading' | 'idle' | 'animating';

class SceneBoundary extends Component<{ onError: () => void; children: ReactNode }> {
  override state = { failed: false };
  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }
  override componentDidCatch(error: unknown, info: ErrorInfo): void {
    console.warn('Combate 3D desactivado en esta sesión:', error, info.componentStack);
    this.props.onError();
  }
  override render(): ReactNode {
    return this.state.failed ? null : this.props.children;
  }
}

function Board3d({ state, batch }: { state: CombatStageState; batch: GestureBatch | null }) {
  const [phase, setPhase] = useState<Phase>('loading');
  const [failed, setFailed] = useState(false);
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const theme = useTheme();
  const onError = useCallback(() => {
    setFailed(true);
  }, []);
  if (failed) return <CombatStage state={state} />;
  const ready = phase !== 'loading';
  return (
    <div
      data-testid="combat-board"
      data-state={phase}
      className={ready ? undefined : 'relative overflow-hidden'}
    >
      <div className={ready ? 'sr-only' : undefined}>
        <CombatStage state={state} />
      </div>
      {/* Las miniaturas y sus etiquetas repiten lo que ya dice el escenario 2D. */}
      <div
        aria-hidden="true"
        className={ready ? undefined : 'pointer-events-none absolute inset-x-0 top-0 opacity-0'}
      >
        <SceneBoundary onError={onError}>
          <Suspense fallback={null}>
            <CombatScene
              state={state}
              batch={batch}
              still={reducedMotion}
              software={softwareWebGl()}
              theme={theme}
              onPhase={setPhase}
            />
          </Suspense>
        </SceneBoundary>
      </div>
    </div>
  );
}

export function CombatStageView({
  state,
  events,
  veiled,
}: {
  state: CombatStageState;
  /** Registro de la aventura: de aquí salen los gestos. */
  events: readonly OracleEvent[];
  /** Eventos cuyos dados 3D aún ruedan: el tablero espera a que paren. */
  veiled: ReadonlySet<string>;
}) {
  const effects = useEffects3d();
  const { shown, batch } = useCombatPlayback({ state, events, veiled });
  if (!effects.active) return <CombatStage state={shown} />;
  return <Board3d state={shown} batch={batch} />;
}
