// What a link could mean: possible readings, never facts.
import { expect, test } from 'vitest';
import { TEST_CONFIG } from '../testing/config';
import { seedStore } from '../testing/fixtures';
import { listDays } from '../util';
import { FROM, TO, corrLog } from './fixtures';
import { meaningsOf } from './meanings';
import { pairFacts } from './pairs';

const metric = (key: string) => TEST_CONFIG.metrics.find((m) => m.key === key)!;
const days = listDays(FROM, TO);

test('what a link could mean: possible readings, never facts, and the weekend check', () => {
  seedStore(corrLog());
  const f = pairFacts(metric('sleep'), metric('happy'), days, 0);
  const meanings = meaningsOf(f, 'solid');
  expect(meanings.slice(0, 4).map((m) => m.text)).toEqual([
    'Sleep may affect Happiness.',
    'Happiness may affect Sleep.',
    'Something else may drive both: a busy or stressful week, weekends, being ill, travel, the weather.',
    'It may be coincidence. 21 days is a small sample.',
  ]);
  expect(meanings.slice(4).every((m) => m.check)).toBe(true);
  const next = meaningsOf(pairFacts(metric('sleep'), metric('happy'), days, 1), 'solid');
  expect(next[0]?.text).toBe(
    'Sleep came first, which fits Sleep affecting Happiness the day after. The order alone does not prove it.',
  );
  expect(meaningsOf(f, 'chance').map((m) => m.text)).toEqual([
    'Nothing reliable shows up here yet. That is not proof that Sleep and Happiness are unrelated, only that 21 days ' +
      'cannot show a link.',
    'If you expected one, keep logging and look again in a few weeks.',
  ]);
});
