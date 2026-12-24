// Choosing a setting, wherever it is offered: Settings and the end of the welcome screen. The values live on <html>,
// where the CSS reads them (look.ts), so both places show the same one. A choice shows at once (cross-faded), then is
// saved; if saving fails, the old value comes back.
import { useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import { said, wentThrough, type Outcome } from '../components/StatusLine';
import { repository } from '../data';
import { t } from '../i18n';
import { transition } from '../util';
import { applySetting, rememberLook, subscribeLook } from './look';
import { ALL_SETTINGS, type Setting } from './options';

export type SettingValues = Record<string, string>;

/** A setting's value as <html> has it now, or its default. */
export const valueOf = (item: Setting): string =>
  document.documentElement.getAttribute(item.attr) || item.options[0]?.value || '';

let kept: SettingValues = {};
/** Every setting's value as <html> has it now: the same object while none of them changed. */
function readValues(): SettingValues {
  if (ALL_SETTINGS.some((item) => kept[item.key] !== valueOf(item)))
    kept = Object.fromEntries(ALL_SETTINGS.map((item) => [item.key, valueOf(item)]));
  return kept;
}

export const useSettingValues = (): SettingValues => useSyncExternalStore(subscribeLook, readValues);

/** Put a choice on the page and save it, saying how it goes. */
export async function chooseSetting(item: Setting, value: string, say: (outcome: Outcome) => void): Promise<void> {
  const before = valueOf(item); // <html>, not what a view was drawn with: two quick clicks must not undo each other
  if (value === before) return;
  // flushSync: the page is fully redrawn inside the transition's update, so the cross-fade ends on the new look.
  const show = (v: string) => transition(() => flushSync(() => applySetting(item, v)), ['theme']);
  await show(value);
  say(said(t('common.saving'))); // after the change, so a new language writes it in its own words
  try {
    await repository().saveSettings({ [item.key]: value });
    rememberLook();
    say(wentThrough(t('common.saved')));
  } catch (e) {
    void show(before);
    say(said(t('common.notSaved', { message: e instanceof Error ? e.message : String(e) })));
  }
}
