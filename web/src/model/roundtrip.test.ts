// The demo's whole log, read from a real demo server (test/demo-export.mjs), into the new data model and back:
// every day, value, event and setting comes back exactly as it was.
import { expect, inject, test } from 'vitest';
import { fromLegacy, toLegacy } from './convert';
import type { Legacy } from './types';

declare module 'vitest' {
  export interface ProvidedContext {
    demoLegacy: Legacy;
  }
}

test('the demo log goes into the new model and back with nothing lost', () => {
  const legacy = inject('demoLegacy');
  expect(legacy.export.entries.length).toBeGreaterThan(100);
  expect(legacy.export.events.length).toBeGreaterThan(3);

  const model = fromLegacy(legacy.export, legacy.config, legacy.settings, 'Europe/Madrid');
  expect(model.notes).toEqual([]);
  const values = legacy.export.entries.reduce((n, e) => n + Object.keys(e.values).length, 0);
  expect(model.tables.metric_values).toHaveLength(values);
  expect(model.tables.metrics.filter((m) => m.deleted_at === null)).toHaveLength(legacy.config.metrics.length);
  expect(model.tables.events).toHaveLength(legacy.export.events.length);

  const back = toLegacy(model);
  // One by one first, so a difference names the day or the event.
  legacy.export.entries.forEach((e, i) => expect(back.export.entries[i], e.day).toEqual(e));
  legacy.export.events.forEach((e, i) => expect(back.export.events[i], 'event ' + e.id).toEqual(e));
  expect(back.export.skippedMissingData).toEqual(legacy.export.skippedMissingData);
  expect(back.config).toEqual(legacy.config);
  expect(back.settings).toEqual(legacy.settings);
  expect(back).toEqual(legacy);
});
