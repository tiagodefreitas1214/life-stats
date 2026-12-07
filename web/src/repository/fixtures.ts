// What the repository tests share: the config both repositories run on, the default settings, and a fresh fake.
// The HTTP repository's server gets TEST_CONFIG as config.json in its temporary data folder (test/api-server.mjs).
// No vitest import here: see contract.test.ts.
import { SETTING_OPTIONS } from '../settings.js';
import type { Config } from '../types';
import { MemoryRepository } from './memory';

/** One metric of each kind, so each validation rule has something to check. */
export const TEST_CONFIG: Config = {
  startDate: '2026-01-01',
  categories: [{ key: 'body', label: 'Body' }],
  metrics: [
    {
      key: 'sleep',
      label: 'Sleep',
      type: 'number',
      unit: 'h',
      min: 0,
      max: 24,
      stat: 'avg',
      required: true,
      category: 'body',
    },
    { key: 'gym', label: 'Gym', type: 'bool', stat: 'count', required: true, category: 'body' },
    { key: 'mood', label: 'Mood', type: 'scale', min: 1, max: 10, step: 0.5, stat: 'avg' },
    { key: 'alcohol', label: 'Alcohol', type: 'level', levels: ['None', 'Low', 'High'], stat: 'count' },
    { key: 'coffee', label: 'Coffee', type: 'number', integer: true, min: 0, max: 20, stat: 'sum', emptyValue: 0 },
  ],
};

/** The values each setting accepts, its default first: the page's list, which tests/test_server.py ties to the server's. */
export const SETTING_VALUES = SETTING_OPTIONS as Record<string, string[]>;

/** The default of every setting. */
export const DEFAULT_SETTINGS: Record<string, string> = Object.fromEntries(
  Object.entries(SETTING_VALUES).map(([key, values]) => [key, values[0] ?? '']),
);

export const memoryRepository = () =>
  new MemoryRepository({ config: TEST_CONFIG, settings: DEFAULT_SETTINGS, settingOptions: SETTING_VALUES });
