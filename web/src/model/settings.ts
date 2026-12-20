// Where each setting lives (ADR 0013): 'user' settings follow the user to every device (user_settings, synced);
// 'device' settings stay on the device they were chosen on (device_settings, never synced). Every setting the page has
// today (settings/options.ts) and every field of today's config that isn't a table of its own is listed here;
// settings.test.ts checks that none is missing.
import type { RowMaker } from './rows';

export type SettingScope = 'user' | 'device';

export const SETTING_SCOPES: Record<string, SettingScope> = {
  // What the data means, or how the user reads it anywhere: the same on every device.
  language: 'user',
  weekStart: 'user',
  dayStartsAtHour: 'user',
  startDate: 'user',
  requiredFrom: 'user',
  eventMarkersOn: 'user',
  // How this screen shows it: a phone and a desktop may differ.
  textSize: 'device',
  metricView: 'device',
  mode: 'device',
  // The theme: device-wide in version 1 (a dark desktop and a light phone, say). Moving it to 'user' later only
  // changes this list, not the schema.
  style: 'device',
  lightPalette: 'device',
  darkPalette: 'device',
  accent: 'device',
  font: 'device',
};

/** A setting as the row of the table its scope says. An unknown key is refused, so none lands in the wrong place. */
export function settingRow(rows: RowMaker, key: string, value: unknown) {
  const scope = SETTING_SCOPES[key];
  if (scope === 'user') return { table: 'user_settings' as const, row: rows.userSetting(key, value) };
  if (scope === 'device') return { table: 'device_settings' as const, row: rows.deviceSetting(key, value) };
  throw new Error(`"${key}" is not a setting this app knows.`);
}

/** Fields of today's config that became tables instead of settings. */
export const CONFIG_TABLES: Record<string, string> = {
  metrics: 'metrics, metric_versions, metric_levels, metric_goals',
  categories: 'categories',
  eventTags: 'tags',
};
