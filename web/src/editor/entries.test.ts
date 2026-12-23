// History in words (step 5.4d): each entry's title, each field before and after with the user's own text marked, and
// what an undo would do, from the repository's own planner: the sentences an edit uses, the fields a later change set
// again, or why it is refused.
import { beforeEach, describe, expect, test } from 'vitest';
import { metricLog } from '../data';
import type { MetricDef } from '../metrics/defs';
import { draftOf } from '../repository/edit';
import { ENDING } from '../repository/goals';
import type { MemoryRepository } from '../repository/memory';
import type { EditChoices, GoalDraft, MetricChange, MetricDraft } from '../repository/types';
import { fakeToday } from '../testing/clock';
import { memoryRepository, seedStore } from '../testing/fixtures';
import { metricId } from '../testing/local';
import { canUndo, linesOf, previewUndo, titleOf, type FieldLine, type Piece } from './entries';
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

describe('entries', () => {
  test('a new metric’s entry says when it starts, and has no Undo: removing a metric is Delete', async () => {
    const draft = structuredClone(draftOf(await def('sleep')));
    draft.metric.name = 'Naps';
    draft.firstDay = '2026-12-01';
    const naps = await repo.createMetric(draft);
    const [created] = await repo.getHistory(naps.metric.id);
    expect(titleOf(created!, [created!])).toBe('Created, starting 1 Dec');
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
    expect(titleOf(change!, [change!])).toBe('Changed');
    expect(canUndo(change!)).toBe(true);
    expect(await linesSaid('sleep', change!)).toEqual([
      'Name: «Sleep» → «Night sleep»',
      'Category: «Body» → Other',
      'Unit: «h» → «hours»',
      'Decimals: As typed → 1 decimal',
      'Required: yes → no',
    ]);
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
    expect(titleOf(set!, [range!, set!])).toBe('Changed');
    expect(await linesSaid('happy', set!)).toEqual(['Goal: No goal set → 6 or more a day']);
    expect(titleOf(range!, [range!, set!])).toBe('Changed, from 5 Dec');
    expect(await linesSaid('happy', range!)).toEqual(['Highest: 10 → 20', 'Goal: 6 or more a day → 12 or more a day']);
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

  test('an undo says which change it undid, and the undone one has no Undo any more', async () => {
    await edit('sleep', (d) => {
      d.metric.name = 'Night sleep';
    });
    const [rename] = await history('sleep');
    await repo.undoChange(rename!.id);
    const all = await history('sleep');
    const [undo, undone] = all;
    expect(titleOf(undo!, all)).toMatch(/^Undid the change of 8 Dec, /);
    expect(await linesSaid('sleep', undo!)).toEqual(['Name: «Night sleep» → «Sleep»']);
    expect([canUndo(undo!), canUndo(undone!)]).toEqual([true, false]);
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
      'The goal 12 or more a day becomes 6 or more a day: the same goal on the new range.',
    ]);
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
