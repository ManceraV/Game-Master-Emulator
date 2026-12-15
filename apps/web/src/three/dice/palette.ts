/**
 * Colores de las resinas de los dados. Sin Three.js: también los usa el pie de la tirada.
 */
import type { DicePlan } from './plan.ts';

export interface Resin {
  body: string;
  ink: string;
  /** Color del Ojo en el dado de Proeza. */
  accent?: string;
  /** Hueso: acabado satinado; el resto, resina brillante. */
  finish?: 'gloss' | 'satin';
}

/** Resinas por grupo de tirada, en orden. */
export const RESINS: readonly Resin[] = [
  { body: '#7a1c1f', ink: '#e8c66f' }, // granate
  { body: '#1d2c57', ink: '#efe6d0' }, // azul noche
  { body: '#1e4a36', ink: '#e8c66f' }, // verde bosque
  { body: '#a65d1c', ink: '#1d140c' }, // ámbar
  { body: '#4a2a5f', ink: '#e8c66f' }, // amatista
  { body: '#e6dcc3', ink: '#2a2118', finish: 'satin' }, // hueso
];
/** The One Ring: Proeza en obsidiana con oro; Éxito en hueso. */
export const FEAT_RESIN: Resin = { body: '#16141a', ink: '#d8b45a', accent: '#d2462b' };
export const SUCCESS_RESIN: Resin = { body: '#e6dcc3', ink: '#2a2118', finish: 'satin' };

export function resinFor(plan: DicePlan, group: number): Resin {
  const g = plan.groups[group];
  if (g?.tor === 'feat') return FEAT_RESIN;
  if (g?.tor === 'success') return SUCCESS_RESIN;
  // Los grupos que no son de The One Ring toman las resinas en orden.
  const plain = plan.groups.slice(0, group + 1).filter((x) => x.tor === null).length - 1;
  return RESINS[plain % RESINS.length] ?? SUCCESS_RESIN;
}
