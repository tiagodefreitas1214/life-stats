// Settings: how the app looks and is laid out.
// Each setting is one entry in SETTINGS. The server checks the same values (SETTINGS in lifestats.py) and puts the
// saved ones on <html> before the page loads, so a new setting needs an entry in both places (and, for a palette or
// an accent, its colours in style.css). tests/test_server.py checks that they agree, by reading the `key: '…'` and
// `value: '…'` lines below: keep them in that form.

export interface SettingOption {
  value: string;
  label: string;
  /** The line under a choice's name; segmented and accent choices have none. */
  note?: string;
}

/** How a setting is shown: what its choices look like. */
export type SettingKind = 'style' | 'segmented' | 'palette' | 'accent' | 'layout';

export interface Setting {
  key: string;
  /** The attribute on <html> that holds the value, where the CSS reads it. */
  attr: string;
  kind: SettingKind;
  /** For a palette: the mode it colours. */
  mode?: 'light' | 'dark';
  label: string;
  help: string;
  /** The default first, as in the server's SETTINGS. */
  options: SettingOption[];
}

export interface SettingGroup {
  group: string;
  items: Setting[];
}

export const SETTINGS: SettingGroup[] = [
  {
    group: 'Appearance',
    items: [
      {
        key: 'style',
        attr: 'data-style',
        kind: 'style',
        label: 'Style',
        help: 'Typefaces, shapes and the texture under the page. Your numbers and charts are the same in each.',
        options: [
          { value: 'fieldnotes', label: 'Field Notes', note: 'Graph paper, serif figures, sharp corners' },
          { value: 'graphite', label: 'Graphite', note: 'Monochrome and precise, on fine hatching' },
          { value: 'daylight', label: 'Daylight', note: 'Bright and rounded, over faint contour lines' },
        ],
      },
      {
        key: 'mode',
        attr: 'data-mode-pref',
        kind: 'segmented',
        label: 'Light or dark',
        help: 'Match system follows the Windows setting, also while the app is open.',
        options: [
          { value: 'system', label: 'Match system' },
          { value: 'light', label: 'Light' },
          { value: 'dark', label: 'Dark' },
        ],
      },
      {
        key: 'lightPalette',
        attr: 'data-light-palette',
        kind: 'palette',
        mode: 'light',
        label: 'Light palette',
        help: 'The page and card colours in light mode, in every style.',
        options: [
          { value: 'default', label: 'Style default', note: "The style's own colours" },
          { value: 'cream', label: 'Cream', note: 'Warm off-white, soft brown ink' },
          { value: 'sand', label: 'Sand', note: 'Beige page, deeper and earthier' },
        ],
      },
      {
        key: 'darkPalette',
        attr: 'data-dark-palette',
        kind: 'palette',
        mode: 'dark',
        label: 'Dark palette',
        help: 'The page and card colours in dark mode, in every style.',
        options: [
          { value: 'default', label: 'Style default', note: "The style's own colours" },
          { value: 'midnight', label: 'Midnight', note: 'Deep navy' },
          { value: 'espresso', label: 'Espresso', note: 'Dark roast brown, warm light text' },
          { value: 'plum', label: 'Plum', note: 'Aubergine, quietly violet' },
        ],
      },
      {
        key: 'accent',
        attr: 'data-accent',
        kind: 'accent',
        label: 'Accent',
        help: 'Buttons, selected tabs, links and the logo. Each accent has a shade for light mode (top left of the dot) and one for dark mode.',
        options: [
          { value: 'classic', label: 'Classic' },
          { value: 'royal', label: 'Royal blue' },
          { value: 'teal', label: 'Teal' },
          { value: 'forest', label: 'Forest' },
          { value: 'amber', label: 'Amber' },
          { value: 'terracotta', label: 'Terracotta' },
          { value: 'rose', label: 'Rose' },
          { value: 'plum', label: 'Plum' },
          { value: 'ink', label: 'Ink' },
        ],
      },
    ],
  },
  {
    group: 'Layout',
    items: [
      {
        key: 'metricView',
        attr: 'data-metric-view',
        kind: 'layout',
        label: 'Metrics',
        help: 'How metrics are laid out on the Log and Stats tabs.',
        options: [
          { value: 'cards', label: 'Metric cards', note: 'A card for each metric' },
          { value: 'rows', label: 'Compact rows', note: 'One line for each metric, denser' },
        ],
      },
    ],
  },
];

/** Every setting, in the order the page shows them. */
export const ALL_SETTINGS: Setting[] = SETTINGS.flatMap((g) => g.items);

/** The values each setting accepts, its default first (the server's SETTINGS): what the tests' MemoryRepository checks. */
export const SETTING_OPTIONS: Record<string, string[]> = Object.fromEntries(
  ALL_SETTINGS.map((item) => [item.key, item.options.map((o) => o.value)]),
);
