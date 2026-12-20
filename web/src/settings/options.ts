// Settings: how the app looks, is laid out and reads, and which language it speaks.
// Each setting is one entry in SETTINGS: the repository accepts these values (repository/rules.ts) and look.ts puts the
// saved ones on <html>; a palette or an accent also needs its colours in style.css, and every setting its scope in
// model/settings.ts. Until step 4.4c, lifestats.py's SETTINGS must agree: tests/test_server.py reads the `key: '…'`
// and `value: '…'` lines below, so keep them in that form. The words are in the locales: `settings.<key>.label` and `.help`,
// each choice's name `settings.<key>.<value>`, and for choices with a line under the name `settings.<key>.<value>Note`.
import { t } from '../i18n';

export interface SettingOption {
  value: string;
}

/** How a setting is shown: what its choices look like. A font's choices are segmented, each in its own font. */
type SettingKind = 'style' | 'segmented' | 'font' | 'palette' | 'accent' | 'layout';

export interface Setting {
  key: string;
  /** The attribute on <html> that holds the value, where the CSS reads it. */
  attr: string;
  kind: SettingKind;
  /** For a palette: the mode it colours. */
  mode?: 'light' | 'dark';
  /** The default first, as in the server's SETTINGS. */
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
        key: 'style',
        attr: 'data-style',
        kind: 'style',
        options: [{ value: 'fieldnotes' }, { value: 'graphite' }, { value: 'daylight' }],
      },
      {
        key: 'mode',
        attr: 'data-mode-pref',
        kind: 'segmented',
        options: [{ value: 'system' }, { value: 'light' }, { value: 'dark' }],
      },
      {
        key: 'lightPalette',
        attr: 'data-light-palette',
        kind: 'palette',
        mode: 'light',
        options: [{ value: 'default' }, { value: 'cream' }, { value: 'sand' }],
      },
      {
        key: 'darkPalette',
        attr: 'data-dark-palette',
        kind: 'palette',
        mode: 'dark',
        options: [{ value: 'default' }, { value: 'midnight' }, { value: 'espresso' }, { value: 'plum' }],
      },
      {
        key: 'accent',
        attr: 'data-accent',
        kind: 'accent',
        options: [
          { value: 'classic' },
          { value: 'royal' },
          { value: 'teal' },
          { value: 'forest' },
          { value: 'amber' },
          { value: 'terracotta' },
          { value: 'rose' },
          { value: 'plum' },
          { value: 'ink' },
        ],
      },
    ],
  },
  {
    group: 'layout',
    items: [
      {
        key: 'metricView',
        attr: 'data-metric-view',
        kind: 'layout',
        options: [{ value: 'cards' }, { value: 'rows' }],
      },
    ],
  },
  {
    group: 'reading',
    items: [
      {
        key: 'weekStart',
        attr: 'data-week-start',
        kind: 'segmented',
        options: [{ value: 'monday' }, { value: 'sunday' }],
      },
      {
        key: 'font',
        attr: 'data-font',
        kind: 'font',
        options: [
          { value: 'default' },
          { value: 'geist' },
          { value: 'ibm-plex' },
          { value: 'inter' },
          { value: 'newsreader' },
          { value: 'plus-jakarta-sans' },
        ],
      },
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
/** A choice's name, and the line under it (segmented, font and accent choices have none). */
export const optionLabel = (item: Setting, o: SettingOption): string => t('settings.' + item.key + '.' + o.value);
export const optionNote = (item: Setting, o: SettingOption): string | undefined =>
  item.kind === 'segmented' || item.kind === 'font' || item.kind === 'accent'
    ? undefined
    : t('settings.' + item.key + '.' + o.value + 'Note');

/** A setting's choices in the order they are shown. */
export const shownOptions = (item: Setting): SettingOption[] =>
  item.shown ? item.shown.map((v) => ({ value: v })) : item.options;

/** Every setting, in the order the page shows them. */
export const ALL_SETTINGS: Setting[] = SETTINGS.flatMap((g) => g.items);

/** The values each setting accepts, its default first (the server's SETTINGS): what the tests' MemoryRepository checks. */
export const SETTING_OPTIONS: Record<string, string[]> = Object.fromEntries(
  ALL_SETTINGS.map((item) => [item.key, item.options.map((o) => o.value)]),
);
