// Settings split by scope (ADR 0013): every setting the page has, and every field of today's config, has a place;
// 'user' ones go to user_settings (synced), 'device' ones to device_settings (local), and an unknown key nowhere.
// The start date and "required from" are no longer settings (ADR 0015): the first day is each metric's own.
import { expect, test } from 'vitest';
import { SETTINGS } from '../settings/options';
import type { Config } from '../types';
import { testModel } from '../testing/model';
import { insert } from './schema';
import { CONFIG_TABLES, SETTING_SCOPES, settingRow } from './settings';

test('every setting the page has today has a scope, and the list names nothing else', () => {
  const page = SETTINGS.flatMap((g) => g.items.map((s) => s.key));
  for (const key of page) expect(SETTING_SCOPES[key], key).toBeDefined();
  const configFields = ['dayStartsAtHour', 'eventMarkersOn'];
  expect(Object.keys(SETTING_SCOPES).sort()).toEqual([...page, ...configFields].sort());
});

test("every field of today's config is a setting or a table", () => {
  // Record<keyof Config, …>: a new config field fails to compile here until it is placed.
  const fields: Record<keyof Config, true> = {
    metrics: true,
    categories: true,
    eventTags: true,
    eventMarkersOn: true,
    startDate: true,
    requiredFrom: true,
    dayStartsAtHour: true,
  };
  // TEMPORARY (5.2c → 5.2d): the old views still read these two, worked out from the data (bridge.ts); 5.2d removes
  // them from the config.
  const derived = new Set(['startDate', 'requiredFrom']);
  for (const field of Object.keys(fields).filter((f) => !derived.has(f))) {
    expect(SETTING_SCOPES[field] ?? CONFIG_TABLES[field], field).toBeDefined();
  }
});

test('each setting sits in the table of its scope', async () => {
  const m = await testModel();
  for (const [key, scope] of Object.entries(SETTING_SCOPES)) {
    const { table, row } = settingRow(m.rows, key, 'x');
    expect(table, key).toBe(scope === 'user' ? 'user_settings' : 'device_settings');
    await m.run(insert(table, row as never));
  }
  const user = await m.db.query<{ key: string }>('SELECT key FROM user_settings ORDER BY key');
  const device = await m.db.query<{ key: string }>('SELECT key FROM device_settings ORDER BY key');
  expect(user.map((r) => r.key)).toEqual(['dayStartsAtHour', 'eventMarkersOn', 'language', 'weekStart']);
  expect(device.map((r) => r.key)).toEqual([
    'accent',
    'darkPalette',
    'font',
    'lightPalette',
    'metricView',
    'mode',
    'style',
    'textSize',
  ]);
  expect(() => settingRow(m.rows, 'colour', 'red')).toThrow(/not a setting/);
});
