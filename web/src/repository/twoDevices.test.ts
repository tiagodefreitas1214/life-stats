// Two devices that each did something to the same goal while offline, put together (docs/specs/year-goals.md; ADR 0026): in
// either order they give the same group, the same day it was reached, and one event or none. Sync comes in Phase 10; here,
// what each device wrote since the last time (its new rows, and the columns it changed) is laid on the common rows, the
// second on top of the first, and then the database is opened, as the app does.
import { beforeEach, describe, expect, test } from 'vitest';
import type { Row, SqlDriver, Statement } from '../db/driver';
import { standingOf } from '../goals/groups';
import { checkModel } from '../model/check';
import { TABLES, TABLE_NAMES } from '../model/schema';
import type { TableName, YearGoalKind } from '../model/types';
import { fakeToday } from '../testing/clock';
import { localRepository } from '../testing/local';
import { yearGoal } from '../testing/yearGoals';
import { beginDay } from './newDay';
import { openLocal } from './start';
import type { Repository, YearGoal, YearGoalFields } from './types';
import { yearGoalDraftOf } from './yearGoals';

const TODAY = '2027-06-15';
type Rows = Map<TableName, Row[]>;
const rowsOf = async (db: SqlDriver): Promise<Rows> =>
  new Map(await Promise.all(TABLE_NAMES.map(async (t) => [t, await db.query(`SELECT * FROM ${t}`)] as const)));

/** A database with these rows, on a schema already made. */
async function databaseOf(rows: Rows): Promise<SqlDriver> {
  const { db } = await localRepository();
  const statements: Statement[] = TABLE_NAMES.flatMap((table) => [
    { sql: `DELETE FROM ${table}` },
    ...rows.get(table)!.map((row) => ({
      sql: `INSERT INTO ${table} (${Object.keys(row).join(', ')}) VALUES (${Object.keys(row)
        .map(() => '?')
        .join(', ')})`,
      params: Object.values(row),
    })),
  ]);
  await db.batch(statements);
  return db;
}

/** The common rows with what each device wrote laid on them, in this order: new rows, and only the columns it changed. */
function together(base: Rows, devices: Rows[]): Rows {
  const out = structuredClone(base);
  for (const [table, list] of out) {
    if (TABLES[table].scope === 'local') continue;
    const before = new Map(base.get(table)!.map((r) => [r.id, r]));
    for (const device of devices)
      for (const row of device.get(table)!) {
        const old = before.get(row.id!);
        const held = list.find((r) => r.id === row.id);
        if (!held) list.push({ ...row });
        else for (const [column, value] of Object.entries(row)) if (!old || old[column] !== value) held[column] = value;
      }
  }
  return out;
}

const make = (repo: Repository, kind: YearGoalKind, over: Partial<YearGoalFields>, items = 0) => {
  const { goal } = yearGoalDraftOf({ ...yearGoal(kind, over), tag: null });
  const list = Array.from({ length: items }, (_, i) => ({ id: crypto.randomUUID(), name: `Item ${i + 1}` }));
  return repo.createYearGoal({ goal, tag: 'reading', items: list });
};

type Work = (repo: Repository, goal: YearGoal) => Promise<unknown>;
interface Case {
  what: string;
  goal: (repo: Repository) => Promise<YearGoal>;
  one: Work;
  other: Work;
  /** The day the two are put together; the same one when it isn't said. */
  on?: string;
  /** Its group and the day it was reached, once together; and the days of the events there are. */
  is: [string, string | null];
  events: string[];
}
const add =
  (day: string, amount: number): Work =>
  (repo, { goal }) =>
    repo.addGoalEntry(goal.id, { day, amount });
const abandon: Work = (repo, { goal }) => repo.setYearGoalAbandoned(goal.id, true);
const books = (target: number) => (repo: Repository) => make(repo, 'sum', { name: 'Read', target });
const started = (target: number) => async (repo: Repository) =>
  (await repo.addGoalEntry((await books(target)(repo)).goal.id, { day: '2027-02-01', amount: 1 })).goal;
const course = (repo: Repository) => make(repo, 'average', { target: 8, direction: 'up', last_day: '2027-06-30' });

const CASES: Case[] = [
  {
    what: 'each adds, and only the two together reach the number: nobody marks it',
    goal: books(3),
    one: add('2027-05-01', 2),
    other: add('2027-06-01', 1),
    is: ['reached', '2027-06-01'],
    events: ['2027-06-01'],
  },
  {
    what: 'each reached it on a day of its own: together it was before either',
    goal: started(3),
    one: async (repo, goal) => {
      await add('2027-03-01', 1)(repo, goal);
      await add('2027-05-01', 1)(repo, goal);
    },
    other: async (repo, goal) => {
      await add('2027-04-01', 1)(repo, goal);
      await add('2027-06-01', 1)(repo, goal);
    },
    is: ['reached', '2027-04-01'],
    events: ['2027-04-01'],
  },
  {
    what: 'one takes back what reached it, and the other adds enough',
    goal: async (repo) =>
      (await repo.addGoalEntry((await started(3)(repo)).goal.id, { day: '2027-03-01', amount: 2 })).goal,
    one: async (repo, goal) => repo.deleteGoalEntry(goal.entries.at(-1)!.id, 'remove'),
    other: add('2027-05-01', 2),
    is: ['reached', '2027-05-01'],
    events: ['2027-05-01'],
  },
  {
    what: 'one unticks an item and says the event goes, the other ticks another',
    goal: async (repo) => {
      const made = await make(repo, 'checklist', { name: 'Dishes', target: 2 }, 3);
      await repo.tickGoalItem(made.items[0]!.id, { day: '2027-02-01' });
      return repo.tickGoalItem(made.items[1]!.id, { day: '2027-03-01' });
    },
    one: (repo, goal) => repo.untickGoalItem(goal.items[0]!.id, 'remove'),
    other: (repo, goal) => repo.tickGoalItem(goal.items[2]!.id, { day: '2027-05-01' }),
    is: ['reached', '2027-05-01'],
    events: ['2027-05-01'],
  },
  {
    what: 'both reach it, and one deletes its event on the Timeline: it stays deleted',
    goal: books(1),
    one: async (repo, goal) => {
      await add('2027-05-01', 1)(repo, goal);
      await repo.deleteEvent((await repo.listEvents())[0]!.id);
    },
    other: add('2027-06-01', 1),
    is: ['reached', '2027-05-01'],
    events: [],
  },
  {
    what: 'one turns the switch off, the other reaches it',
    goal: books(1),
    one: async (repo, goal) => {
      const draft = yearGoalDraftOf(goal);
      return repo.editYearGoal(goal.goal.id, { ...draft, goal: { ...draft.goal, on_timeline: 0 } });
    },
    other: add('2027-06-01', 1),
    is: ['reached', '2027-06-01'],
    events: [],
  },
  {
    what: 'one renames it, the other reaches it',
    goal: books(1),
    one: async (repo, goal) => {
      const draft = yearGoalDraftOf(goal);
      return repo.editYearGoal(goal.goal.id, { ...draft, goal: { ...draft.goal, name: 'Read more' } });
    },
    other: add('2027-06-01', 1),
    is: ['reached', '2027-06-01'],
    events: ['2027-06-01'],
  },
  {
    what: 'two values at some point: the first day that got there',
    goal: (repo) => make(repo, 'value', { target: 1470, direction: 'down', counts: 'any', time_format: 'ms' }),
    one: add('2027-06-01', 1460),
    other: add('2027-05-01', 1469),
    is: ['reached', '2027-05-01'],
    events: ['2027-05-01'],
  },
  {
    what: 'finished on one and abandoned on the other: it is reached',
    goal: (repo) => make(repo, 'once', { name: 'Run a marathon' }),
    one: (repo, { goal }) => repo.finishYearGoal(goal.id, { day: '2027-06-01', words: 'I ran a marathon' }),
    other: abandon,
    is: ['reached', '2027-06-01'],
    events: ['2027-06-01'],
  },
  {
    what: 'a sum reached on one and abandoned on the other: it is reached',
    goal: started(3),
    one: add('2027-05-01', 2),
    other: abandon,
    is: ['reached', '2027-05-01'],
    events: ['2027-05-01'],
  },
  {
    what: 'an average written in on one and abandoned on the other: it isn’t judged at its end',
    goal: course,
    one: add('2027-06-01', 9),
    other: abandon,
    on: '2027-07-05',
    is: ['abandoned', TODAY],
    events: [],
  },
  {
    what: 'given more time on one, and what it lacked written late on the other',
    goal: (repo) => make(repo, 'sum', { target: 2, last_day: TODAY }),
    one: async (repo, { goal }) => {
      fakeToday('2027-06-20');
      await repo.giveMoreTime(goal.id, '2027-12-31');
    },
    other: async (repo, { goal }) => {
      fakeToday('2027-06-21');
      await repo.addGoalEntry(goal.id, { day: '2027-06-10', amount: 2 });
    },
    on: '2027-06-22',
    is: ['reached', '2027-06-10'],
    events: ['2027-06-10'],
  },
  {
    what: 'an average whose term ends before they meet: judged with the entries of both',
    goal: course,
    one: add('2027-06-01', 7),
    other: add('2027-06-02', 10),
    on: '2027-07-05',
    is: ['reached', '2027-06-30'],
    events: ['2027-06-30'],
  },
  {
    what: 'an average neither had reached at its end, nor have the two together',
    goal: course,
    one: add('2027-06-01', 7),
    other: add('2027-06-02', 6),
    on: '2027-07-05',
    is: ['out_of_time', '2027-06-30'],
    events: [],
  },
  {
    what: 'an average one device had seen reached at its end, and isn’t with what the other wrote: its event stays, nobody was asked',
    goal: course,
    one: async (repo, goal) => {
      await add('2027-06-01', 9)(repo, goal);
      fakeToday('2027-07-01');
      await beginDay(repo);
    },
    other: add('2027-06-02', 5),
    on: '2027-07-05',
    is: ['out_of_time', '2027-06-30'],
    events: ['2027-06-30'],
  },
];

describe('two devices', () => {
  beforeEach(() => fakeToday(TODAY));

  for (const { what, goal: first, one, other, on, is, events } of CASES)
    test(what, async () => {
      const { repo, db } = await localRepository();
      const goal = await first(repo);
      const base = await rowsOf(db);
      /** What a device has after its work, an hour of its own. */
      const after = async (work: Work, hour: number) => {
        fakeToday(TODAY, hour);
        const device = await databaseOf(base);
        await work(await openLocal(device), goal);
        return rowsOf(device);
      };
      const devices = [await after(one, 13), await after(other, 14)];
      fakeToday(on ?? TODAY, 18);
      for (const order of [devices, [...devices].reverse()]) {
        const met = await databaseOf(together(base, order));
        const opened = await openLocal(met);
        const [now] = (await opened.getYearGoals()).goals;
        const standing = standingOf(now!, on ?? TODAY);
        expect([standing.group, standing.day]).toEqual(is);
        const shown = await opened.listEvents();
        expect(shown.map((e) => e.day)).toEqual(events);
        for (const e of shown) expect([e.goal, e.tags, e.title === '']).toEqual([goal.goal.id, ['reading'], false]);
        expect(await opened.settleYearGoals()).toEqual([]);
        expect(await checkModel(met)).toEqual([]);
      }
    });

  test('deleted on one while the other wrote in it: its event is left as it is, until the goal is restored', async () => {
    const { repo, db } = await localRepository();
    const goal = (await repo.addGoalEntry((await books(2)(repo)).goal.id, { day: '2027-05-01', amount: 2 })).goal;
    const base = await rowsOf(db);
    const after = async (hour: number, work: (repo: Repository) => Promise<unknown>) => {
      fakeToday(TODAY, hour);
      const device = await databaseOf(base);
      await work(await openLocal(device));
      return rowsOf(device);
    };
    const devices = [
      await after(13, (r) => r.deleteYearGoal(goal.goal.id)),
      await after(14, (r) => r.addGoalEntry(goal.goal.id, { day: '2027-04-01', amount: 2 })),
    ];
    // The one that deleted it knows nothing of the entry: its own event is still on 1 May.
    const only = together(base, devices);
    only.set('events', together(base, [devices[0]!]).get('events')!);
    const met = await databaseOf(only);
    const opened = await openLocal(met);
    const days = async () => (await opened.listEvents()).map((e) => e.day);
    expect(await days()).toEqual(['2027-05-01']);
    await opened.restoreYearGoal(goal.goal.id);
    expect(await days()).toEqual(['2027-04-01']);
    expect(await checkModel(met)).toEqual([]);
  });
});
