// The year goals at the limits of what the app allows: every kind and every group with the longest names (one with no
// space to break at), units and texts, a billion, three decimals, the longest times, a list of 100, a term of one day and
// one of ten years. What works for the demo's goals only breaks here. The validator accepts them all (its test says so).
import { addDays } from '../metrics/calendar';
import type { YearGoalDef } from '../goals/defs';
import { MAX_AMOUNT } from '../model/limits';
import type { Day, YearGoalKind, YearGoalRow } from '../model/types';
import { goalRows, yearGoal } from './yearGoals';

/** 60 characters, the most a name may have. */
const long = (start: string) => (start + ' and everything that goes with it, every day of the whole year').slice(0, 60);
const UNBROKEN = 'Donaudampfschifffahrtselektrizitätenhauptbetriebswerkbauunte';
const UNIT = 'kilocalories'; // 12 characters, the most a unit may have
const WHY = 'Because I said I would, and because nobody else is going to do it for me. '.repeat(20).trim();
const TEN_YEARS = 3652;

/** What was written: a day so many days ago, and how much. */
type Written = readonly (readonly [ago: number, amount: number])[];

export function goalExtremes(today: Day): YearGoalDef[] {
  const next = goalRows();
  const day = (ago: number) => addDays(today, -ago);
  const goal = (
    kind: YearGoalKind,
    name: string,
    [from, to]: readonly [ago: number, inDays: number | null],
    over: Partial<YearGoalRow>,
    written: Written = [],
  ) => {
    const last_day = to === null ? null : day(-to);
    const said = { name, first_day: day(from), last_day, why: WHY, ...over };
    return yearGoal(
      kind,
      said,
      written.map(([ago, amount]) => [day(ago), amount]),
      next,
    );
  };
  /** A list of so many, the first ones done; each name takes all it may. */
  const list = (name: string, term: readonly [number, number | null], many: number, done: number, target?: number) => {
    const { goal: row } = goal('checklist', name, term, target === undefined ? {} : { target });
    const items = Array.from({ length: many }, (_, i) =>
      next().goalItem(row.id, i % 9 ? long(`${i + 1}. A place`) : (i + UNBROKEN).slice(0, 60), {
        done_on: i < done ? day(term[0] - 1) : null,
        ...(i < done && i % 3 === 0 && { note: WHY }),
      }),
    );
    return { goal: row, entries: [], items };
  };
  const YEAR = [60, 300] as const;
  const DECADE = [TEN_YEARS / 2, TEN_YEARS / 2] as const;
  const fine = { decimals: 3, unit: UNIT };
  const most = MAX_AMOUNT;

  const defs = [
    goal('sum', long('Burn'), DECADE, { ...fine, target: most }, [
      [900, 123_456_789.123],
      [400, 0.001],
      [3, -999_999.999],
    ]),
    goal('sum', UNBROKEN, YEAR, { unit: UNIT, target: 100 }, [
      [20, 1],
      [2, 98],
    ]),
    goal('sum', long('Sleep'), YEAR, { time_format: 'hm', target: most }, [[5, 599_999_999]]),
    goal(
      'value',
      long('Get the balance up'),
      DECADE,
      {
        ...fine,
        counts: 'end',
        direction: 'up',
        start_value: -most,
        target: most,
      },
      [[8, -0.001]],
    ),
    goal(
      'value',
      UNBROKEN,
      YEAR,
      {
        time_format: 'ms',
        counts: 'any',
        direction: 'down',
        start_value: most,
        target: 0,
      },
      [[8, 999_999_998]],
    ),
    goal(
      'average',
      long('Finish the course'),
      YEAR,
      { ...fine, direction: 'up', target: 999_999_999.999 },
      Array.from({ length: 40 }, (_, i) => [i + 1, i % 2 ? -999_999_999.999 : 999_999_999.998] as const),
    ),
    list(long('Every place'), DECADE, 100, 40),
    list(UNBROKEN, [60, null], 100, 99, 100),
    goal('once', UNBROKEN, [0, 0], {}),
    goal('sum', long('One day only'), [0, 0], { ...fine, target: 0.001 }),
    goal('sum', long('Not yet'), [-TEN_YEARS, 2 * TEN_YEARS], { ...fine, target: most }),
    // Over: out of time, reached and abandoned.
    goal('sum', long('It was a lot'), [400, -30], { ...fine, target: most }, [[50, 999_999_999.998]]),
    goal('once', UNBROKEN, [400, -10], {}),
    list(long('Nearly all of them'), [400, -20], 100, 99),
    goal('value', UNBROKEN, [400, -90], {
      ...fine,
      counts: 'end',
      direction: 'down',
      start_value: most,
      target: -most,
    }),
    goal('sum', long('It was enough'), [TEN_YEARS, null], { ...fine, target: 0.001 }, [[30, most]]),
    list(UNBROKEN, [60, 300], 100, 100),
    goal('once', long('Run'), [400, 0], { done_on: day(3), done_words: long('I ran it, and').repeat(2).slice(0, 120) }),
    goal('average', long('The other course'), [400, -5], { ...fine, direction: 'up', target: -most }, [[9, most]]),
    goal('sum', UNBROKEN, [60, 300], { ...fine, target: most, abandoned_on: day(1) }, [[30, 0.001]]),
  ];
  return defs;
}
