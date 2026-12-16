/**
 * Pinta un efecto especial en un canvas a pantalla completa (docs/09 §7). Este módulo, con las
 * escenas, se descarga aparte la primera vez que hace falta.
 */
import type { FxCue } from './cues.ts';
import type { Frame } from './particles.ts';
import { signScene } from './sign-scene.ts';
import { wordsScene } from './words-scene.ts';

export interface FxScene {
  /** Segundos. */
  duration: number;
  step: (t: number, dt: number) => void;
  draw: (t: number, opacity: number) => void;
}

const FADE_IN = 0.18;
const FADE_OUT = 0.4;
/** Más densidad no se nota en algo tan difuso, y cuesta el doble. */
const MAX_RATIO = 1.5;
const FONT_TO_LOAD = '600 64px "Fraunces Variable"';

interface PlayOptions {
  /** Rótulo de la runa y el Ojo, para quien aún no los conoce. */
  caption: string | null;
  /** Menos movimiento: una sola imagen quieta en vez de la animación. */
  still: boolean;
  onStart: () => void;
  onDone: () => void;
}

/** Empieza el efecto. Devuelve cómo pararlo (sin avisar a `onDone`). */
export function playFx(canvas: HTMLCanvasElement, cue: FxCue, options: PlayOptions): () => void {
  let stopped = false;
  let raf = 0;
  let timer = 0;
  const { still, onStart, onDone } = options;

  const begin = (): void => {
    if (stopped) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!ctx || w === 0 || h === 0) {
      onDone();
      return;
    }
    const ratio = Math.min(MAX_RATIO, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    const k = Math.min(1.3, Math.max(0.7, Math.min(w, h) / 720));
    const frame: Frame = { w, h, k };
    ctx.scale(ratio, ratio);
    const scene =
      cue.kind === 'words'
        ? wordsScene(ctx, cue.words, frame, ratio)
        : signScene(ctx, cue.sign, frame, ratio, options.caption);
    const paint = (t: number, opacity: number): void => {
      ctx.clearRect(0, 0, w, h);
      scene.draw(t, opacity);
    };
    onStart();

    if (still) {
      const at = scene.duration * 0.55;
      for (let t = 0; t < at; t += 1 / 30) scene.step(t, 1 / 30);
      paint(at, 1);
      timer = window.setTimeout(onDone, scene.duration * 1000);
      return;
    }
    let start: number | null = null;
    let last = 0;
    const tick = (now: number): void => {
      if (stopped) return;
      start ??= now;
      const t = (now - start) / 1000;
      if (t >= scene.duration) {
        ctx.clearRect(0, 0, w, h);
        onDone();
        return;
      }
      scene.step(t, Math.min(0.05, t - last));
      last = t;
      paint(t, Math.min(1, t / FADE_IN, (scene.duration - t) / FADE_OUT));
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
  };

  const fonts = 'fonts' in document ? document.fonts.load(FONT_TO_LOAD) : Promise.resolve([]);
  void fonts.then(begin, begin);
  return () => {
    stopped = true;
    window.cancelAnimationFrame(raf);
    window.clearTimeout(timer);
  };
}
