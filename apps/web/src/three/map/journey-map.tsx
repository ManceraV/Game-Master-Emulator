/**
 * Maqueta de Eriador del panel «Viaje» (docs/09 §6): en 3D si los efectos 3D están encendidos; si
 * no, nada (la tira de la ruta del panel ya dice lo mismo). Este módulo va en el paquete principal;
 * la escena con Three.js se descarga aparte al abrir el panel.
 *
 * La maqueta repite lo que dice la tira (por dónde va la Compañía, las paradas, los lugares), así
 * que queda fuera del árbol accesible.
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
import { softwareWebGl, useEffects3d } from '../effects.ts';
import type { MapJourney } from './map-scene.tsx';

const MapScene = lazy(() => import('./map-scene.tsx'));

type Phase = 'loading' | 'idle' | 'animating';

/** Proporción del lienzo: apaisado, para que quepa en el panel lateral. */
export const MAP_ASPECT = 1.55;

class SceneBoundary extends Component<{ onError: () => void; children: ReactNode }> {
  override state = { failed: false };
  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }
  override componentDidCatch(error: unknown, info: ErrorInfo): void {
    console.warn('Mapa 3D desactivado en esta sesión:', error, info.componentStack);
    this.props.onError();
  }
  override render(): ReactNode {
    return this.state.failed ? null : this.props.children;
  }
}

function Map3d(journey: MapJourney) {
  const [phase, setPhase] = useState<Phase>('loading');
  const [failed, setFailed] = useState(false);
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const theme = useTheme();
  const onError = useCallback(() => {
    setFailed(true);
  }, []);
  if (failed) return null;
  return (
    <div
      data-testid="journey-map"
      data-state={phase}
      aria-hidden="true"
      className="gme-card relative m-0 overflow-hidden"
      style={{ aspectRatio: String(MAP_ASPECT) }}
    >
      <SceneBoundary onError={onError}>
        <Suspense fallback={null}>
          <MapScene
            journey={journey}
            still={reducedMotion}
            software={softwareWebGl()}
            theme={theme}
            onPhase={setPhase}
          />
        </Suspense>
      </SceneBoundary>
    </div>
  );
}

export function JourneyMapView(journey: MapJourney) {
  const effects = useEffects3d();
  if (!effects.active) return null;
  return <Map3d {...journey} />;
}
