import { useSyncExternalStore } from 'react';

/** `matchMedia` como hook; en entornos sin él (tests) devuelve `false`. */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      if (typeof window.matchMedia !== 'function') return () => undefined;
      const list = window.matchMedia(query);
      list.addEventListener('change', onChange);
      return () => {
        list.removeEventListener('change', onChange);
      };
    },
    () => typeof window.matchMedia === 'function' && window.matchMedia(query).matches,
    () => false,
  );
}

export const useIsDesktop = (): boolean => useMediaQuery('(min-width: 1024px)');
/** Pantalla de ordenador con sitio de sobra a lo alto (lo contrario de `short:` en styles.css). */
export const useIsRoomy = (): boolean =>
  useMediaQuery('(min-width: 1024px) and (min-height: 821px)');
