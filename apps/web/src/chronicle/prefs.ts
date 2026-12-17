/** Qué se ve en el libro además del texto. Se recuerda en este navegador. */
import { useState } from 'react';

export const BOOK_PREFS_KEY = 'gme-chronicle';

export interface BookPrefs {
  dice: boolean;
  notes: boolean;
}

function stored(): BookPrefs {
  try {
    const value = JSON.parse(localStorage.getItem(BOOK_PREFS_KEY) ?? '{}') as Partial<BookPrefs>;
    return { dice: value.dice !== false, notes: value.notes !== false };
  } catch {
    return { dice: true, notes: true };
  }
}

export function useBookPrefs(): [BookPrefs, (change: Partial<BookPrefs>) => void] {
  const [prefs, setPrefs] = useState(stored);
  return [
    prefs,
    (change) => {
      const next = { ...prefs, ...change };
      localStorage.setItem(BOOK_PREFS_KEY, JSON.stringify(next));
      setPrefs(next);
    },
  ];
}
