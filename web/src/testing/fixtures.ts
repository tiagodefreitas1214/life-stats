// What the page's tests share: the default settings, a new fake repository, and the store filled in one call.
// No vitest import here: see repository/contract.test.ts.
import { setConfig, setEntries, setEvents, setRepository, setSkipped, setWeekStart } from '../data';
import { MemoryRepository } from '../repository/memory';
import type { Entry, Repository, Skip, TimelineEvent } from '../repository/types';
import { SETTING_OPTIONS } from '../settings/options';
import type { Config } from '../types';
import { TEST_CONFIG } from './config';

/** The default of every setting. */
export const DEFAULT_SETTINGS: Record<string, string> = Object.fromEntries(
  Object.entries(SETTING_OPTIONS).map(([key, values]) => [key, values[0] ?? '']),
);

/** A new fake repository on `config`, every setting at its default, with `events` already saved. */
export const memoryRepository = (config: Config = TEST_CONFIG, events: TimelineEvent[] = []) =>
  new MemoryRepository({ config, settings: DEFAULT_SETTINGS, settingOptions: SETTING_OPTIONS, events });

/** What seedStore puts in the store. Left out: TEST_CONFIG, nothing logged, and a new fake repository. */
export interface Seed {
  config?: Config;
  entries?: Entry[];
  events?: TimelineEvent[];
  skipped?: Skip[];
  repository?: Repository;
}

/**
 * Put a whole log in the store: the config, the days, the events, the skipped values, the repository, and weeks that
 * start on Monday. Every part is set, so nothing an earlier test left in the store is still there.
 */
export function seedStore({ config = TEST_CONFIG, entries = [], events = [], skipped = [], repository }: Seed = {}) {
  setRepository(repository ?? memoryRepository(config, events));
  setConfig(config);
  setEntries(entries);
  setEvents(events);
  setSkipped(skipped);
  setWeekStart('monday');
}
