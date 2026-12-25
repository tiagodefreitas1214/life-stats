// The settings on the page: each one's attribute on <html>, where the CSS reads it, plus the language. The database holds the settings and is what counts; a copy of the look is kept in this browser's storage so
// index.html can put it on <html> before the first frame (a page that waited for the database would flash in the
// default look first). The copy is written whenever the settings are applied or saved.
import { setLogList } from '../data';
import { setLanguage } from '../i18n';
import type { Settings } from '../repository/types';
import { ALL_SETTINGS, SETTING_OPTIONS, type Setting } from './options';

/** Where the copy of the look is kept: index.html reads the same key. */
export const LOOK_KEY = 'life-stats.look';

const listeners = new Set<() => void>();
/** Hear about every setting put on the page. */
export function subscribeLook(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** Put one setting on the page: its attribute, for the mode the one in use (index.html), for a language every word. */
export function applySetting(item: Setting, value: string) {
  document.documentElement.setAttribute(item.attr, value);
  if (item.key === 'mode') window.applyMode?.();
  if (item.key === 'language') setLanguage(value);
  for (const listener of listeners) listener();
}

/** Put every saved setting on the page, and keep the copy for the next start; the Log's list too (no attribute). */
export function applySettings(settings: Record<string, string>) {
  for (const item of ALL_SETTINGS) {
    const value = settings[item.key];
    if (value !== undefined) applySetting(item, value);
  }
  setLogList(settings.logList);
  rememberLook();
}

/** The settings as <html> has them now, for a page whose own database can't be read: each only if it is one there is. */
export function lookNow(): Settings {
  return Object.fromEntries(
    ALL_SETTINGS.flatMap(({ key, attr }) => {
      const value = document.documentElement.getAttribute(attr);
      return value !== null && SETTING_OPTIONS[key]?.includes(value) ? [[key, value]] : [];
    }),
  );
}

/** Keep the look as <html> has it now, for index.html to put back before the next first frame. */
export function rememberLook() {
  const look = Object.fromEntries(
    ALL_SETTINGS.map((item) => [item.attr, document.documentElement.getAttribute(item.attr) ?? '']),
  );
  try {
    localStorage.setItem(LOOK_KEY, JSON.stringify(look));
  } catch {
    // Storage turned off: the page still works, and starts in the default look until the database is read.
  }
}
