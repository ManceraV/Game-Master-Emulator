/**
 * Preferencias de los efectos (docs/09): una para los dados y el combate en 3D, otra para el
 * ambiente de mesa y otra para los efectos especiales, que no necesitan 3D. «auto» los enciende si el navegador tiene WebGL 2 y el sistema no pide menos movimiento
 * (el ambiente, además, solo con tarjeta gráfica); «on» los fuerza (si hay WebGL); «off» los apaga.
 * Este módulo no importa Three.js: va en el paquete principal.
 */
import { useSyncExternalStore } from 'react';
import { useMediaQuery } from '../lib/media.ts';

export type EffectsSetting = 'auto' | 'on' | 'off';
export const EFFECTS_KEY = 'gme-effects-3d';
export const AMBIENCE_KEY = 'gme-ambience-3d';
export const FX_KEY = 'gme-fx';
export const EFFECTS_SETTINGS: readonly EffectsSetting[] = ['auto', 'on', 'off'];

/** Una preferencia guardada en localStorage, con su propia lista de suscriptores. */
function settingStore(key: string) {
  const listeners = new Set<() => void>();
  let current: EffectsSetting | null = null;
  return {
    get: (): EffectsSetting => {
      if (current) return current;
      const stored = localStorage.getItem(key);
      current = stored === 'on' || stored === 'off' ? stored : 'auto';
      return current;
    },
    set: (setting: EffectsSetting): void => {
      current = setting;
      if (setting === 'auto') localStorage.removeItem(key);
      else localStorage.setItem(key, setting);
      for (const listener of listeners) listener();
    },
    subscribe: (listener: () => void): (() => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    reset: (): void => {
      current = null;
    },
  };
}

const dice = settingStore(EFFECTS_KEY);
const ambience = settingStore(AMBIENCE_KEY);
const fx = settingStore(FX_KEY);

export const getEffectsSetting = dice.get;
export const setEffectsSetting = dice.set;
export const getAmbienceSetting = ambience.get;
export const setAmbienceSetting = ambience.set;
export const setFxSetting = fx.set;

let webgl: boolean | null = null;
let software = false;

/** ¿Hay WebGL 2? Three.js ya no admite WebGL 1. Se comprueba una vez y se libera el contexto. */
export function hasWebGl2(): boolean {
  if (webgl !== null) return webgl;
  webgl = false;
  // jsdom y navegadores muy viejos no tienen WebGL 2: ni se intenta crear el contexto.
  if (typeof WebGL2RenderingContext === 'undefined') return webgl;
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    webgl = gl !== null;
    if (gl) software = isSoftware(gl);
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    webgl = false;
  }
  return webgl;
}

/** Nombre del que pinta: Chrome lo esconde tras una extensión; Firefox ya lo da en RENDERER. */
function isSoftware(gl: WebGL2RenderingContext): boolean {
  let renderer = String(gl.getParameter(gl.RENDERER));
  if (renderer === 'WebKit WebGL') {
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    if (info) renderer = String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL));
  }
  return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(renderer);
}

/**
 * WebGL sin tarjeta gráfica (SwiftShader, llvmpipe…): funciona, pero cada píxel cuesta. La escena
 * baja entonces la resolución y quita las sombras.
 */
export function softwareWebGl(): boolean {
  return hasWebGl2() && software;
}

/** Solo para tests: olvida la preferencia y la detección de WebGL. */
export function resetEffectsForTests(
  webglAvailable: boolean | null = null,
  softwareRenderer = false,
): void {
  dice.reset();
  ambience.reset();
  fx.reset();
  webgl = webglAvailable;
  software = softwareRenderer;
}

export interface Effects3d {
  setting: EffectsSetting;
  /** Si se pintan los efectos ahora mismo. */
  active: boolean;
  /** El navegador no tiene WebGL 2: ni «Siempre» puede encenderlos. */
  unsupported: boolean;
}

/**
 * Dados, combate y viajes en 3D: cada tirada nueva rueda en una bandeja;
 * en TOR, luchan miniaturas y la Compañía recorre una maqueta.
 */
export function useEffects3d(): Effects3d {
  const setting = useSyncExternalStore(dice.subscribe, dice.get, dice.get);
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const unsupported = setting !== 'off' && !hasWebGl2();
  const active =
    setting === 'on' ? !unsupported : setting === 'auto' && !reducedMotion && !unsupported;
  return { setting, active, unsupported };
}

export interface Ambience3d extends Effects3d {
  /** Sin tarjeta gráfica: en Automático se queda apagado para no gastar. */
  software: boolean;
  /** Encendido con «Siempre» y menos movimiento: se pinta quieto, sin llama ni niebla que se muevan. */
  still: boolean;
}

/**
 * Ambiente de mesa: fondo que se pinta sin parar mientras la Mesa está abierta. Por eso, en
 * Automático, tampoco se enciende con WebGL por software.
 */
export function useAmbience3d(): Ambience3d {
  const setting = useSyncExternalStore(ambience.subscribe, ambience.get, ambience.get);
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const unsupported = setting !== 'off' && !hasWebGl2();
  const slow = !unsupported && softwareWebGl();
  const active =
    setting === 'on' ? !unsupported : setting === 'auto' && !reducedMotion && !unsupported && !slow;
  return { setting, active, unsupported, software: slow, still: active && reducedMotion };
}

export interface SpecialFx {
  setting: EffectsSetting;
  active: boolean;
  /** Encendidos con «Siempre» y menos movimiento: una imagen quieta en vez de la animación. */
  still: boolean;
}

/** Efectos especiales: canvas 2D, así que valen en cualquier navegador. */
export function useSpecialFx(): SpecialFx {
  const setting = useSyncExternalStore(fx.subscribe, fx.get, fx.get);
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const active = setting === 'on' || (setting === 'auto' && !reducedMotion);
  return { setting, active, still: active && reducedMotion };
}
