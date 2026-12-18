// Three weeks of made-up days for the correlation tests: happiness follows sleep exactly, energy goes against it,
// the gym every other day, coffee never changes and screen time is never logged. No vitest import here.
import type { Entry } from '../repository/types';
import type { Seed } from '../testing/fixtures';
import { listDays } from '../util';

export const FROM = '2026-11-02';
export const TO = '2026-11-22';

function corrEntries(): Entry[] {
  return listDays(FROM, TO).map((day, i) => {
    const sleep = 6 + (i % 3);
    return {
      day,
      values: { sleep, gym: i % 2 === 0, coffee: 2, happy: sleep, energy: 10 - sleep, anger: null, read: null },
    };
  });
}

/** The log for seedStore: these days, nothing else. */
export const corrLog = (): Seed => ({ entries: corrEntries() });
