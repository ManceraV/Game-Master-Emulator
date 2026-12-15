/**
 * Preferencia de efectos 3D (docs/09): «auto» los enciende si el navegador tiene WebGL 2 y el
 * sistema no pide menos movimiento; «on» los fuerza (si hay WebGL); «off» los apaga.
 * Este módulo no importa Three.js: va en el paquete principal.
 */
import { useSyncExternalStore } from 'react';
import { useMediaQuery } from '../lib/media.ts';

export type EffectsSetting = 'auto' | 'on' | 'off';
export const EFFECTS_KEY = 'gme-effects-3d';
export const EFFECTS_SETTINGS: readonly EffectsSetting[] = ['auto', 'on', 'off'];

const listeners = new Set<() => void>();
let current: EffectsSetting | null = null;

export function getEffectsSetting(): EffectsSetting {
  if (current) return current;
  const stored = localStorage.getItem(EFFECTS_KEY);
  current = stored === 'on' || stored === 'off' ? stored : 'auto';
  return current;
}

export function setEffectsSetting(setting: EffectsSetting): void {
  current = setting;
  if (setting === 'auto') localStorage.removeItem(EFFECTS_KEY);
  else localStorage.setItem(EFFECTS_KEY, setting);
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

let webgl: boolean | null = null;

/** ¿Hay WebGL 2? Three.js ya no admite WebGL 1. Se comprueba una vez y se libera el contexto. */
export function hasWebGl2(): boolean {
  if (webgl !== null) return webgl;
  webgl = false;
  // jsdom y navegadores muy viejos no tienen WebGL 2: ni se intenta crear el contexto.
  if (typeof WebGL2RenderingContext === 'undefined') return webgl;
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    webgl = gl !== null;
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    webgl = false;
  }
  return webgl;
}

/** Solo para tests: olvida la preferencia y la detección de WebGL. */
export function resetEffectsForTests(webglAvailable: boolean | null = null): void {
  current = null;
  webgl = webglAvailable;
}

export interface Effects3d {
  setting: EffectsSetting;
  /** Si se pintan los efectos ahora mismo. */
  active: boolean;
  /** El navegador no tiene WebGL 2: ni «Siempre» puede encenderlos. */
  unsupported: boolean;
}

export function useEffects3d(): Effects3d {
  const setting = useSyncExternalStore(subscribe, getEffectsSetting, getEffectsSetting);
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const unsupported = setting !== 'off' && !hasWebGl2();
  const active =
    setting === 'on' ? !unsupported : setting === 'auto' && !reducedMotion && !unsupported;
  return { setting, active, unsupported };
}
