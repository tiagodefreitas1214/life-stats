// Settings split by scope (ADR 0013): every setting the page has, and the two that describe the data (the hour a day
// starts, the categories whose charts mark events), has a place; 'user' ones go to user_settings (synced), 'device'
// ones to device_settings (local), and an unknown key nowhere. The start date and "required from" are no longer
// settings (ADR 0015): where the data starts is derived.
import { expect, test } from 'vitest';
import { SETTINGS } from '../settings/options';
import { testModel } from '../testing/model';
import { insert } from './schema';
import { SETTING_SCOPES, settingRow } from './settings';

test('every setting the page has today has a scope, and the list names nothing else', () => {
  const page = SETTINGS.flatMap((g) => g.items.map((s) => s.key));
  for (const key of page) expect(SETTING_SCOPES[key], key).toBeDefined();
  const configFields = ['dayStartsAtHour', 'eventMarkersOn'];
  const elsewhere = ['logList']; // the Log's chips, not Settings
  expect(Object.keys(SETTING_SCOPES).sort()).toEqual([...page, ...configFields, ...elsewhere].sort());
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
    'logList',
    'metricView',
    'mode',
    'style',
    'textSize',
  ]);
  expect(() => settingRow(m.rows, 'colour', 'red')).toThrow(/not a setting/);
});
