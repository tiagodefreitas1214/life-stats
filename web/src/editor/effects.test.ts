// What an edit says it will do before it is saved: one test per row of the spec's change table ("Changing a metric"),
// each edit made on the editor's own form and planned as the repository plans it, its sentences read in English with
// the counts from the logged days below. No sentence says a logged value changes, because none does.
import { beforeEach, describe, expect, test } from 'vitest';
import { DEFS, metricLog } from '../data';
import { draftOf } from '../repository/edit';
import type { EditChoices } from '../repository/types';
import { fakeToday } from '../testing/clock';
import { TEST_DEFS, TEST_METRICS, type TestDefs } from '../testing/definitions';
import { defOf, logged, seedStore, versionOf, type EditableRows } from '../testing/fixtures';
import { metricId, versionId } from '../testing/local';
import { effectsOf, isDated, type Effect } from './effects';
import { draftOfForm, formOfDraft, withChange, type Form } from './form';
import { previewEdit } from './preview';
import { say } from './say';

const TODAY = '2026-12-08';
const LOG = [
  logged('2026-11-20', { sleep: 7, coffee: 2, happy: 6, anger: 'Low', gym: 1, read: 1, screen: 3 }),
  logged('2026-12-05', { sleep: 8, coffee: 3, happy: 4.5, anger: 'High', gym: 0, screen: 5 }),
  logged(TODAY, { sleep: 6.5, happy: 8, read: 1, screen: 2 }),
];

/** TEST_DEFS with Happiness given a goal of at least 6 a day. */
const HAPPY_GOAL: TestDefs = {
  ...TEST_DEFS,
  metrics: TEST_METRICS.map((m) =>
    m.key === 'happy' ? { ...m, goal: { measure: 'day', direction: 'at_least', target: 6 } } : m,
  ),
};

function seed(defs: TestDefs = TEST_DEFS, define?: (rows: EditableRows) => void) {
  seedStore({ defs, define, log: LOG });
}

beforeEach(() => {
  fakeToday(TODAY);
  seed();
});

/** An edit of `key`, its form changed by `patch` (or what it returns), planned with these choices. */
function planned(key: string, patch: Partial<Form> | ((f: Form) => Partial<Form>), choices: Partial<EditChoices> = {}) {
  const before = defOf(key);
  const base = draftOf(before);
  const start = formOfDraft(base, TODAY);
  const form = withChange(start, typeof patch === 'function' ? patch(start) : patch);
  const drafted = draftOfForm(form);
  expect(drafted.problems).toEqual([]);
  const draft = drafted.draft!;
  const full: EditChoices = { from: TODAY, ...choices };
  const preview = previewEdit(before, draft, full, { history: [], hasValues: true }, TODAY);
  expect(preview.issues).toEqual([]);
  const effects = effectsOf({
    before,
    after: preview.def!,
    base,
    draft,
    choices: full,
    log: metricLog(before.metric.id),
    hasValues: true,
    today: TODAY,
    categoryName: (id) => DEFS!.categories.find((c) => c.id === id)?.name ?? 'Other',
  });
  return { effects, dated: isDated(base, draft, full), changed: preview.changed };
}

/** The sentences, as the editor shows them. */
const said = (...args: Parameters<typeof planned>) => planned(...args).effects.map((e: Effect) => say(e.key, e.values));

describe('what applies to every day', () => {
  test('how it looks on the Log: only the question changes, on no day in particular', () => {
    const { dated } = planned('happy', { ratingControl: 'number' });
    expect(dated).toBe(false);
    expect(said('happy', { ratingControl: 'number' })).toEqual([
      'Only how the question looks on the Log changes, past days too. No logged value and no goal changes.',
    ]);
  });

  test('a new name shows everywhere', () => {
    expect(said('sleep', { name: 'Rest' })).toEqual(['The new name shows everywhere, past days too.']);
    expect(planned('sleep', { name: 'Rest' }).dated).toBe(false);
  });

  test('a new category puts it at that category’s end', () => {
    const body = DEFS!.categories.find((c) => c.name === 'Body')!.id;
    expect(said('read', { categoryId: body })).toEqual(['It moves to the end of Body.']);
  });

  test('the unit’s spelling, the words for yes and no, a description: the new words on every day', () => {
    const words = ['The new words show on every day, past days too.'];
    expect(said('sleep', { unit: 'hours' }, { unit: 'spelling' })).toEqual(words);
    expect(said('read', { yesLabel: 'Done' })).toEqual(words);
    expect(said('read', { hint: 'A book or more' })).toEqual(words);
    expect(planned('read', { yesLabel: 'Done' }).dated).toBe(false);
  });

  test('average or total: worked out again for every day, no value changes', () => {
    expect(said('coffee', { summary: 'average' })).toEqual(['Stats average it, on every day. No value changes.']);
  });

  test('an edit that changes nothing says nothing and writes nothing', () => {
    expect(planned('anger', {})).toEqual({ effects: [], dated: false, changed: false });
    expect(planned('happy', { name: 'Happiness' }).changed).toBe(false);
  });
});

describe('limits and the way it is answered', () => {
  test('wider limits of an amount: nothing to say', () => {
    expect(said('sleep', { max: '30' })).toEqual([]);
  });

  test('narrower limits: the days outside keep their value, with a mark, and still count', () => {
    expect(said('screen', { max: '2.5' })).toEqual([
      '2 days are outside 0 to 2.5. They keep their value, with a mark, and still count.',
    ]);
    expect(said('screen', { min: '2.5', max: '' })).toEqual([
      '1 day is below 2.5. It keeps its value, with a mark, and still counts.',
    ]);
    expect(said('screen', { max: '4' })).toEqual([
      '1 day is outside 0 to 4. It keeps its value, with a mark, and still counts.',
    ]);
  });

  test('typed or +1, from a day: past days stay as logged', () => {
    const edit = planned('coffee', { plusOne: true }, { from: '2026-12-01' });
    expect(edit.dated).toBe(true);
    expect(edit.effects.map((e) => say(e.key, e.values))).toEqual([
      'From 1 Dec, a +1 button answers it. Past days stay as logged, and averages continue.',
    ]);
  });

  test('a rating’s range: a new version, the days logged on the old one, and the same goal on the new range', () => {
    seed(HAPPY_GOAL);
    expect(said('happy', { high: '20' }, { from: '2026-12-01' })).toEqual([
      'From 1 Dec: a new version, 0 to 20.',
      '2 days from 1 Dec were logged on 0 to 10. They keep their value and their range, shown with a mark, and are compared by percentage.',
      'The goal “6 or more a day” becomes “12 or more a day”: the same goal on the new range.',
    ]);
  });

  test('a new type from a day before days logged: they count in neither measurement; today can start instead', () => {
    const edit = planned('read', { answer: 'number', unit: 'pages' }, { from: '2026-11-15' });
    expect(edit.effects.map((e) => say(e.key, e.values))).toEqual([
      'From 15 Nov: a new measurement. Charts show the break, and averages are separate before and after.',
      '2 days from 15 Nov were logged the old way. They keep their value, shown with a mark, but count in neither measurement.',
      'Today’s value won’t count until today is answered again.',
    ]);
    expect(edit.effects.find((e) => e.key === 'effect.measureLogged')?.startToday).toBe(true);
    // From today the old days aren't touched: only today's value is said.
    const today = planned('read', { answer: 'number', unit: 'pages' });
    expect(today.effects.find((e) => e.key === 'effect.measureLogged')?.startToday).toBe(false);
  });

  test('a unit of another size is a new measurement too', () => {
    expect(said('sleep', { unit: 'min' }, { unit: 'size', from: '2026-12-06' })[0]).toBe(
      'From 6 Dec: a new measurement. Charts show the break, and averages are separate before and after.',
    );
  });
});

describe('levels', () => {
  test('renamed or added: values stay on their level', () => {
    expect(
      said('anger', (f) => ({ levels: f.levels.map((l) => (l.name === 'Low' ? { ...l, name: 'Mild' } : l)) })),
    ).toEqual(['Values stay on their level.']);
  });

  test('put in another order: the order on screen, or the ranking for every day', () => {
    const swap = (f: Form) => ({ levels: [f.levels[0]!, f.levels[2]!, f.levels[1]!, f.levels[3]!] });
    expect(said('anger', swap)).toEqual(['Values stay on their level.']);
    expect(said('anger', swap, { levelOrder: 'ranking' })).toEqual([
      'Values stay on their level; past periods are judged again with the new ranking.',
    ]);
  });

  test('retired: the days that used it keep it; offered again', () => {
    const retire = (f: Form) => ({ levels: f.levels.map((l) => (l.name === 'High' ? { ...l, retired: true } : l)) });
    const edit = planned('anger', retire);
    expect(edit.dated).toBe(true);
    expect(edit.effects.map((e) => say(e.key, e.values))).toEqual([
      '“High” is no longer offered. 1 day used it: it keeps it, as a retired level.',
    ]);
  });
});

describe('goals', () => {
  test('a new goal from a day: days before keep theirs', () => {
    expect(said('sleep', { target: '7.5' })).toEqual([
      'From 8 Dec the goal is 7.5 h or more a day on average, each week. Days before keep the goal they had.',
    ]);
  });

  test('no goal from a day', () => {
    expect(said('sleep', { goal: null })).toEqual(['From 8 Dec there is no goal. Days before keep the goal they had.']);
  });

  test('a goal from a day before a later one replaces it, and says so', () => {
    seed(TEST_DEFS, (rows) => {
      const first = rows.goals.find((g) => g.metric_id === metricId('sleep'))!;
      rows.goals.push({ ...first, id: 'later-goal', valid_from: '2026-12-01', target: 9 });
    });
    expect(said('sleep', { target: '7' }, { from: '2026-11-25' })).toEqual([
      'From 25 Nov the goal is 7 h or more a day on average, each week. Days before keep the goal they had.',
      'It replaces the goal set from 1 Dec: 9 h or more a day on average, each week.',
    ]);
  });
});

describe('a day with nothing logged, the first day', () => {
  test('required from a day: how many days since then have no answer', () => {
    expect(said('happy', { blankPicked: 'required' }, { from: '2026-12-01' })).toEqual([
      'From 1 Dec, a day without an answer is missing: 6 days since then have none.',
    ]);
    expect(said('sleep', { blankPicked: 'blank' })).toEqual([
      'From 8 Dec, a day with nothing logged stays blank. Days before keep the old rule.',
    ]);
  });

  test('what a day with nothing logged is: one sentence, and days before keep the old rule', () => {
    expect(said('screen', { blankPicked: 'last' })).toEqual([
      'From 8 Dec, a day with nothing logged repeats the last value. Days before keep the old rule.',
    ]);
    expect(said('screen', { blankPicked: 'default' })).toEqual([
      'From 8 Dec, a day with nothing logged counts as 0. Days before keep the old rule.',
    ]);
    expect(said('gym', { blankPicked: 'blank' })).toEqual([
      'From 8 Dec, a day with nothing logged stays blank. Days before keep the old rule.',
    ]);
  });

  test('the first day, earlier or later: days logged before it stay, unread', () => {
    expect(said('sleep', { firstDay: '2026-10-15' })).toEqual([
      'It starts on 15 Oct: the days before its old first day are its own too.',
    ]);
    expect(said('sleep', { firstDay: '2026-11-25' })).toEqual([
      'It starts on 25 Nov. 1 day logged before it keeps its value, but isn’t read any more.',
    ]);
  });

  test('a later version keeps a field a later change set on it, and the editor says so', () => {
    seed(TEST_DEFS, (rows) => {
      const v1 = versionOf(rows, 'happy');
      rows.versions.push({ ...v1, id: 'happy-v2', valid_from: '2026-12-05', required: 1 });
    });
    expect(metricId('happy')).toBe(defOf('happy').metric.id);
    expect(versionId('happy')).not.toBe('happy-v2');
    expect(said('happy', { blankPicked: 'blank' }, { from: '2026-12-01' })).toEqual([
      'From 1 Dec, a day with nothing logged stays blank. Days before keep the old rule.',
      'From 5 Dec, what a day with nothing logged is stays as a later change set it.',
    ]);
  });
});
