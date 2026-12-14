import { useSyncExternalStore } from 'react';

export type Theme = 'dark' | 'light';
export const THEME_KEY = 'gme-theme';

const listeners = new Set<() => void>();

const prefersLight = (): boolean =>
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-color-scheme: light)').matches;

/** Tema guardado o, si no hay, el del sistema (oscuro por defecto). */
export function initialTheme(): Theme {
  const stored = localStorage.getItem(THEME_KEY);
  if (stored === 'dark' || stored === 'light') return stored;
  return prefersLight() ? 'light' : 'dark';
}

let current: Theme | null = null;

export function getTheme(): Theme {
  current ??= initialTheme();
  return current;
}

export function applyTheme(theme: Theme): void {
  document.documentElement.dataset['theme'] = theme;
}

export function setTheme(theme: Theme): void {
  current = theme;
  localStorage.setItem(THEME_KEY, theme);
  applyTheme(theme);
  for (const listener of listeners) listener();
}

export const toggleTheme = (): void => {
  setTheme(getTheme() === 'dark' ? 'light' : 'dark');
};

/** Solo para tests: olvida el tema en memoria. */
export function resetThemeForTests(): void {
  current = null;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, getTheme, getTheme);
}
