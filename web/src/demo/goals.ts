// The demo's year goals: made up, and every kind, group and pace among them, whatever the day the demo is made on. Each is
// written day by day through the planners the app uses, so its History and its event on the Timeline are what they would be.
// Days are counted back from the demo's today: 0 is today, and one still to come is below 0.
import { addDays } from '../model/day';
import { newId } from '../model/ids';
import { makeRows } from '../model/rows';
import type { DatabaseInfoRow, Day, TagRow, YearGoalKind } from '../model/types';
import type { YearGoalFields, YearGoalStep } from '../repository/types';
import { planSettle } from '../repository/yearGoalEvents';
import { planSee, planStep } from '../repository/yearGoalWriting';
import { planCreateYearGoal, yearGoalDraftOf, type GoalWrite, type YearGoalWorld } from '../repository/yearGoals';
import { applyTo } from '../repository/writes';
import { evening } from './days';

export interface DemoGoal {
  kind: YearGoalKind;
  name: string;
  /** Its first and last day; no last day, "until I reach it". */
  term: [number, number | null];
  /** The day it was made, when it wasn't its first day. */
  made?: number;
  tag: string;
  fields?: Partial<YearGoalFields>;
  items?: string[];
  /** What was written in it: the day, and what was added, the value or the result. */
  entries?: [number, number, string?][];
  /** The items ticked: the day, and which. */
  ticks?: [number, string, string?][];
  done?: [number, string];
  abandoned?: number;
  /** The last day it was opened; until then, what it had to say waits. */
  seen?: number;
}

export const GOALS: DemoGoal[] = [
  {
    // A sum, going well.
    kind: 'sum',
    name: 'Read 24 books',
    term: [140, -225],
    tag: 'reading',
    fields: { target: 24, unit: 'books', icon: 'book-open', reminders: 'thirds' },
    entries: [133, 121, 110, 96, 84, 70, 61, 47, 33, 20, 6].map((ago) => [ago, 1]),
    seen: 17,
  },
  {
    // Behind, and once some of it was taken back.
    kind: 'sum',
    name: 'Save €3,000',
    term: [139, -226],
    tag: 'money',
    fields: { icon: 'piggy-bank', target: 3000, unit: '€', why: 'Three quiet months, whatever happens.' },
    entries: [
      [125, 250],
      [95, 250],
      [64, 300],
      [41, -150, 'New glasses'],
      [10, 100],
    ],
  },
  {
    // Far behind: more than half of its term is over.
    kind: 'sum',
    name: 'Run 300 km',
    term: [145, -62],
    tag: 'sport',
    fields: { icon: 'person-running', target: 300, unit: 'km' },
    entries: [
      [140, 8],
      [128, 12],
      [101, 10],
    ],
  },
  {
    // A value that counts at the end.
    kind: 'value',
    name: 'Weigh 75 kg',
    term: [120, -180],
    tag: 'body',
    fields: { icon: 'weight', target: 75, start_value: 82, direction: 'down', counts: 'end', unit: 'kg', decimals: 1 },
    entries: [
      [113, 81.4],
      [92, 80.6],
      [71, 79.9],
      [50, 79.7],
      [29, 78.8],
      [8, 78.1],
    ],
  },
  {
    // A value at some point, in a time; its reminder waits.
    kind: 'value',
    name: '5 km under 25 minutes',
    term: [100, -60],
    tag: 'sport',
    fields: {
      icon: 'timer',
      target: 1500,
      start_value: 1710,
      direction: 'down',
      counts: 'any',
      time_format: 'ms',
      reminders: 'half',
    },
    entries: [
      [90, 1690],
      [62, 1625, 'Rain all the way'],
      [34, 1588],
      [5, 1561],
    ],
  },
  {
    // An average, going well.
    kind: 'average',
    name: 'Finish the language course with 8',
    term: [110, -100],
    tag: 'languages',
    fields: { icon: 'languages', target: 8, direction: 'up', decimals: 1, reminders: 'quarters' },
    entries: [
      [96, 8.5],
      [75, 7.4],
      [54, 8.2],
      [26, 8.6],
    ],
    seen: 3,
  },
  {
    // Reached at the end of its term, by itself.
    kind: 'average',
    name: 'Finish the photography course with 7',
    term: [138, 45],
    tag: 'art',
    fields: { target: 7, direction: 'up', decimals: 1 },
    entries: [
      [120, 6.5],
      [98, 7.5],
      [76, 7],
      [52, 8.5],
    ],
    seen: 44,
  },
  {
    // Five of eight, reached, and one more after.
    kind: 'checklist',
    name: 'Cook 5 new dishes',
    term: [130, -235],
    tag: 'food',
    fields: { icon: 'cooking-pot', target: 5 },
    items: ['Paella', 'Ramen', 'Lasagne', 'Moussaka', 'Curry', 'Pad thai', 'Gnocchi', 'Tamales'],
    ticks: [
      [118, 'Paella'],
      [99, 'Ramen', 'Better the second time'],
      [77, 'Lasagne'],
      [58, 'Curry'],
      [40, 'Gnocchi'],
      [14, 'Moussaka'],
    ],
  },
  {
    // Every item, active: more than a card has room for.
    kind: 'checklist',
    name: 'Cook a dish from 12 countries',
    term: [136, -229],
    tag: 'food',
    fields: { icon: 'utensils', why: 'To get out of the same five dinners.' },
    items: [
      'Ethiopia',
      'Georgia',
      'Greece',
      'India',
      'Japan',
      'Lebanon',
      'Mexico',
      'Morocco',
      'Peru',
      'Thailand',
      'Turkey',
      'Vietnam',
    ],
    ticks: [
      [112, 'Greece'],
      [88, 'India'],
      [59, 'Mexico', 'With far too much lime'],
      [31, 'Turkey'],
      [9, 'Japan'],
    ],
  },
  {
    // Every item, and out of time with two to go.
    kind: 'checklist',
    name: 'Paint every room',
    term: [74, 20],
    tag: 'home',
    fields: { icon: 'house' },
    items: ['Kitchen', 'Living room', 'Bedroom', 'Study', 'Hall'],
    ticks: [
      [66, 'Bedroom'],
      [51, 'Living room'],
      [37, 'Kitchen'],
    ],
    seen: 18,
  },
  {
    // Done or not, and done.
    kind: 'once',
    name: 'Run a half marathon',
    term: [105, -90],
    tag: 'sport',
    fields: { icon: 'trophy' },
    done: [25, 'I ran my first half marathon'],
  },
  {
    // Done or not, and not yet; with no last day either.
    kind: 'once',
    name: 'See the northern lights',
    term: [132, null],
    tag: 'nature',
  },
  {
    // Abandoned.
    kind: 'sum',
    name: 'Learn 1,000 words of Italian',
    term: [115, -50],
    tag: 'languages',
    fields: { icon: 'languages', target: 1000, unit: 'words' },
    entries: [
      [105, 40],
      [93, 25],
    ],
    abandoned: 60,
  },
  {
    // With no last day.
    kind: 'sum',
    name: 'Visit 30 countries',
    term: [135, null],
    tag: 'travel',
    fields: { icon: 'plane', target: 30, unit: 'countries' },
    entries: [
      [134, 11, 'The ones before this list'],
      [118, 1, 'Portugal'],
    ],
  },
  {
    // Of several years.
    kind: 'sum',
    name: 'Pay off the car',
    term: [125, -970],
    tag: 'money',
    fields: { icon: 'car', target: 9000, unit: '€', reminders: 'thirds' },
    entries: [120, 90, 60, 30].map((ago) => [ago, 250]),
  },
  {
    // It hasn't started yet.
    kind: 'sum',
    name: 'Swim 40 km',
    term: [-20, -200],
    made: 4,
    tag: 'sport',
    fields: { icon: 'person-swimming', target: 40, unit: 'km', reminders: 'half' },
  },
];

/** What is done with a goal after it is made, in order: each step on its day, and null for the day it was opened. */
function stepsOf(goal: DemoGoal, today: Day, items: readonly { id: string; name: string }[]) {
  const on = (ago: number) => addDays(today, -ago);
  const steps: [Day, YearGoalStep | null][] = [];
  for (const [ago, amount, note] of goal.entries ?? [])
    steps.push([on(ago), { do: 'addEntry', entry: { day: on(ago), amount, note } }]);
  for (const [ago, name, note] of goal.ticks ?? [])
    steps.push([on(ago), { do: 'tick', item: items.find((i) => i.name === name)!.id, done: { day: on(ago), note } }]);
  if (goal.done) steps.push([on(goal.done[0]), { do: 'finish', done: { day: on(goal.done[0]), words: goal.done[1] } }]);
  if (goal.abandoned !== undefined) steps.push([on(goal.abandoned), { do: 'abandon' }]);
  if (goal.seen !== undefined) steps.push([on(goal.seen), null]);
  return steps.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
}

/** The demo's goals, or `count` of them: copies under numbered names ("Read 24 books 2"), for the speed tests. */
function demoGoals(count: number | undefined): DemoGoal[] {
  if (!count) return GOALS;
  return Array.from({ length: count }, (_, i) => {
    const goal = GOALS[i % GOALS.length]!;
    const copy = Math.floor(i / GOALS.length) + 1;
    return copy === 1 ? goal : { ...goal, name: `${goal.name} ${copy}` };
  });
}

/** The day a goal was made, counted back from the demo's today. */
export const madeOn = (goal: DemoGoal): number => goal.made ?? goal.term[0];

/**
 * Every row of the demo's goals, those made in its last `days`, in the order they are written: with their History, the tags
 * no event had used and the events of the reached ones.
 */
export function goalWrites(
  today: Day,
  days: number,
  info: DatabaseInfoRow,
  tags: readonly TagRow[],
  count?: number,
): GoalWrite[] {
  const held = {
    year_goals: [] as YearGoalWorld['goals'][number][],
    goal_entries: [] as YearGoalWorld['entries'][number][],
    goal_items: [] as YearGoalWorld['items'][number][],
    goal_changes: [] as YearGoalWorld['changes'][number][],
    events: [] as YearGoalWorld['events'][number][],
    event_tags: [] as YearGoalWorld['links'][number][],
    tags: [...tags],
  };
  const out: GoalWrite[] = [];
  const write = (writes: readonly GoalWrite[]) => {
    applyTo(held, writes);
    out.push(...writes);
  };
  const { profile_id: profileId, device_id: deviceId } = info;
  /** What a plan reads on the evening of a day. */
  const world = (day: Day): YearGoalWorld => ({
    goals: held.year_goals,
    entries: held.goal_entries,
    items: held.goal_items,
    changes: held.goal_changes,
    requests: [],
    events: held.events,
    links: held.event_tags,
    tags: held.tags,
    today: day,
    now: evening(day),
    profileId,
    deviceId,
  });

  for (const goal of demoGoals(count).filter((g) => madeOn(g) <= days)) {
    const [first, last] = goal.term.map((ago) => (ago === null ? null : addDays(today, -ago)));
    const made = addDays(today, -madeOn(goal));
    const row = makeRows(profileId, evening(made)).yearGoal(goal.kind, goal.name, first!, {
      ...goal.fields,
      last_day: last,
    });
    const items = (goal.items ?? []).map((name) => ({ id: newId(), name }));
    const draft = { ...yearGoalDraftOf({ goal: row, entries: [], items: [], tag: goal.tag }), items };
    const plan = planCreateYearGoal(draft, world(made));
    write(plan.writes);
    const { id } = plan.next.goal;
    for (const [day, step] of stepsOf(goal, today, items))
      write((step ? planStep(id, step, world(day)) : planSee(id, world(day))).writes);
    if (last && last < today) write(planSettle(world(addDays(last, 1))).writes);
  }
  return out;
}
