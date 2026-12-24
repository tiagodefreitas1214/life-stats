// Settings: how the app looks and reads, and which language it speaks.
// Each setting is one entry in SETTINGS: the repository accepts these values (repository/rules.ts) and look.ts puts the
// saved ones on <html>; a palette also needs its colours in style.css, and every setting its scope in model/settings.ts
// (style.test.ts and the settings tests check both). The words are in the locales: `settings.<key>.label` and `.help`,
// each choice's name `settings.<key>.<value>`, and for a palette the line under it `settings.<key>.<value>Note`.
import { t } from '../i18n';

export interface SettingOption {
  value: string;
}

/** How a setting is shown: words in a row, or a preview of each palette. */
type SettingKind = 'segmented' | 'palette';

export interface Setting {
  key: string;
  /** The attribute on <html> that holds the value, where the CSS reads it. */
  attr: string;
  kind: SettingKind;
  /** The default first. */
  options: SettingOption[];
  /** The values in the order they are shown, when that isn't the order above (small, normal, large). */
  shown?: string[];
}

export interface SettingGroup {
  /** Its heading is `settings.group.<group>`. */
  group: string;
  items: Setting[];
}

export const SETTINGS: SettingGroup[] = [
  {
    group: 'appearance',
    items: [
      {
        key: 'palette',
        attr: 'data-palette',
        kind: 'palette',
        options: [{ value: 'blue-violet' }, { value: 'coral-indigo' }, { value: 'green-amber' }, { value: 'ink-mint' }],
      },
      {
        key: 'mode',
        attr: 'data-mode-pref',
        kind: 'segmented',
        options: [{ value: 'system' }, { value: 'light' }, { value: 'dark' }],
      },
    ],
  },
  {
    group: 'reading',
    items: [
      {
        key: 'textSize',
        attr: 'data-text-size',
        kind: 'segmented',
        options: [{ value: 'normal' }, { value: 'small' }, { value: 'large' }],
        shown: ['small', 'normal', 'large'],
      },
    ],
  },
  {
    group: 'language',
    items: [
      {
        key: 'language',
        attr: 'data-language',
        kind: 'segmented',
        options: [{ value: 'system' }, { value: 'en' }, { value: 'es' }],
      },
    ],
  },
];

/** A setting's name and the line under it. */
export const settingLabel = (item: Setting): string => t('settings.' + item.key + '.label');
export const settingHelp = (item: Setting): string => t('settings.' + item.key + '.help');
/** A choice's name, and the line under it (a word in a row has none). */
export const optionLabel = (item: Setting, o: SettingOption): string => t('settings.' + item.key + '.' + o.value);
export const optionNote = (item: Setting, o: SettingOption): string | undefined =>
  item.kind === 'segmented' ? undefined : t('settings.' + item.key + '.' + o.value + 'Note');

/** A setting's choices in the order they are shown. */
export const shownOptions = (item: Setting): SettingOption[] =>
  item.shown ? item.shown.map((v) => ({ value: v })) : item.options;

/** Every setting, in the order the page shows them. */
export const ALL_SETTINGS: Setting[] = SETTINGS.flatMap((g) => g.items);

/** The values each setting accepts, its default first: what both repositories accept (repository/rules.ts). */
export const SETTING_OPTIONS: Record<string, string[]> = Object.fromEntries(
  ALL_SETTINGS.map((item) => [item.key, item.options.map((o) => o.value)]),
);
