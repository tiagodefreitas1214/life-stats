// The page's words in English and Spanish (i18next and react-i18next, ADR 0010). Every text the page shows comes from
// locales/en.json or locales/es.json through t(); counted words use i18next plurals (`key_one`, `key_other`, with a
// `count`). Names the person wrote (metrics, categories, tags, events) are never translated.
//
// The language setting is "system", "en" or "es"; "system" is the first of English and Spanish in the browser's
// languages, English otherwise. Until main.tsx sets it the page speaks English, which is what the unit tests read.
import i18next from 'i18next';
import { initReactI18next, useTranslation } from 'react-i18next';
import en from './locales/en.json';
import es from './locales/es.json';

const LANGUAGES = ['en', 'es'] as const;
export type Language = (typeof LANGUAGES)[number];

/** The Intl locale each language formats dates and numbers in. */
const LOCALE: Record<Language, string> = { en: 'en-GB', es: 'es-ES' };

const isLanguage = (s: string): s is Language => (LANGUAGES as readonly string[]).includes(s);

// i18next starts on first use, not on import: no module does anything when it is imported (imports.test.ts).
let started = false;
function start() {
  if (started) return;
  started = true;
  void i18next.use(initReactI18next).init({
    lng: 'en',
    fallbackLng: 'en',
    resources: { en: { translation: en }, es: { translation: es } },
    interpolation: { escapeValue: false }, // React escapes what it draws
    initAsync: false, // the words are bundled, so it is ready at once
  });
}

/** A text in the current language. `options` fills its {{placeholders}}; `count` picks the plural. */
export function t(key: string, options?: Record<string, unknown>): string {
  start();
  return i18next.t(key, options as never) as unknown as string;
}

/** A text in a given language, whatever the page speaks (the page's own when `lng` is left out). */
export function tIn(lng: Language | undefined, key: string, options?: Record<string, unknown>): string {
  if (!lng) return t(key, options);
  start();
  return i18next.t(key, { ...options, lng } as never) as unknown as string;
}

/** The language the page speaks now. */
export function language(): Language {
  start();
  const lng = i18next.language;
  return isLanguage(lng) ? lng : 'en';
}

/** The Intl locale for dates and numbers: en-GB or es-ES. */
export const locale = (): string => LOCALE[language()];

/** "system", "en" or "es" as a language: "system" is the first of en and es in `browser`, otherwise English. */
export function resolveLanguage(setting: string, browser: readonly string[]): Language {
  if (isLanguage(setting)) return setting;
  for (const tag of browser) {
    const base = tag.toLowerCase().split('-')[0] ?? '';
    if (isLanguage(base)) return base;
  }
  return 'en';
}

/** Switch the page to a language setting, with no reload: <html lang> and the title follow, every view draws again. */
export function setLanguage(setting: string): void {
  start();
  const lng = resolveLanguage(setting, typeof navigator === 'undefined' ? [] : navigator.languages);
  void i18next.changeLanguage(lng);
  if (typeof document !== 'undefined') {
    document.documentElement.lang = lng;
    document.title = t('app.title');
  }
}

/** Be told after the page's language changes (the store shows a template's words in it). Returns how to stop. */
export function onLanguageChanged(listener: () => void): () => void {
  start();
  i18next.on('languageChanged', listener);
  return () => i18next.off('languageChanged', listener);
}

/** Draw this component again when the language changes. Returns the language. */
export function useLanguage(): Language {
  start();
  useTranslation();
  return language();
}
