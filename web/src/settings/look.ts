// The settings on the page: each one's attribute on <html>, where the CSS reads it, plus the language and the week
// start. The database holds the settings and is what counts; a copy of the look is kept in this browser's storage so
// index.html can put it on <html> before the first frame (a page that waited for the database would flash in the
// default look first). The copy is written whenever the settings are applied or saved.
import { setLogList, setWeekStart } from '../data';
import { setLanguage } from '../i18n';
import { ALL_SETTINGS, type Setting } from './options';

/** Where the copy of the look is kept: index.html reads the same key. */
export const LOOK_KEY = 'life-stats.look';

// The mode and palette in use follow from these three; index.html's applyMode works them out.
const RESOLVED = new Set(['mode', 'lightPalette', 'darkPalette']);

/** Put one setting on the page: its attribute, and for a language every word, for a week start every week. */
export function applySetting(item: Setting, value: string) {
  document.documentElement.setAttribute(item.attr, value);
  if (RESOLVED.has(item.key)) window.applyMode?.();
  if (item.key === 'language') setLanguage(value);
  if (item.key === 'weekStart') setWeekStart(value);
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
