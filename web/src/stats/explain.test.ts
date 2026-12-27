// What the "i" says of a drawing: only what is in it, for every goal the creator can make, over every range, by day, week
// and month, on a laptop and a phone; every kind of drawing has its sentences, in both languages, and they are the ones
// of docs/specs/design/session-3/explanations.md, word for word.
import { afterEach, beforeEach, expect, test } from 'vitest';
import explanations from '../../../docs/specs/design/session-3/explanations.md?raw';
import { seeded } from '../demo/random';
import { setLanguage } from '../i18n';
import en from '../locales/en.json';
import es from '../locales/es.json';
import type { LoggedValue } from '../metrics/reading';
import type { Day } from '../model/types';
import { EXPLAINED } from '../parts/page/Examples';
import type { LoggedDay } from '../repository/types';
import { shownOf, type Gran, type Shown } from '../stats';
import { fakeToday } from '../testing/clock';
import { defOf, seedMetrics, seedStore } from '../testing/fixtures';
import { everyGoal } from '../testing/goals';
import { loggedOn, TestMetric, typed } from '../testing/metric';
import { listDays } from '../util';
import { calendarOf } from './calendar';
import type { CardRoom } from './cards';
import { explainMain, KINDS, sentenceOf, titleOf, TWO } from './explain';
import { statsLog } from './fixtures';
import { lastPlace, shownRange, type RangeShown } from './range';
import { hasValues, mainSeries, type MainSeries } from './series';

const TODAY = '2026-12-22'; // a Tuesday: a week and a month still running

beforeEach(() => fakeToday(TODAY));
afterEach(() => setLanguage('en'));

/** The ranges a person looks at, some over and some still running. */
const rangesOf = (start: Day): RangeShown[] =>
  [
    { range: 'week', at: '', from: '', to: '' },
    { range: 'month', at: '', from: '', to: '' },
    { range: 'month', at: '2026-11-01', from: '', to: '' },
    { range: '3m', at: '', from: '', to: '' },
    { range: '6m', at: '', from: '', to: '' },
    { range: 'year', at: '', from: '', to: '' },
    { range: 'all', at: '', from: '', to: '' },
    { range: 'custom', at: '', from: '2026-11-03', to: '2026-11-29' },
  ].map((at) => shownRange(at as Parameters<typeof shownRange>[0], TODAY, start)!);

const GRANS: readonly (Gran | null)[] = [null, 'day', 'week', 'month'];
/** The page's own grouping on a laptop and on a phone, and the ones a person picks, which are the same on both. */
const PICKED: readonly [Gran | null, CardRoom][] = [
  [null, 'wide'],
  [null, 'phone'],
  ['day', 'wide'],
  ['week', 'wide'],
  ['month', 'wide'],
];

/** January to December: a year, and all of a log that is in one. */
const isTwelve = ({ first, last }: RangeShown) => first.endsWith('-01-01') && last === first.slice(0, 4) + '-12-31';

/** What is really in the drawing, read from its plan: what the sentences are held against. */
function drawnIn(main: MainSeries, range: RangeShown): Record<string, boolean> {
  const s = main.shown[0]!;
  if (main.kind === 'amounts') {
    const { capsules, soFar, parts, gran } = main.amounts!;
    const lines = capsules.flatMap((c) => (c.line ? [c.line] : []));
    return {
      columns: !!parts,
      emptyPart: !!parts?.levels.some((l) => l.tone === null),
      yearColumn: !!parts && gran === 'year',
      yearCapsule: !parts && gran === 'year',
      goalLine: lines.some((l) => l.high === null),
      between: lines.some((l) => l.high !== null),
      soFar: !!soFar,
      crossing: !!soFar?.line,
      asksWhole: !!soFar?.line && (range.range === 'month' || isTwelve(range)),
    };
  }
  const list = main.list[0]!;
  if (main.kind === 'line')
    return {
      line: list.average !== null,
      weeks: list.gran !== 'day',
      between: list.goals.some((g) => g?.high != null),
      thickLine: list.average !== null,
      weekBand: list.gran !== 'day',
    };
  const { kinds } = calendarOf(s, range.from, range.to, lastPlace(range));
  return {
    dots: kinds.has('full') || kinds.has('tiny'),
    levels: kinds.has('level'),
    without: kinds.has('clean') || kinds.has('slip'),
  };
}

/** Nothing said that isn't drawn, and nothing drawn that is left without its words. */
function check(main: MainSeries, range: RangeShown, name: string) {
  const all = explainMain(main, range);
  const at = [name, range.range, main.gran];
  const said = new Set([...all.map((x) => x.kind as string), ...all.flatMap((x) => x.says)]);
  for (const [what, there] of Object.entries(drawnIn(main, range)))
    expect([...at, what, said.has(what)]).toEqual([...at, what, there]);
  return all.map((x) => x.kind);
}

test('for every kind of goal, over every range and grouping, it says what is drawn and nothing else', () => {
  const START: Day = '2026-05-20';
  const random = seeded(312);
  const every = everyGoal(START);
  // "None at all" has few goals of its own beside the thousands with a number.
  const without = every.filter((c) => c.kind === 'none');
  const cases = [...every.filter((_, k) => k % 43 === 0), ...without.filter((_, k) => k % 3 === 0)];
  let checked = 0;
  const kinds = new Set<string>();
  for (const { def, name, answer } of cases) {
    const version = def.versions[0]!;
    const value = (): LoggedValue => {
      const level_id = answer === 'level' ? def.levels[Math.floor(random.next() * def.levels.length)]!.id : null;
      const n = Math.round(random.next() * (answer === 'bool' ? 1 : (version.max ?? 10)));
      return { value: level_id ? null : n, level_id, version_id: version.id };
    };
    const log = listDays(START, TODAY)
      .filter(() => random.next() < 0.8)
      .map((day): LoggedDay => ({ day, values: { [def.metric.id]: value() }, taps: {} }));
    seedMetrics([{ def } as TestMetric], log);
    for (const range of rangesOf(START)) {
      const s = shownOf(def, range.to)!;
      for (const [gran, room] of PICKED) {
        const main = mainSeries(range, [s], gran, room);
        if (!main || !hasValues(main)) continue;
        // An answer the days have none of, as a "no" on every one, is still explained: only what is there is checked.
        if (main.kind === 'calendar' && !Object.values(drawnIn(main, range)).some(Boolean)) continue;
        for (const kind of check(main, range, name)) kinds.add(kind);
        checked++;
      }
    }
  }
  expect(checked).toBeGreaterThan(2000);
  // Every drawing of one metric came up.
  const one = ['line', 'fewDays', 'weeks', 'capsules', 'soFar', 'dots', 'without', 'levels', 'columns'];
  expect([...kinds].sort()).toEqual(one.sort());
}, 60_000);

test('many years on a phone are by year: a capsule or a column of each', () => {
  const START: Day = '2019-03-01';
  const m = new TestMetric({ summary: 'total' });
  const v = m.version(START, { unit: 'h' });
  const mood = new TestMetric({ name: 'How it went', better: 'higher' });
  const w = mood.version(START, { type: 'level', required: 1 });
  const levels = ['Bad', 'Fine', 'Good'].map((name) => mood.level(name));
  seedMetrics(
    [m, mood],
    listDays(START, TODAY).map((day, i) => ({
      day,
      taps: {},
      values: {
        [m.def.metric.id]: typed(v, i % 4),
        [mood.def.metric.id]: { value: null, level_id: levels[i % 3]!.id, version_id: w.id },
      },
    })),
  );
  const range = shownRange({ range: 'all', at: '', from: '', to: '' }, TODAY, START)!;
  const of = (x: TestMetric) => explainMain(mainSeries(range, [shownOf(x.def, TODAY)!], null, 'phone')!, range);
  expect(of(m)).toEqual([{ kind: 'capsules', says: ['yearCapsule', 'height', 'floorDot'] }]);
  expect(of(mood)).toEqual([{ kind: 'columns', says: ['yearColumn', 'columnHeight', 'tone', 'emptyPart'] }]);
});

test('a line that keeps the last value until the next has no gap, so none is spoken of', () => {
  const START: Day = '2026-09-01';
  const m = new TestMetric({ summary: 'average' });
  const v = m.version(START, { unit: 'kg', when_blank: 'last' });
  seedMetrics([m], [loggedOn('2026-09-02', [m, typed(v, 72)]), loggedOn('2026-11-20', [m, typed(v, 71)])]);
  const s = shownOf(m.def, TODAY)!;
  for (const range of rangesOf(START))
    for (const gran of GRANS) {
      const main = mainSeries(range, [s], gran)!;
      if (hasValues(main)) expect(explainMain(main, range)[0]!.says).not.toEqual(expect.arrayContaining(['dayGap']));
      if (hasValues(main)) expect(explainMain(main, range)[0]!.says).not.toEqual(expect.arrayContaining(['timeGap']));
    }
});

test('two metrics are explained together, whatever each is and whatever the grouping', () => {
  seedStore(statsLog());
  for (const range of rangesOf('2026-11-01'))
    for (const gran of GRANS)
      for (const keys of [
        ['sleep', 'coffee'],
        ['gym', 'anger'],
      ]) {
        const both = keys.map((key) => shownOf(defOf(key), TODAY)).filter((s): s is Shown => s !== null);
        const main = mainSeries(range, both, gran);
        if (main && main.shown.length > 1) expect(explainMain(main, range)).toEqual([TWO]);
      }
});

// ------------------------------------------------------------ the words

/** Those only a longer or a picked range has, beside the ones the parts page shows. */
const RARE = ['yearCapsule', 'yearColumn', 'asksDays'];

test('every kind of drawing and every sentence is on the parts page, and none in the locales is left over', () => {
  expect(new Set(EXPLAINED.map((x) => x.kind))).toEqual(new Set(KINDS));
  const said = [...new Set(EXPLAINED.flatMap((x) => x.says)), ...RARE].sort();
  for (const words of [en, es]) expect(Object.keys(words.explain.say).sort()).toEqual(said);
});

test('in both languages each has a name, and each sentence its first words in bold', () => {
  for (const language of ['en', 'es'] as const) {
    setLanguage(language);
    for (const kind of KINDS) expect(titleOf(kind)).not.toMatch(/explain\.|^$/);
    for (const say of Object.keys(en.explain.say)) {
      const { lead, rest } = sentenceOf(say);
      expect(lead + rest, say).toMatch(/^[^*]+[.?]$/);
    }
  }
});

test('they are the sentences of explanations.md, which has no other', () => {
  const plain = (text: string) => text.replace(/[“”]/g, '"').replace(/’/g, "'").trim();
  const rows = explanations
    .split(/\r?\n/)
    .filter((line) => /^\|.*\|.*\|.*\|$/.test(line) && !/^\| (---|Drawing)/.test(line))
    .map((line) => line.split('|').slice(2, 4).map(plain));
  const pairs = Object.keys(en.explain.say).map((say) =>
    [es, en].map((words) => plain(words.explain.say[say as keyof typeof en.explain.say])),
  );
  const text = (all: string[][]) => new Set(all.map((x) => x.join(' / ')));
  expect(text(pairs)).toEqual(text(rows));
});
