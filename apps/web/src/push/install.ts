/**
 * Instalar la app (D34): Chrome, Edge y Samsung Internet ofrecen su propio botón; hay que guardarlo
 * en cuanto lo dan, al cargar la página. Safari no tiene botón: en iPhone se agrega a inicio a mano.
 */
import { useSyncExternalStore } from 'react';
import { isIos, isStandalone } from './device.ts';

interface InstallPrompt extends Event {
  prompt(): Promise<void>;
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/**
 * `installed`: ya se está usando instalada, o se acaba de instalar. `prompt`: el navegador ofrece
 * su botón. `ios`: iPhone o iPad, con los pasos a mano. `menu`: desde el menú del navegador, si lo
 * tiene.
 */
export type InstallState = 'installed' | 'prompt' | 'ios' | 'menu';

let offer: InstallPrompt | null = null;
let justInstalled = false;
const listeners = new Set<() => void>();
const changed = () => {
  for (const listener of listeners) listener();
};

/** Al arrancar la app: el navegador avisa una sola vez y muy pronto. */
export function watchInstall(): void {
  window.addEventListener('beforeinstallprompt', (event) => {
    // Sin la barra que Chrome pone por su cuenta en Android: se instala desde Ajustes.
    event.preventDefault();
    offer = event as InstallPrompt;
    changed();
  });
  window.addEventListener('appinstalled', () => {
    offer = null;
    justInstalled = true;
    changed();
  });
}

function installState(): InstallState {
  if (justInstalled || isStandalone()) return 'installed';
  if (offer) return 'prompt';
  return isIos() ? 'ios' : 'menu';
}

export function useInstall(): InstallState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    installState,
    installState,
  );
}

/** Abre el diálogo del navegador. Cada oferta sirve una vez; si se rechaza, vuelve más tarde. */
export async function install(): Promise<boolean> {
  const current = offer;
  if (!current) return false;
  offer = null;
  changed();
  await current.prompt();
  return (await current.userChoice).outcome === 'accepted';
}

/** Solo para las pruebas. */
export function resetInstallForTests(): void {
  offer = null;
  justInstalled = false;
}
