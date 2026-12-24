// The Log's first state: when there are few metrics, why there is no row to draw, and which row explains a yes or no.
import { beforeEach, expect, test } from 'vitest';
import { everLogged, loggedYet, setDefinitions, DEFS } from '../data';
import { fakeToday } from '../testing/clock';
import { TEST_METRICS, type TestDefs } from '../testing/definitions';
import { defOf, logged, seedStore } from '../testing/fixtures';
import { metricId } from '../testing/local';
import { NOW } from '../testing/model';
import { explainsYesNo, hasFew, noRows } from './first';
import { cardOf } from './model';

const DAY = '2026-12-08';
/** Only these of the tests' metrics, each made a day after the one before it. */
const only = (...keys: string[]): TestDefs => ({
  categories: [['body', 'Body']],
  metrics: keys.map((key, i) => {
    const spec = TEST_METRICS.find((m) => m.key === key)!;
    const created_at = new Date(Date.parse(NOW) + i * 864e5).toISOString();
    return { ...spec, category: 'body', metric: { ...spec.metric, created_at } };
  }),
});
const explains = (key: string, day = DAY) => explainsYesNo(cardOf(defOf(key), day)!, day);

beforeEach(() => {
  fakeToday(DAY);
  seedStore();
});

test('few metrics: up to two in use; an archived one isn’t counted', () => {
  expect(hasFew()).toBe(false);
  seedStore({ defs: only('sleep', 'gym') });
  expect(hasFew()).toBe(true);
  seedStore({ defs: only('sleep', 'gym', 'read') });
  expect(hasFew()).toBe(false);
  seedStore({ defs: only('sleep', 'gym', 'read'), define: (rows) => void (rows.metrics[0]!.state = 'archived') });
  expect(hasFew()).toBe(true);
});

test('no rows: a list with none of them; every metric archived, deleted, or none at all', () => {
  expect(noRows(true)).toBe('list');
  seedStore({ defs: only('sleep'), define: (rows) => void (rows.metrics[0]!.state = 'archived') });
  expect(noRows(false)).toBe('archived');
  expect(noRows(true)).toBe('archived'); // with a list open too: the list isn't why
  seedStore({ defs: { metrics: [] } });
  expect(noRows(false)).toBe('none');
  const def = (seedStore({ defs: only('sleep') }), defOf('sleep'));
  setDefinitions({ ...DEFS!, metrics: [], deleted: [{ def, deletedAt: NOW, eraseDueAt: null }] });
  expect(noRows(false)).toBe('deleted');
});

test('something logged: a value or a +1 of a metric still here; a skip isn’t', () => {
  expect(loggedYet()).toBe(false);
  seedStore({ skipped: [{ day: DAY, metric: metricId('sleep') }] });
  expect(loggedYet()).toBe(false);
  seedStore({ log: [logged(DAY, { sleep: 7 })] });
  expect(loggedYet()).toBe(true);
  expect(everLogged(metricId('sleep'))).toBe(true);
  expect(everLogged(metricId('sleep'), DAY)).toBe(false);
  expect(everLogged(metricId('gym'))).toBe(false);
  // Only a deleted metric's values are left: nothing to show.
  seedStore({ defs: only('gym'), log: [logged(DAY, { sleep: 7 })] });
  expect(loggedYet()).toBe(false);
});

test('the first yes or no answered with a tap explains itself, until the day after its first tap', () => {
  seedStore({ defs: only('gym', 'read') });
  expect(explains('gym')).toBe(false); // it must be answered, so a day without a tap isn't a no
  expect(explains('read')).toBe(true);
  expect(explains('read', '2026-12-07')).toBe(false); // on today's Log only
  seedStore({ defs: only('gym', 'read'), log: [logged(DAY, { read: 1 })] });
  expect(explains('read')).toBe(true); // it stays under the finger that has just tapped
  seedStore({ defs: only('gym', 'read'), log: [logged('2026-12-07', { read: 1 })] });
  expect(explains('read')).toBe(false);
});

test('only the first one made: a second yes or no says nothing', () => {
  const defs = only('read', 'sleep');
  const second = { ...defs.metrics[0]!, key: 'walk', metric: { name: 'Walk', created_at: '2027-01-01T10:00:00.000Z' } };
  seedStore({ defs: { ...defs, metrics: [second, ...defs.metrics] } });
  expect(explains('read')).toBe(true);
  expect(explains('walk')).toBe(false);
});
