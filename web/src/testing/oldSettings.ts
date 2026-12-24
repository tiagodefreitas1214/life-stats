// The settings the page had until 24 December 2026 (ADR 0020): a database or an export from before may hold them all.
// They open as usual, and nothing reads them.
import type { RowMaker } from '../model/rows';

/** Each old key with a value that wasn't its default. */
export const OLD_SETTINGS = {
  user: { weekStart: 'sunday' },
  device: {
    style: 'graphite',
    lightPalette: 'cream',
    darkPalette: 'plum',
    accent: 'teal',
    metricView: 'rows',
    font: 'newsreader',
  },
} as const;

export const OLD_KEYS: string[] = [...Object.keys(OLD_SETTINGS.user), ...Object.keys(OLD_SETTINGS.device)];

/** The old settings as rows, each in the table it was kept in. */
export const oldSettingRows = (rows: RowMaker) => [
  ...Object.entries(OLD_SETTINGS.user).map(([k, v]) => ['user_settings', rows.userSetting(k, v)] as const),
  ...Object.entries(OLD_SETTINGS.device).map(([k, v]) => ['device_settings', rows.deviceSetting(k, v)] as const),
];
