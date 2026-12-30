// Writing in the year goals (docs/specs/design/goals.md, "Writing in a goal"): what was pressed and is still being written, the
// one box that is open with what it holds and nobody has kept yet, and the goals that were just reached. No DOM: the cards and
// the goal, open, draw this.
//
// Two things, never mixed, as on the Log (log/session.ts):
// - The writes: "+1", a tick, a box's "Done" or "Delete", and the Undo of each. They go one at a time, in the order they were pressed, and
//   the answer of each is in the store before the next one starts, so twenty quick presses are twenty.
// - The open box: of the goal, or of something already written in it. Typing, stepping and picking only change what it shows. "Done" writes it; closing it any other way stores
//   nothing, and says so when there was something to lose, with "Recover".
//
// What a write would do is asked before saving (`yearGoalEffect`): one that takes a goal back under its number while its event is
// on the Timeline asks first whether the event stays. The Undo of what reached it doesn't ask: it leaves all as it was.
//
// Where it writes, and where it says what it did, is its desk's: the page's is desk.ts.
import { goalReading } from '../../data';
import type { Piece } from '../../editor/entries';
import { issueText } from '../../editor/say';
import { daysToWrite, lastValue, writtenWith } from '../../goals/box';
import { live } from '../../goals/defs';
import { standingOf } from '../../goals/groups';
import { progressOf } from '../../goals/progress';
import { waitingFor } from '../../goals/reminders';
import { t } from '../../i18n';
import type { Day } from '../../model/types';
import { askWhich } from '../../parts/ask';
import { isDay } from '../../parts/readDate';
import { MetricRefused } from '../../repository/edit';
import type { EventChoice, Repository, YearGoal, YearGoalEffect, YearGoalStep } from '../../repository/types';
import { named, type Notice } from '../../shell/notice';
import { messageOf } from '../change';
import { itemSaid, lostSaid, progressSaid } from './boxSay';
import type { Celebrations } from './celebrate';

/** What a box holds. Its day is a day or what was typed and isn't one; a number is null while there is none. */
export type Box =
  /** Something added to a sum, or taken away; a value; a result. */
  | { kind: 'amount'; way: 1 | -1; n: number | null; day: string; note: string }
  /** The whole total of a sum with "+1". */
  | { kind: 'total'; n: number | null; day: string; note: string }
  /** "I did it", and what the Timeline will say. */
  | { kind: 'done'; day: string; words: string }
  /** An item of a checklist: when it was done. */
  | { kind: 'item'; day: string; note: string };

/** Whose box it is: a goal's own, or of something written in it: an entry, an item, or with the goal's id its "I did it". */
export interface BoxOf {
  goal: string;
  on: string | null;
}

export interface OpenBox extends BoxOf {
  /** As it opened, and as it is now. */
  first: Box;
  box: Box;
  /** Why it couldn't be saved. */
  problem: string | null;
  saving: boolean;
}

export interface GoalsState {
  open: OpenBox | null;
  /** The presses on "+1" still being written, by goal. */
  taps: Readonly<Record<string, number>>;
  /** The goals reached from their card, which stay there until the user goes elsewhere or another day begins. */
  stays: { day: Day; goals: ReadonlySet<string> };
}

/** Where a session writes: the goals it knows, the Repository, and what to do with each goal once it is written. */
export interface Desk {
  /** The user's day; a made-up one where nothing is stored. */
  today: () => Day;
  find: (id: string) => YearGoal | undefined;
  repository: () => GoalWriter;
  /** The goal has its event on the Timeline. */
  hasEvent: (id: string) => boolean;
  /** Puts a goal as it was just written where `find` looks; `reached`, before or after it. */
  put: (goal: YearGoal, reached: boolean) => Promise<void>;
  /** Says what was done, or why not. */
  say: (words: Piece[], undo?: Notice['undo']) => void;
  /** Brings what a box is of to the screen, for it to be opened again. */
  show: (box: BoxOf) => Promise<void>;
  /** What the user's writing says to whoever celebrates a goal (celebrate.ts); none where nothing is stored. */
  celebrate?: Pick<Celebrations, 'reached' | 'tapped' | 'calm'>;
}

/** What a session asks of the Repository. */
export type GoalWriter = Pick<
  Repository,
  | 'addGoalEntry'
  | 'editGoalEntry'
  | 'deleteGoalEntry'
  | 'restoreGoalEntry'
  | 'setGoalTotal'
  | 'undoGoalTotal'
  | 'tickGoalItem'
  | 'untickGoalItem'
  | 'finishYearGoal'
  | 'unfinishYearGoal'
  | 'seeYearGoal'
  | 'yearGoalEffect'
>;

const NONE: ReadonlySet<string> = new Set();

// ------------------------------------------------------------ what a box starts with, and what it would write

/** An entry of a goal's, or an item of its list, as it is now. */
const entryOf = (goal: YearGoal, id: string) => live(goal.entries).find((e) => e.id === id);
const itemOf = (goal: YearGoal, id: string) => live(goal.items).find((i) => i.id === id);

/** What a box opens with; null for a goal that is written with no box, or not at all, and for what isn't there any more. */
export function startOf(goal: YearGoal, now: Day, on: string | null = null): Box | null {
  const day = daysToWrite(goal.goal, now).max;
  if (on !== null) return startOn(goal, on, day);
  switch (writtenWith(goal, now)) {
    case 'plus':
      return { kind: 'total', n: progressOf(goal).now, day, note: '' };
    case 'add':
    case 'value':
    case 'result':
      return { kind: 'amount', way: 1, n: null, day, note: '' };
    case 'once':
      return { kind: 'done', day, words: goal.goal.name };
    default:
      return null;
  }
}

/** The box of something already written, as it was written; of an item still to do, on the last day it can have been. */
function startOn({ goal, entries, items }: YearGoal, on: string, day: Day): Box | null {
  if (on === goal.id)
    return goal.done_on ? { kind: 'done', day: goal.done_on, words: goal.done_words ?? goal.name } : null;
  const entry = live(entries).find((e) => e.id === on);
  if (entry) {
    const { amount, note } = entry;
    const way = goal.kind === 'sum' && amount < 0 ? -1 : 1;
    return { kind: 'amount', way, n: way * amount, day: entry.day, note };
  }
  const item = live(items).find((i) => i.id === on);
  return item ? { kind: 'item', day: item.done_on ?? day, note: item.note } : null;
}

/** A box with a number in it. */
export type NumberBox = Box & { kind: 'amount' | 'total' };

/** The number a box saves: the one in it, or, for a new value nobody touched, the last one, which shows in it. */
export const numberIn = (goal: YearGoal, box: NumberBox, on: string | null): number | null =>
  box.n ?? (box.kind === 'amount' && on === null && goal.goal.kind === 'value' ? lastValue(goal) : null);

/** What "Done" would write; null while something is missing, and when it would change nothing. */
export function stepIn(goal: YearGoal, box: Box, on: string | null = null): YearGoalStep | null {
  if (!isDay(box.day)) return null;
  const { day } = box;
  if (box.kind === 'done') {
    const words = box.words.trim() === goal.goal.name ? null : box.words.trim() || null;
    const isSame = goal.goal.done_on === day && goal.goal.done_words === words;
    return isSame ? null : { do: 'finish', done: { day, words } };
  }
  const { note } = box;
  if (box.kind === 'item') {
    const item = on === null ? undefined : itemOf(goal, on);
    const isSame = item?.done_on === day && item.note === note.trim();
    return !item || isSame ? null : { do: 'tick', item: item.id, done: { day, note } };
  }
  const n = numberIn(goal, box, on);
  if (n === null) return null;
  if (box.kind === 'total')
    return n === progressOf(goal).now ? null : { do: 'setTotal', total: { total: n, day, note } };
  const entry = { day, amount: box.way * n, note };
  if (on === null) return { do: 'addEntry', entry };
  const was = entryOf(goal, on);
  const isSame = was?.day === day && was.amount === entry.amount && was.note === note.trim();
  return isSame ? null : { do: 'editEntry', id: on, entry };
}

/** What "Delete" in the box of something written would do. */
const removalOf = (box: Box, { goal, on }: BoxOf): YearGoalStep | null =>
  on === null || box.kind === 'item' ? null : on === goal ? { do: 'unfinish' } : { do: 'deleteEntry', id: on };

// ------------------------------------------------------------ what is said

/** What a write says once it is done, and what its Undo says. */
interface Said {
  words: Piece[];
  undone: (goal: YearGoal, today: Day) => Piece[];
}
/** Says what a write did, on the day it is done. */
type Says = (goal: YearGoal, today: Day) => Said;
const progress = (goal: YearGoal, today: Day): string => progressSaid(goal, goalReading(goal, today), today);
const sayProgress: Says = (goal, today) => ({
  words: [{ text: progress(goal, today) }],
  undone: (now, then) => [{ text: t('yearGoals.undone', { said: progress(now, then) }) }],
});
/** An item, or with none a goal that is done or not: done on its day, or still to do. */
const sayDone =
  (item: string | null): Says =>
  (goal, today) => {
    const words = (now: YearGoal, day: Day): Piece[] => {
      const of = item === null ? now.goal : itemOf(now, item);
      if (!of) return [];
      return of.done_on ? itemSaid(of.name, of.done_on, day) : named('yearGoals.toDoAgain', of.name);
    };
    return { words: words(goal, today), undone: words };
  };

/** Why something couldn't be written: every problem it has, or what went wrong. */
const whyNot = (e: unknown): string =>
  e instanceof MetricRefused
    ? [...new Set(e.issues.map(issueText))].join(' ')
    : t('common.notSaved', { message: messageOf(e) });

/** Whether the event of a goal that stops being reached stays on the Timeline; null when nothing is to be saved. */
async function askEvent({ goal }: YearGoal): Promise<EventChoice | null> {
  const way = await askWhich({
    title: t('yearGoals.event.title'),
    text: t('yearGoals.event.text', { name: goal.name }),
    names: [goal.name],
    ways: [t('yearGoals.event.keep'), t('yearGoals.event.remove')],
  });
  return way === null ? null : way === 0 ? 'keep' : 'remove';
}

// ------------------------------------------------------------ what the Repository does

/** Takes back what a step did. `event`: what becomes of the goal's event, if it stops being reached. */
type Back = (event: EventChoice) => Promise<YearGoal>;

/** Writes a step: the goal as it is then, and what takes it back; null when it changed nothing. */
async function carryOut(
  repo: GoalWriter,
  goal: YearGoal,
  step: YearGoalStep,
  event?: EventChoice,
): Promise<{ goal: YearGoal; back: Back | null }> {
  const { id, done_on, done_words } = goal.goal;
  switch (step.do) {
    case 'addEntry': {
      const added = await repo.addGoalEntry(id, step.entry, event);
      return { goal: added.goal, back: (e) => repo.deleteGoalEntry(added.entry, e) };
    }
    case 'setTotal': {
      const { goal: now, undo } = await repo.setGoalTotal(id, step.total, event);
      return { goal: now, back: undo && ((e) => repo.undoGoalTotal(undo, e)) };
    }
    case 'editEntry': {
      const was = entryOf(goal, step.id);
      if (!was) throw new Error('no such entry');
      const { day, amount, note } = was;
      return {
        goal: await repo.editGoalEntry(step.id, step.entry, event),
        back: (e) => repo.editGoalEntry(step.id, { day, amount, note }, e),
      };
    }
    case 'deleteEntry':
      return { goal: await repo.deleteGoalEntry(step.id, event), back: (e) => repo.restoreGoalEntry(step.id, e) };
    case 'tick':
    case 'untick': {
      const was = itemOf(goal, step.item);
      const day = was?.done_on;
      return {
        goal:
          step.do === 'tick'
            ? await repo.tickGoalItem(step.item, step.done)
            : await repo.untickGoalItem(step.item, event),
        back: (e) => (day ? repo.tickGoalItem(step.item, { day, note: was.note }) : repo.untickGoalItem(step.item, e)),
      };
    }
    case 'finish':
      return {
        goal: await repo.finishYearGoal(id, step.done),
        back: (e) =>
          done_on ? repo.finishYearGoal(id, { day: done_on, words: done_words }) : repo.unfinishYearGoal(id, e),
      };
    case 'unfinish':
      return {
        goal: await repo.unfinishYearGoal(id, event),
        back: () => repo.finishYearGoal(id, { day: done_on!, words: done_words }),
      };
    default:
      throw new Error('no such write');
  }
}

// ------------------------------------------------------------ the session

export type GoalsSession = ReturnType<typeof goalsSession>;

export function goalsSession(desk: Desk) {
  const { today } = desk;
  let state: GoalsState = { open: null, taps: {}, stays: { day: '', goals: NONE } };
  const listeners = new Set<() => void>();
  function update(change: Partial<GoalsState>) {
    state = { ...state, ...change };
    for (const listener of listeners) listener();
  }

  /** The goals that stay where they were, though they are reached. */
  const staying = (): ReadonlySet<string> => (state.stays.day === today() ? state.stays.goals : NONE);

  // -------------------------------------------------- the writes
  /** The last of the writes: the next one starts when it ends. */
  let last: Promise<unknown> = Promise.resolve();
  let waiting = 0;

  /** Does something against the repository, once all that was asked before it is done. */
  function inTurn<T>(job: () => Promise<T>): Promise<T> {
    waiting++;
    const mine = last.then(job);
    last = mine
      .catch(() => {}) // whoever asked for it says why
      .then(() => waiting--);
    return mine;
  }

  /** A goal as it was just written, in its place. One reached from its card stays there. */
  async function put(goal: YearGoal) {
    const { id } = goal.goal;
    const was = desk.find(id);
    const [before, after] = [was ? standingOf(was, today()).group : null, standingOf(goal, today()).group];
    if (before === 'active' && after === 'reached')
      update({ stays: { day: today(), goals: new Set([...staying(), id]) } });
    await desk.put(goal, before === 'reached' || after === 'reached');
  }

  const isReached = (goal: YearGoal) => standingOf(goal, today()).group === 'reached';

  /** Writes a step and says what it did, with its Undo, and celebrates what it reached. Called in its turn. */
  async function write(goalId: string, step: YearGoalStep, said: Says, event?: EventChoice, byTap = false) {
    const goal = desk.find(goalId);
    if (!goal) throw new Error('no such goal');
    const hadEvent = desk.hasEvent(goalId);
    const wasReached = isReached(goal);
    const { goal: written, back } = await carryOut(desk.repository(), goal, step, event);
    await put(written);
    const { words, undone } = said(written, today());
    const undo = async () => {
      desk.celebrate?.calm(goalId);
      try {
        const now = await inTurn(async () => {
          const taken = await back!(hadEvent ? 'keep' : 'remove');
          await put(taken);
          return taken;
        });
        desk.say(undone(now, today()));
      } catch (e) {
        failed(e);
      }
    };
    desk.say(words, back && { label: t('yearGoals.undoLabel', { name: goal.goal.name }), run: undo });
    if (!wasReached && isReached(written)) desk.celebrate?.reached(goalId, { byTap });
  }

  /** Says that something couldn't be written, with a way to try again. */
  function failed(e: unknown, again?: { goal: string; run: () => Promise<void> }) {
    const name = again && desk.find(again.goal)?.goal.name;
    desk.say(
      [{ text: whyNot(e) }],
      again && { word: t('log.retry'), label: t('yearGoals.retryLabel', { name }), run: again.run },
    );
  }

  // -------------------------------------------------- one press
  let tapping = false;

  /** One more, today, written after everything pressed before it. */
  function plusOne(goal: string) {
    update({ taps: { ...state.taps, [goal]: (state.taps[goal] ?? 0) + 1 } });
    desk.celebrate?.tapped();
    void writeTaps();
  }

  async function writeTaps(): Promise<void> {
    if (tapping) return;
    tapping = true;
    try {
      for (let goal; (goal = Object.keys(state.taps)[0]) !== undefined;) {
        const id = goal;
        const step: YearGoalStep = { do: 'addEntry', entry: { day: today(), amount: 1 } };
        await inTurn(() => write(id, step, sayProgress, undefined, true));
        desk.celebrate?.tapped();
        const { [id]: left = 1, ...others } = state.taps;
        update({ taps: left > 1 ? { ...others, [id]: left - 1 } : others });
      }
    } catch (e) {
      // None of those still waiting is written: "Retry" brings back every one.
      const lost = Object.entries(state.taps);
      update({ taps: {} });
      const run = async () => {
        const taps = { ...state.taps };
        for (const [goal, n] of lost) taps[goal] = (taps[goal] ?? 0) + n;
        update({ taps });
        await writeTaps();
      };
      failed(e, { goal: lost[0]![0], run });
    } finally {
      tapping = false;
    }
  }

  const ticking = new Set<string>();

  /** One press on an item: done today, or still to do. A second one before it is written does nothing. */
  async function pressItem(goal: string, item: string, isDone: boolean) {
    if (ticking.has(item)) return;
    ticking.add(item);
    try {
      const said = sayDone(item);
      if (isDone) await inTurn(() => write(goal, { do: 'tick', item, done: { day: today() } }, said));
      else await inTurn(() => asking(goal, { do: 'untick', item }, said));
    } catch (e) {
      failed(e, { goal, run: () => pressItem(goal, item, isDone) });
    } finally {
      ticking.delete(item);
    }
  }
  const tickItem = (goal: string, item: string) => pressItem(goal, item, true);
  const untickItem = (goal: string, item: string) => pressItem(goal, item, false);

  /**
   * The goal was opened, which is what checks it. What fails here is asked for again the next time. One that waited because its
   * term ended with it reached is celebrated now: nobody had seen it yet, and once it is checked nothing says so any more.
   */
  function see(id: string) {
    const goal = desk.find(id);
    const waits = goal && waitingFor(goal, today());
    if (!waits) return;
    if (waits.why === 'ended' && isReached(goal)) desk.celebrate?.reached(id, { byTap: false });
    void inTurn(async () => put(await desk.repository().seeYearGoal(id))).catch(() => {});
  }

  // -------------------------------------------------- the box
  /** Opens a box, closing the one that was open; with what it held, still not stored ("Recover"). */
  function openBox(id: string, on: string | null = null, held?: Box) {
    closeBox();
    const goal = desk.find(id);
    const first = goal && startOf(goal, today(), on);
    if (first) update({ open: { goal: id, on, first, box: held ?? first, problem: null, saving: false } });
  }

  /** Changes how the open box is. */
  const mark = (change: Partial<OpenBox>) => {
    if (state.open) update({ open: { ...state.open, ...change } });
  };
  /** The open box shows something else: nothing is stored. */
  const changeBox = (box: Box) => mark({ box, problem: null });

  /** What closing the open box would lose, in words; null with nothing. */
  function toLose(): { goal: YearGoal; on: string | null; box: Box; said: string } | null {
    const { open } = state;
    const goal = open && !open.saving ? desk.find(open.goal) : undefined;
    const said = open && goal ? lostSaid(goal, open.first, open.box) : null;
    return said === null ? null : { goal: goal!, on: open!.on, box: open!.box, said };
  }

  /** Closes the open box and stores nothing. What it held can be brought back. */
  function closeBox() {
    if (!state.open) return;
    const lost = toLose();
    update({ open: null });
    if (!lost) return;
    const { goal, on, box, said } = lost;
    const { id, name } = goal.goal;
    desk.say(named('log.notKept', name, { answer: said }), {
      word: t('log.recover'),
      label: t('log.recoverLabel', { answer: said, name }),
      run: () => recover({ goal: id, on }, box, said),
    });
  }

  /** Back to the goals, with the box open and what it held in it, as it was left. */
  async function recover({ goal: id, on }: BoxOf, box: Box, said: string): Promise<void> {
    const goal = desk.find(id);
    if (!goal || startOf(goal, today(), on)?.kind !== box.kind)
      return desk.say(named('yearGoals.cantRecover', goal?.goal.name ?? '', { answer: said }));
    await desk.show({ goal: id, on });
    openBox(id, on, box);
  }

  /** What a step would do to its goal; or why it would be refused. */
  async function effectOf(goal: string, step: YearGoalStep): Promise<YearGoalEffect | { refused: string }> {
    try {
      return await desk.repository().yearGoalEffect(goal, step);
    } catch (e) {
      return { refused: whyNot(e) };
    }
  }

  /** Writes a step that may take its goal back, once the user says what becomes of its event. False: nothing was saved. */
  async function asking(id: string, step: YearGoalStep, said: Says): Promise<boolean> {
    const { asksEvent } = await desk.repository().yearGoalEffect(id, step);
    const event = asksEvent ? await askEvent(desk.find(id)!) : undefined;
    if (event === null) return false;
    await write(id, step, said, event);
    return true;
  }

  /** "Done": what the box holds is written, and it closes. What is missing or refused is said in it, and it stays. */
  async function saveBox(): Promise<void> {
    const { open } = state;
    const goal = open && desk.find(open.goal);
    if (!open || !goal || open.saving) return;
    const { box, on } = open;
    const step = stepIn(goal, box, on);
    if (step) return carryOutBox(open, goal, step);
    const isNumber = box.kind === 'amount' || box.kind === 'total';
    if (isNumber && numberIn(goal, box, on) === null) mark({ problem: t('yearGoals.writeNumber') });
    else if (isDay(box.day)) closeBox(); // nothing in it is new
  }

  /** "Delete", in the box of something already written. */
  async function removeInBox(): Promise<void> {
    const { open } = state;
    const goal = open && desk.find(open.goal);
    const step = open && removalOf(open.box, open);
    if (goal && step && !open.saving) await carryOutBox(open, goal, step);
  }

  async function carryOutBox({ box, on }: OpenBox, { goal }: YearGoal, step: YearGoalStep): Promise<void> {
    mark({ saving: true, problem: null });
    const isOpen = () => state.open?.box === box;
    const said = box.kind === 'item' ? sayDone(on) : box.kind === 'done' ? sayDone(null) : sayProgress;
    try {
      const saved = await inTurn(() => asking(goal.id, step, said));
      if (!isOpen()) return;
      if (saved) update({ open: null });
      else mark({ saving: false });
    } catch (e) {
      if (isOpen()) mark({ saving: false, problem: whyNot(e) });
      else failed(e);
    }
  }

  return {
    /** Be told after every change; returns how to stop (useSyncExternalStore's subscribe). */
    subscribe: (listener: () => void): (() => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    get: (): GoalsState => state,
    staying,
    plusOne,
    tickItem,
    untickItem,
    see,
    openBox,
    changeBox,
    closeBox,
    saveBox,
    removeInBox,
    effectOf,
    /** Once all that was pressed is written. */
    settled: () => last,
    /** Something is being written, or the open box holds something that isn't stored: leaving the page asks first. */
    isUnsaved: (): boolean => waiting > 0 || toLose() !== null,
    /** The user went to the other side or to another section: the box closes, and what was just reached goes to its group. */
    leave: () => {
      closeBox();
      if (state.stays.goals.size) update({ stays: { day: '', goals: NONE } });
    },
  };
}
