// History in words (step 5.4d): each entry's title, each field before and after with the user's own text marked, and
// what an undo would do, from the repository's own planner: the sentences an edit uses, the fields a later change set
// again, or why it is refused.
import { beforeEach, describe, expect, test } from 'vitest';
import { metricLog, setLog } from '../data';
import { liveVersions, type MetricDef } from '../metrics/defs';
import { answerWith, draftOf, METRIC_COLUMNS } from '../repository/edit';
import { ENDING } from '../repository/goals';
import type { MemoryRepository } from '../repository/memory';
import { ANSWER_COLUMNS } from '../repository/versions';
import type { EditChoices, GoalDraft, MetricChange, MetricDraft } from '../repository/types';
import { fakeToday } from '../testing/clock';
import { ANGER_FACES, logged, memoryRepository, seedStore } from '../testing/fixtures';
import { categoryId, metricId } from '../testing/local';
import {
  canUndo,
  changedLines,
  datesOf,
  iconOfEntry,
  linesOf,
  previewUndo,
  titleOf,
  type FieldLine,
  type Piece,
} from './entries';
import { previewEdit } from './preview';
import { categoryName, categoryOf, say } from './say';

const TODAY = '2026-12-08';
let repo: MemoryRepository;

beforeEach(() => {
  fakeToday(TODAY);
  repo = memoryRepository();
  seedStore({ repository: repo });
});

const goal = (p: Partial<GoalDraft>): GoalDraft => ({ ...ENDING, target_level: null, ideal_level: null, ...p });
const def = async (key: string): Promise<MetricDef> =>
  (await repo.getDefinitions()).metrics.find((d) => d.metric.id === metricId(key) || d.metric.id === key)!;
/** The metric changed as `change` says, from today unless the choices say otherwise. */
async function edit(key: string, change: (d: MetricDraft) => void, choices: Partial<EditChoices> = {}) {
  const draft = structuredClone(draftOf(await def(key)));
  change(draft);
  return repo.editMetric((await def(key)).metric.id, draft, { from: TODAY, ...choices });
}
const history = async (key: string) => repo.getHistory((await def(key)).metric.id);

/** Words as text, the user's own in «». */
const text = (pieces: readonly Piece[]) => pieces.map((p) => (p.user ? `«${p.text}»` : p.text)).join('');
const lineText = (l: FieldLine) => `${l.label}: ${text(l.before)} → ${text(l.after)}`;
const linesSaid = async (key: string, change: MetricChange) =>
  linesOf(change, await def(key), categoryOf).map(lineText);
/** The titles of a metric's entries, the newest first. */
async function titles(key: string) {
  const [all, d] = [await history(key), await def(key)];
  return all.map((c) => titleOf(c, all, linesOf(c, d, categoryOf)));
}

describe('entries', () => {
  test('a new metric’s entry says when it starts, and has no Undo: removing a metric is Delete', async () => {
    const draft = structuredClone(draftOf(await def('sleep')));
    draft.metric.name = 'Naps';
    draft.firstDay = '2026-12-01';
    const naps = await repo.createMetric(draft);
    const [created] = await repo.getHistory(naps.metric.id);
    expect(titleOf(created!, [created!], [])).toBe('Created');
    expect(datesOf(created!)).toMatch(/^8 Dec 2026, .* · starts on 1 Dec 2026$/);
    expect(linesOf(created!, naps, categoryOf)).toEqual([]);
    expect(canUndo(created!)).toBe(false);
  });

  test('each field an edit changed, before and after: names translated, what the user wrote marked as theirs', async () => {
    await edit(
      'sleep',
      (d) => {
        d.metric.name = 'Night sleep';
        d.answer.unit = 'hours';
        d.answer.required = 0;
        d.answer.decimals = 1;
        d.metric.category_id = null;
      },
      { unit: 'spelling' },
    );
    const [change] = await history('sleep');
    expect(await titles('sleep')).toEqual(['5 changes']);
    expect(iconOfEntry(change!, linesOf(change!, await def('sleep'), categoryOf), await def('sleep'))).toBe(
      'square-pen',
    );
    expect(datesOf(change!)).not.toContain('·');
    expect(canUndo(change!)).toBe(true);
    expect(await linesSaid('sleep', change!)).toEqual([
      'Name: «Sleep» → «Night sleep»',
      'Category: «Body» → Other',
      'Unit: «h» → «hours»',
      'Decimals: As typed → 1 decimal',
      'If you log nothing one day: required → stays blank',
    ]);
  });

  test('what a day with nothing logged is: one line whichever columns hold it, and the undo brings them all back', async () => {
    await edit('read', (d) => void (d.answer.when_blank = 'blank'));
    await edit('gym', (d) => void Object.assign(d.answer, { required: 0, when_blank: 'blank' }));
    await edit('coffee', (d) => void Object.assign(d.answer, { when_blank: 'last', empty_value: null }));
    const one = async (key: string) => linesSaid(key, (await history(key))[0]!);
    expect(await one('read')).toEqual(['If you log nothing one day: counts as “no” → stays blank']);
    expect(await one('gym')).toEqual(['If you log nothing one day: required → stays blank']);
    expect(await one('coffee')).toEqual(['If you log nothing one day: counts as 0 → repeats the last value']);

    const [change] = await history('gym');
    await repo.undoChange(change!.id);
    const back = liveVersions(await def('gym')).at(-1)!;
    expect(back).toMatchObject({ required: 1, when_blank: 'default' });
    expect(await one('gym')).toEqual(['If you log nothing one day: stays blank → required']);
  });

  test('the choice kept under a required answer is no news: no line for it', async () => {
    await edit('gym', (d) => void (d.answer.when_blank = 'blank'));
    expect(await linesSaid('gym', (await history('gym'))[0]!)).toEqual([]);
    expect(await titles('gym')).toEqual(['Changed']);
  });

  test('a rating’s new range from a day, with its goal in words on each range', async () => {
    await edit('happy', (d) => {
      d.goal = goal({ measure: 'day', direction: 'at_least', target: 6, period: 'day' });
    });
    await edit(
      'happy',
      (d) => {
        d.answer.max = 20;
        d.goal = { ...d.goal!, target: 12 };
      },
      { from: '2026-12-05' },
    );
    const [range, set] = await history('happy');
    expect(await titles('happy')).toEqual(['2 changes', 'New goal']);
    expect(datesOf(range!)).toMatch(/^8 Dec 2026, .* · from 5 Dec 2026$/);
    expect(await linesSaid('happy', set!)).toEqual(['Goal: No goal set → 6 or more a day']);
    expect(await linesSaid('happy', range!)).toEqual(['Highest: 10 → 20', 'Goal: 6 or more a day → 12 or more a day']);
  });

  test('one change is titled by what it is, with its own icon', async () => {
    const g = goal({ measure: 'day', direction: 'at_least', target: 6, period: 'day' });
    const edits: [string, (d: MetricDraft) => void][] = [
      ['New goal', (d) => (d.goal = g)],
      ['Higher goal', (d) => (d.goal = { ...g, target: 7 })],
      ['Lower goal', (d) => (d.goal = { ...g, target: 5 })],
      ['Changed goal', (d) => (d.goal = { ...g, target: 5, ideal: 7 })],
      ['Higher goal', (d) => (d.goal = { ...g, target: 6, ideal: 8 })],
      ['Changed goal', (d) => (d.goal = { ...g, target: 5, ideal: 9 })],
      ['Changed goal', (d) => (d.goal = { ...g, target: 4, direction: 'at_most' })],
      ['Goal removed', (d) => (d.goal = null)],
      ['Changed category', (d) => (d.metric.category_id = null)],
      ['Name', (d) => (d.metric.name = 'Joy')],
      ['Highest', (d) => (d.answer.max = 20)],
      ['Important', (d) => (d.metric.priority = 'high')],
    ];
    for (const [, change] of edits) await edit('happy', change);
    expect(await titles('happy')).toEqual(edits.map(([title]) => title).reverse());
    const d = await def('happy');
    const icons = (await history('happy')).map((c) => iconOfEntry(c, linesOf(c, d, categoryOf), d)).reverse();
    expect(icons).toEqual([...Array(8).fill('crosshair'), 'layout-list', 'square-pen', 'sliders-horizontal', 'pin']);
  });

  test('levels: the ones offered, in order, each name the user’s own', async () => {
    await edit('anger', (d) => {
      d.levels = d.levels.filter((l) => l.name !== 'Moderate');
    });
    const [change] = await history('anger');
    expect(await linesSaid('anger', change!)).toEqual([
      'Levels: «None», «Low», «Moderate», «High» → «None», «Low», «High»',
    ]);
  });

  test('an icon by its name in the page’s language, never its file name; one from a later version as stored', async () => {
    await edit('sleep', (d) => (d.metric.icon = 'moon'));
    await edit('sleep', (d) => (d.metric.icon = 'a-later-icon'));
    const [later, first] = await history('sleep'); // the newest first
    expect(await linesSaid('sleep', first!)).toEqual(['Icon: none → Moon']);
    expect(await linesSaid('sleep', later!)).toEqual(['Icon: Moon → a-later-icon']);
  });

  test('a colour by its name in the page’s language; none is the category’s colour', async () => {
    await edit('sleep', (d) => (d.metric.color = 'teal'));
    const [change] = await history('sleep');
    expect(await linesSaid('sleep', change!)).toEqual(['Colour: The category’s colour → Teal']);
  });

  test('levels named only with an emoji: each said with its description', async () => {
    await edit('anger', (d) => d.levels.forEach((l, i) => (l.name = ANGER_FACES[i]!)));
    const [change] = await history('anger');
    expect(await linesSaid('anger', change!)).toEqual([
      'Levels: «None», «Low», «Moderate», «High» → «😶» («Not at all»), «🙂» («Brief»), «😠» («A while»), «🤬» («Most of the day»)',
    ]);
  });

  test('archived, deleted, back: each titled, its state before and after, none with an Undo', async () => {
    await repo.setArchived(metricId('coffee'), true);
    await repo.setArchived(metricId('coffee'), false);
    await repo.deleteMetric(metricId('coffee'), 'Coffee');
    await repo.restoreMetric(metricId('coffee'));
    const all = await history('coffee');
    expect(await titles('coffee')).toEqual(['Restored', 'Deleted', 'Back in use', 'Archived']);
    expect(all.map(canUndo)).toEqual([false, false, false, false]);
    const lines = linesOf(all[3]!, await def('coffee'), categoryOf);
    expect(lines.map((l) => [l.label, text(l.before), text(l.after)])).toEqual([['State', 'in use', 'archived']]);
  });

  test('paused and resumed: each titled, the pause’s days before and after, none with an Undo', async () => {
    await repo.pause({ metric: metricId('coffee') }, '2026-12-01', null);
    await repo.resume({ metric: metricId('coffee') });
    await repo.pause({ metric: metricId('coffee') }, TODAY, '2026-12-20');
    const all = await history('coffee');
    expect(await titles('coffee')).toEqual(['Paused', 'Resumed', 'Paused']);
    expect(all.map(canUndo)).toEqual([false, false, false]);
    expect(await Promise.all(all.map((c) => linesSaid('coffee', c)))).toEqual([
      ['Pause: no pause → 8 Dec to 20 Dec'],
      ['Pause: from 1 Dec, until resumed → 1 Dec to 7 Dec'],
      ['Pause: no pause → from 1 Dec, until resumed'],
    ]);
  });

  test('an undo says which change it undid, and the undone one has no Undo any more', async () => {
    await edit('sleep', (d) => {
      d.metric.name = 'Night sleep';
    });
    const [rename] = await history('sleep');
    await repo.undoChange(rename!.id);
    const all = await history('sleep');
    const [undo, undone] = all;
    expect((await titles('sleep'))[0]).toMatch(/^Undid the change of 8 Dec, /);
    expect(await linesSaid('sleep', undo!)).toEqual(['Name: «Night sleep» → «Sleep»']);
    expect([canUndo(undo!), canUndo(undone!)]).toEqual([true, false]);
  });

  test('an amount’s step in History: no step reads as 1, a time’s as a time, and Undo puts it back as stored', async () => {
    expect((await def('coffee')).versions.at(-1)!.step).toBeNull();
    await edit('coffee', (d) => (d.answer.step = 0.5));
    await edit('screen', (d) => (d.answer.step = 0.25));
    const [coffee] = await history('coffee');
    const [screenTime] = await history('screen');
    expect(await linesSaid('coffee', coffee!)).toEqual(['Step: 1 → 0.5']);
    expect(await linesSaid('screen', screenTime!)).toEqual(['Step: 1:00 → 0:15']);
    expect(canUndo(coffee!)).toBe(true);
    await repo.undoChange(coffee!.id);
    expect((await def('coffee')).versions.map((v) => v.step)).toEqual([null]);
    expect(await linesSaid('coffee', (await history('coffee'))[0]!)).toEqual(['Step: 0.5 → 1']);
  });
});

describe('an undo, before it is written', () => {
  const preview = async (key: string, change: MetricChange) => {
    const d = await def(key);
    return previewUndo(d, change, await repo.getEditContext(d.metric.id), metricLog(d.metric.id), TODAY, categoryName);
  };
  const sentences = (effects: { key: string; values?: Record<string, string | number> }[]) =>
    effects.map((e) => say(e.key, e.values));

  test('says what it will do in the sentences of an edit that did the same', async () => {
    await edit('happy', (d) => {
      d.goal = goal({ measure: 'day', direction: 'at_least', target: 6, period: 'day' });
    });
    await edit(
      'happy',
      (d) => {
        d.answer.max = 20;
        d.goal = { ...d.goal!, target: 12 };
      },
      { from: '2026-12-05' },
    );
    const [range] = await history('happy');
    const p = await preview('happy', range!);
    expect(p.issues).toEqual([]);
    expect(p.kept).toEqual([]);
    expect(sentences(p.effects)).toEqual([
      'From 5 Dec: a new version, 0 to 10.',
      'The goal “12 or more a day” becomes “6 or more a day”: the same goal on the new range.',
    ]);
  });

  test('of a new measurement: the break goes, and it says how many days count again and how many stop', async () => {
    await edit(
      'sleep',
      (d) => {
        d.answer = answerWith({ type: 'bool', required: d.answer.required });
        d.goal = null;
      },
      { from: '2026-12-04' },
    );
    const yesNo = (await def('sleep')).versions.find((v) => v.deleted_at === null && v.type === 'bool')!;
    setLog([
      logged('2026-12-02', { sleep: 7 }), // before the change: counts either way
      logged('2026-12-05', { sleep: 8 }), // in hours after it: counts again
      {
        day: '2026-12-06',
        values: { [metricId('sleep')]: { value: 1, level_id: null, version_id: yesNo.id } },
        taps: {},
      },
    ]);
    const [typeChange] = await history('sleep');
    const said = sentences((await preview('sleep', typeChange!)).effects);
    expect(said).toEqual([
      'The measurement from before 4 Dec runs on: the break in the charts goes, and the averages join up again.',
      '1 day from 4 Dec logged that way counts again.',
      '1 day from 4 Dec was logged the way being undone. It keeps its value, shown with a mark, but stops counting.',
      'From 4 Dec the goal is 8 h or more a day on average, each week. Days before keep the goal they had.', // back
    ]);
    expect(said.join(' ')).not.toMatch(/new measurement|show the break/);
  });

  test('names the fields a later change set again: they stay as they are', async () => {
    await edit('sleep', (d) => void (d.answer.unit = 'hours'), { unit: 'spelling' });
    await edit('sleep', (d) => void (d.answer.unit = 'hrs'), { unit: 'spelling' });
    const [, first] = await history('sleep');
    const p = await preview('sleep', first!);
    expect(p).toEqual({ effects: [], kept: ['unit'], issues: [] });
  });

  test('refused when the result would not fit, naming the later change to undo first; nothing is written', async () => {
    await edit('happy', (d) => {
      d.goal = goal({ measure: 'day', direction: 'at_least', target: 6, period: 'day' });
    });
    await edit('happy', (d) => {
      d.answer.max = 20;
      d.goal = { ...d.goal!, target: 12 };
    });
    await edit('happy', (d) => {
      d.goal = { ...d.goal!, target: 18 };
    });
    const [, range] = await history('happy');
    const before = await history('happy');
    const p = await preview('happy', range!);
    expect(p.effects).toEqual([]);
    expect(p.issues.map((i) => i.code)).toContain('issue.undoLater');
    expect(await history('happy')).toEqual(before);
  });
});

describe('what changes, before saving', () => {
  /** The columns said as one line: what a day with nothing logged is. */
  const BLANK = new Set(['required', 'when_blank', 'empty_value']);
  /** Each field of a draft, changed on its own on a metric that has it. */
  const CASES: [field: string, key: string, change: (d: MetricDraft) => void, choices?: Partial<EditChoices>][] = [
    ['name', 'sleep', (d) => (d.metric.name = 'Rest')],
    ['short_name', 'sleep', (d) => (d.metric.short_name = 'Zz')],
    ['icon', 'sleep', (d) => (d.metric.icon = 'moon')],
    ['color', 'sleep', (d) => (d.metric.color = 'teal')],
    ['hint', 'sleep', (d) => (d.metric.hint = 'Hours asleep')],
    ['category_id', 'sleep', (d) => (d.metric.category_id = categoryId('mood'))],
    ['priority', 'sleep', (d) => (d.metric.priority = 'high')],
    ['better', 'read', (d) => (d.metric.better = 'higher')],
    ['summary', 'sleep', (d) => (d.metric.summary = 'total')],
    ['in_records', 'sleep', (d) => (d.metric.in_records = d.metric.in_records ? 0 : 1)],
    [
      'name_from_template',
      'sleep',
      (d) => {
        d.metric.template_key = 'sleep';
        d.metric.name_from_template = 1;
      },
    ],
    [
      'hint_from_template',
      'sleep',
      (d) => {
        d.metric.template_key = 'sleep';
        d.metric.hint_from_template = 1;
      },
    ],
    ['first_day', 'sleep', (d) => (d.firstDay = '2026-10-25')],
    ['type', 'gym', (d) => (d.answer = { ...d.answer, type: 'number', unit: 'sessions', min: 0, max: 5 })],
    ['input', 'coffee', (d) => (d.answer = { ...d.answer, input: 'increment', increment: 1 })],
    ['increment', 'coffee', (d) => (d.answer = { ...d.answer, input: 'increment', increment: 2 })],
    ['unit', 'sleep', (d) => (d.answer.unit = 'hours'), { unit: 'spelling' }],
    ['min', 'energy', (d) => (d.answer.min = 0)],
    ['max', 'sleep', (d) => (d.answer.max = 16)],
    ['step', 'sleep', (d) => (d.answer.step = 0.25)],
    ['decimals', 'coffee', (d) => (d.answer.decimals = 1)],
    ['min_label', 'energy', (d) => (d.answer.min_label = 'Drained')],
    ['max_label', 'energy', (d) => (d.answer.max_label = 'Full')],
    ['yes_label', 'read', (d) => (d.answer.yes_label = 'Read')],
    ['no_label', 'read', (d) => (d.answer.no_label = 'Not today')],
    ['time_format', 'screen', (d) => (d.answer.time_format = null)],
    ['log_control', 'happy', (d) => (d.answer.log_control = 'number')],
    ['required', 'sleep', (d) => (d.answer.required = 0)],
    ['when_blank', 'coffee', (d) => (d.answer = { ...d.answer, when_blank: 'blank', empty_value: null })],
    ['empty_value', 'coffee', (d) => (d.answer.empty_value = 1)],
    ['levels', 'anger', (d) => (d.levels[1]!.name = 'Mild')],
    ['goal', 'sleep', (d) => (d.goal = { ...d.goal!, target: 7 })],
  ];

  test('every field of the draft is in the planner’s list (but which template it came from, never shown)', () => {
    expect(new Set(CASES.map(([field]) => field))).toEqual(
      new Set([
        ...METRIC_COLUMNS.filter((c) => c !== 'template_key'),
        'first_day',
        ...ANSWER_COLUMNS,
        'levels',
        'goal',
      ]),
    );
  });

  test.each(CASES)('%s: named, in words, before and after', async (field, key, change, choices) => {
    const before = await def(key);
    const draft = structuredClone(draftOf(before));
    change(draft);
    const context = await repo.getEditContext(before.metric.id);
    const preview = previewEdit(before, draft, { from: TODAY, ...choices }, context, TODAY);
    expect(preview.issues).toEqual([]);
    const lines = changedLines(before, preview.def!, TODAY, categoryOf);
    const line = lines.find((l) => l.field === (BLANK.has(field) ? 'blank_day' : field));
    expect(line, `${field} in ${lines.map((l) => l.field).join(', ')}`).toBeDefined();
    expect(line!.label).not.toBe(field);
    expect(line!.label).not.toMatch(/^history\./);
    expect(text(line!.before)).not.toBe(text(line!.after));
  });
});
