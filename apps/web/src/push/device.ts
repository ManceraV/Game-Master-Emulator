/**
 * Este dispositivo y los avisos (D34, docs/12): el service worker, el permiso del navegador y la
 * suscripción. La lista de qué avisos quiere cada persona vive en el servidor; aquí solo lo que
 * depende de este navegador.
 */
import type { PushStatus } from '@gme/contracts';
import { api } from '../lib/api.ts';

/** De quién son los avisos que recibe este navegador (id de la persona). */
const OWNER_KEY = 'gme-push-owner';

/**
 * `ready`: se pueden activar aquí. `install`: un iPhone o iPad en el navegador; allí solo llegan
 * con la app agregada a la pantalla de inicio. `none`: este navegador no puede.
 */
export type PushSupport = 'ready' | 'install' | 'none';

export const isStandalone = (): boolean =>
  (typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches) ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

/** Los iPad dicen ser un Mac, pero un Mac no tiene pantalla táctil. */
export const isIos = (): boolean =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1);

export function pushSupport(): PushSupport {
  if ('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window) {
    return 'ready';
  }
  return isIos() && !isStandalone() ? 'install' : 'none';
}

/**
 * Registra el service worker (public/sw.js). No guarda nada en caché: una versión nueva de la app
 * se ve al recargar, como sin él.
 */
export async function registerWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return null;
  return navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' });
}

async function readyWorker(): Promise<ServiceWorkerRegistration> {
  await registerWorker();
  return navigator.serviceWorker.ready;
}

/** Lo que el navegador sabe de los avisos aquí. */
export interface LocalDevice {
  support: PushSupport;
  permission: NotificationPermission;
  subscribed: boolean;
}

export async function readDevice(): Promise<LocalDevice> {
  const support = pushSupport();
  if (support !== 'ready') return { support, permission: 'default', subscribed: false };
  const registration = await navigator.serviceWorker.getRegistration();
  const subscription = await registration?.pushManager.getSubscription();
  return { support, permission: Notification.permission, subscribed: Boolean(subscription) };
}

const base64url = (buffer: ArrayBuffer): string =>
  btoa(String.fromCharCode(...new Uint8Array(buffer)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

/** La suscripción de este navegador con la clave del servidor (una nueva si la clave cambió). */
async function subscribe(publicKey: string): Promise<PushSubscription> {
  const registration = await readyWorker();
  const current = await registration.pushManager.getSubscription();
  const key = current?.options.applicationServerKey;
  if (current && (!key || base64url(key) === publicKey)) return current;
  await current?.unsubscribe();
  return registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: publicKey,
  });
}

async function send(subscription: PushSubscription, userId: string): Promise<PushStatus> {
  const { endpoint = '', keys = {} } = subscription.toJSON();
  const status = await api('savePushDevice', {
    body: { endpoint, keys: { p256dh: keys['p256dh'] ?? '', auth: keys['auth'] ?? '' } },
  });
  localStorage.setItem(OWNER_KEY, userId);
  return status;
}

/**
 * Activa los avisos aquí. Solo al tocar un botón: el navegador no deja pedir el permiso de otra
 * forma, y pedirlo sin que la persona sepa para qué acaba en un «no» para siempre.
 * Devuelve `null` si la persona no dio permiso.
 */
export async function turnOn(publicKey: string, userId: string): Promise<PushStatus | null> {
  // Lo primero, sin nada que esperar antes: Safari exige que siga al toque.
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return null;
  return send(await subscribe(publicKey), userId);
}

/** Deja de recibirlos aquí: en el navegador y en el servidor. */
export async function turnOff(): Promise<PushStatus> {
  await forgetHere();
  return api('removePushDevice');
}

/** Solo en el navegador: al salir, para que los avisos no lleguen a quien use después este equipo. */
export async function forgetHere(): Promise<void> {
  localStorage.removeItem(OWNER_KEY);
  if (pushSupport() !== 'ready') return;
  const registration = await navigator.serviceWorker.getRegistration();
  const subscription = await registration?.pushManager.getSubscription();
  await subscription?.unsubscribe();
}

/** ¿Alguna vez se activaron aquí? Si no, al abrir la app no hace falta mirar nada. */
export const activatedHere = (): boolean => localStorage.getItem(OWNER_KEY) !== null;

/**
 * Al abrir la app con sesión: que el servidor tenga la suscripción de este navegador. Se pierde al
 * caducar la sesión, si el navegador la renueva sin decirlo o si el servidor cambia de clave, así
 * que se manda cada vez. Si quien entró es otra persona, los avisos de la anterior dejan de llegar
 * aquí.
 */
export async function syncDevice(
  userId: string,
  getStatus: () => Promise<PushStatus>,
): Promise<PushStatus | null> {
  const owner = localStorage.getItem(OWNER_KEY);
  if (owner === null || pushSupport() !== 'ready') return null;
  if (owner !== userId) {
    await forgetHere();
    return null;
  }
  if (Notification.permission !== 'granted') return null;
  const { publicKey } = await getStatus();
  if (!publicKey) return null;
  return send(await subscribe(publicKey), userId);
}
