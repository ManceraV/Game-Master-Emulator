import type { Locale } from '@gme/content';
import i18next from 'i18next';
import { initReactI18next, useTranslation } from 'react-i18next';
import { en } from './en.ts';
import { es } from './es.ts';

export const DEFAULT_LOCALE: Locale = 'es';

export const isLocale = (value: unknown): value is Locale => value === 'es' || value === 'en';

/** Idioma inicial: el guardado, el del navegador o el español. */
export function detectLocale(): Locale {
  const stored = localStorage.getItem('gme-locale');
  if (isLocale(stored)) return stored;
  const browser = navigator.language.slice(0, 2);
  return isLocale(browser) ? browser : DEFAULT_LOCALE;
}

export function initI18n(locale: Locale = DEFAULT_LOCALE): typeof i18next {
  if (!i18next.isInitialized) {
    void i18next.use(initReactI18next).init({
      resources: { es: { translation: es }, en: { translation: en } },
      lng: locale,
      fallbackLng: DEFAULT_LOCALE,
      interpolation: { escapeValue: false },
      returnNull: false,
      initAsync: false,
    });
  } else if (i18next.language !== locale) {
    void i18next.changeLanguage(locale);
  }
  document.documentElement.lang = locale;
  return i18next;
}

export function setLocale(locale: Locale): void {
  localStorage.setItem('gme-locale', locale);
  document.documentElement.lang = locale;
  void i18next.changeLanguage(locale);
}

/** Idioma actual para los textos de @gme/content. */
export function useLocale(): Locale {
  const { i18n } = useTranslation();
  return isLocale(i18n.language) ? i18n.language : DEFAULT_LOCALE;
}
