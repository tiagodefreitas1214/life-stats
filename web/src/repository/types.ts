// The only way the page reaches its data (ADR 0002). LocalRepository keeps it in the page's own SQLite database
// (ADR 0012, 0013, 0015); MemoryRepository is the fake for tests, and contract.test.ts holds the tests both pass.
import type { MetricDef } from '../metrics/defs';
import type { LoggedTap, LoggedValue } from '../metrics/reading';
import type { YearGoalDef } from '../goals/defs';
import type { Effect } from '../goals/reading';
import type { TakenBack } from '../goals/total';
import type { CategoryDraft, NewCategory } from './categories';
import type { ListDef, ListDraft } from './lists';
import type { TagDraft } from './tags';
import type {
  CategoryRow,
  Day,
  EventKind,
  Instant,
  MetricChangeRow,
  MetricGoalRow,
  MetricPauseRow,
  MetricRow,
  MetricVersionRow,
  Origin,
  TagRow,
  YearGoalReminders,
  YearGoalRow,
} from '../model/types';

/** What describes the metrics, read at once. */
export interface Definitions {
  /** The live categories in their order, archived ones too (`archived_at`), "Other" among them where it was put. */
  categories: CategoryRow[];
  /** The live tags that have a row: the user's own, and the built-in ones used at least once (model/tags.ts). */
  tags: TagRow[];
  /** Every live metric, active and archived (its `metric.state`), in their order, each with every row it ever had. */
  metrics: MetricDef[];
  /** The deleted metrics, the latest first: kept, with every value, until restored or erased. */
  deleted: DeletedMetric[];
  /** The deleted categories, the latest first, each with the metrics deleted with it (among `deleted`). */
  deletedCategories: DeletedCategory[];
  /** The live lists in their order, each with its live metrics (archived ones too) in their order (step 5.9c). */
  lists: ListDef[];
  /** The user's settings as stored, JSON parsed (the day start, the event markers…). */
  settings: Record<string, unknown>;
}

/** A deleted metric: restorable with every value until it is erased. Deleted with its category: `def.metric.deleted_with`. */
export interface DeletedMetric {
  def: MetricDef;
  deletedAt: Instant;
  /** When its erase is due: deleting asks for it (ADR 0019); null only for a row from elsewhere that never did. */
  eraseDueAt: Instant | null;
}

/** A deleted category: restorable, with exactly the metrics deleted with it, until it is erased. */
export interface DeletedCategory {
  category: CategoryRow;
  deletedAt: Instant;
  eraseDueAt: Instant | null;
  /** The ids of the metrics deleted with it and not restored since, in their order. */
  metrics: string[];
}

/** What deleting a metric or a category takes with it (step 5.9b), for the first question. */
export interface DeleteSummary {
  /** The metrics that go: 1 for a metric; every live one in a category, archived ones too. */
  metrics: number;
  /** Their names, in their order. */
  names: string[];
  /** Their live values, +1 taps, and the days those are on. */
  values: number;
  taps: number;
  days: number;
  /** The live lists that name one of them, and the live chains with one of them at either end. */
  lists: number;
  chains: number;
  /** Nothing ever logged for any of them, deleted values and taps included: deleted at once, with Undo, no name typed. */
  nothingLogged: boolean;
}

/** What one day holds, as stored: live rows only. The times are local, to the second ('2026-12-07T10:15:00'). */
export interface LoggedDay {
  day: Day;
  /** Metric id → its typed value (a level by its id). */
  values: Record<string, LoggedValue>;
  /** Metric id → its +1 taps and hand corrections, summed by version. */
  taps: Record<string, LoggedTap[]>;
  createdAt?: string;
  updatedAt?: string;
}

/**
 * A value to save for one metric: a number (a yes/no's 1 or 0), a level by its id, or null to clear what the day
 * holds for it. A +1 metric's number is the day's total: taking back its newest taps when that leaves it, and otherwise
 * a hand correction of the difference.
 */
export type Answer = { value: number } | { level: string } | null;

/** What a "Clear" took back: every row deleted at that instant. Its Undo hands it back to the repository. */
export interface Cleared {
  day: Day;
  metric: string;
  at: Instant;
}

/** A timeline event. Its id is text: a UUID in the data model (ADR 0013). */
export interface TimelineEvent {
  id: string;
  day: string;
  title: string;
  text: string;
  /** Its tags in their order: a built-in one's key, or the id of one of the user's own (`tagKey`). */
  tags: string[];
  /** 'note', one the user wrote; 'goal_reached', the one of a year goal, which the page says in its language. */
  kind: EventKind;
  /** The year goal it is of; null for any other event, and once that goal is erased. */
  goal: string | null;
  createdAt?: string;
  updatedAt?: string;
}

/** What the page sends to create or change an event. */
export interface EventDraft {
  day: string;
  title: string;
  text: string;
  tags: string[];
}

/**
 * A value left blank on purpose, so it is no longer to fill in: one metric's, or, with `metric` null, the whole
 * day's (step 5.11b), which every metric with nothing logged that day reads as skipped. A logged value always wins.
 */
export interface Skip {
  day: string;
  metric: string | null;
}

/** The saved look and layout: setting key → chosen value (settings/options.ts). */
export type Settings = Record<string, string>;

/** What the user sets of a metric itself: the same on every day. */
export type MetricFields = Pick<
  MetricRow,
  'name' | 'short_name' | 'icon' | 'color' | 'hint' | 'category_id' | 'priority' | 'better' | 'summary' | 'in_records'
> &
  /**
   * The template it came from, and whether its name and description still show the template's words in the page's
   * language (step 5.13a, ADR 0018). Left out of an edit, they stay as they are; of a create, none.
   */
  Partial<Pick<MetricRow, 'template_key' | 'name_from_template' | 'hint_from_template'>>;

/** How a metric is answered: a version's own columns. */
export type AnswerFields = Pick<
  MetricVersionRow,
  | 'type'
  | 'input'
  | 'increment'
  | 'unit'
  | 'min'
  | 'max'
  | 'step'
  | 'decimals'
  | 'min_label'
  | 'max_label'
  | 'yes_label'
  | 'no_label'
  | 'time_format'
  | 'log_control'
  | 'required'
  | 'when_blank'
  | 'empty_value'
>;

/** A goal row's own columns. */
export type GoalFields = Pick<
  MetricGoalRow,
  | 'measure'
  | 'direction'
  | 'target'
  | 'target_high'
  | 'ideal'
  | 'period'
  | 'days_count'
  | 'days_limit'
  | 'weekdays'
  | 'every_days'
  | 'strict'
>;

/**
 * A goal as the editor sends it. A levels goal names its level by id (`target_level`, and `ideal_level` when it
 * doesn't count days): the planner writes that level's score, whatever the ranking. Its numbers are on the draft's
 * own answer: a rating's on the range the draft says.
 */
export interface GoalDraft extends GoalFields {
  target_level: string | null;
  ideal_level: string | null;
}

/** A level as the editor sends it: a new one carries an id the editor made (newId). */
export interface LevelDraft {
  id: string;
  name: string;
  hint: string | null;
  color: string | null;
  /** Not offered any more: days that used it keep it. */
  retired: boolean;
  /**
   * A template's level ('none', 'low'…, step 5.13a): its name shows the template's words in the page's language. Left
   * out of an edit, the level keeps the key it has.
   */
  key?: string | null;
}

/** A metric as it should be: the editor sends the whole of it, and the planner works out the rows that change. */
export interface MetricDraft {
  metric: MetricFields;
  /** The first day: its first version starts on it. */
  firstDay: Day;
  answer: AnswerFields;
  /** Every level, in the order on screen, retired ones included. */
  levels: LevelDraft[];
  goal: GoalDraft | null;
  /**
   * A category made on screen 4 with this metric (its id is the draft's `category_id`): written in the same
   * transaction, so cancelling leaves no empty category behind.
   */
  newCategory?: NewCategory;
  /**
   * The metric it comes after ("After Coffee: Journal", step 5.12), or null for none. Left out of an edit, the cue
   * stays as it is.
   */
  after?: string | null;
}

/** What an edit of a metric needs to know besides the draft. */
export interface EditChoices {
  /** The day a change that starts a new version or a new goal applies from: today, unless the user picks a day. */
  from: Day;
  /** Asked when the unit's text changes: the same unit written differently, or a unit of another size. */
  unit?: 'spelling' | 'size';
  /**
   * Asked when levels are put in another order after something was logged: only their order on screen, or their
   * ranking too, for all days. With nothing logged the ranking follows the screen.
   */
  levelOrder?: 'screen' | 'ranking';
  /**
   * Where the goal applies from: `from` (the default), or since the start of the measurement in force on `from`
   * (the first day, unless the type or the unit's size changed since). Since the start, the draft's goal replaces
   * every goal row of that stretch; a rating's is written again on each of its ranges.
   */
  goalFrom?: 'from' | 'start';
}

/** What one entry of a metric's history says changed, field by field ('name', 'unit', 'goal', 'levels'…). */
export interface FieldChange {
  field: string;
  before: unknown;
  after: unknown;
}

export type ChangeKind =
  | 'create'
  | 'edit'
  | 'undo'
  | 'archive'
  | 'unarchive'
  | 'delete'
  | 'restore'
  /** A pause added, or one made longer (step 5.11a). */
  | 'pause'
  /** A pause ended or taken back. */
  | 'resume';

/** Which metrics a pause or a resume is for: one, the active ones of a category, or every active one. */
export type PauseScope = { metric: string } | { category: string } | { everything: true };

/** One pause row a pause, a resume or its undo wrote, as it was before: null when it inserted it. */
export interface PauseRowBefore {
  id: string;
  metric: string;
  before: Pick<MetricPauseRow, 'to_day' | 'deleted_at'> | null;
}

/** What a pause, a resume or its undo did: the message says it, and its Undo hands it back. */
export interface PauseResult {
  /** The metrics it changed, each with a History entry. */
  changed: string[];
  /** The metrics in scope it left as they were: already paused then (a pause), or not paused today (a resume). */
  already: string[];
  rows: PauseRowBefore[];
}

/** One entry of a metric's history. */
export interface MetricChange {
  id: string;
  at: Instant;
  kind: ChangeKind;
  /** The day its dated parts apply from. */
  from: Day | null;
  fields: FieldChange[];
  /** The change an undo took back. */
  undoes: string | null;
  /** The undo that took this one back, while it stands. */
  undoneBy: string | null;
}

/**
 * What the editor needs, besides the definitions, to plan an edit or an undo of a metric as the repository will
 * (repository/edit.ts, undo.ts): its history rows, which say which change set each field, and whether anything is
 * logged for it.
 */
export interface EditContext {
  history: MetricChangeRow[];
  hasValues: boolean;
}

/** What the user sets of a year goal. Its kind, which way is good, when a value counts and its time never change. */
export type YearGoalFields = Pick<
  YearGoalRow,
  | 'kind'
  | 'direction'
  | 'counts'
  | 'time_format'
  | 'name'
  | 'why'
  | 'icon'
  | 'color'
  | 'first_day'
  | 'last_day'
  | 'target'
  | 'start_value'
  | 'unit'
  | 'decimals'
  | 'reminders'
  | 'on_timeline'
>;

/** A year goal as it should be: the page sends the whole of it, and the planner works out the rows that change. */
export interface YearGoalDraft {
  goal: YearGoalFields;
  /** Its tag, named as an event names one: a built-in one's key, or the id of one of the user's own. */
  tag: string | null;
  /** A checklist's items, in any order; a new one carries an id the page made (newId). None for the other kinds. */
  items: { id: string; name: string }[];
}

/**
 * A year goal as the page has it: its live rows, the entries by when each was done, and the items in no order that means
 * anything (goals/order.ts gives them the page's). What it says is in goals/reading.ts.
 */
export interface YearGoal extends YearGoalDef {
  tag: string | null;
}

export interface YearGoals {
  /** Every live goal, the first made first. goals/groups.ts puts them in their groups and in order. */
  goals: YearGoal[];
  /** The deleted ones, the latest first, until they are restored or erased. */
  deleted: DeletedYearGoal[];
}

export interface DeletedYearGoal {
  goal: YearGoal;
  deletedAt: Instant;
  /** When it is erased for good. */
  eraseDueAt: Instant | null;
}

/** What was done for a goal, on the day it was done: what was added, a value or a result. */
export interface GoalEntryDraft {
  day: Day;
  amount: number;
  note?: string;
}

/** An item ticked, on the day it was done. */
export interface GoalTick {
  day: Day;
  note?: string;
}

/** "I did it", on a day; the words, if any, are what its event on the Timeline says. */
export interface GoalDone {
  day: Day;
  words?: string | null;
}

/** A new total for a sum: more is one entry of what is missing, on `day`; less takes back what was written last. */
export interface GoalTotal {
  total: number;
  day: Day;
  note?: string;
}

/** What a new total did, for its Undo: the entry it added, or the ones it took back and the one it left smaller. */
export interface TotalUndo {
  goalId: string;
  added: string | null;
  gone: string[];
  smaller: { id: string; from: number; to: number } | null;
}

/** The term of a goal done again, and what the user changes of it. */
export interface YearGoalAgain {
  first_day: Day;
  last_day: Day | null;
  /** The number to reach; the same one when left out. */
  target?: number | null;
  /** Where a value starts; the last one written when left out, which is refused if that is already past the number. */
  start_value?: number | null;
  /** More decimals, for a number that needs them; as many as it had when left out. */
  decimals?: number | null;
  /** When it asks to be checked; as often as before when left out, and never without a last day. */
  reminders?: YearGoalReminders;
}

/** Something to do with a year goal: what `yearGoalEffect` works out before it is saved. */
export type YearGoalStep =
  | { do: 'addEntry'; entry: GoalEntryDraft }
  | { do: 'editEntry'; id: string; entry: GoalEntryDraft }
  | { do: 'deleteEntry' | 'restoreEntry'; id: string }
  | { do: 'setTotal'; total: GoalTotal }
  | { do: 'undoTotal'; undo: TotalUndo }
  | { do: 'tick'; item: string; done: GoalTick }
  | { do: 'untick'; item: string }
  | { do: 'finish'; done: GoalDone }
  | { do: 'unfinish' }
  | { do: 'edit'; draft: YearGoalDraft }
  | { do: 'moreTime'; last_day: Day }
  | { do: 'abandon' | 'takeUp' | 'delete' | 'restore' }
  | { do: 'undo'; change: string };

/** Whether the event of a goal that stops being reached stays on the Timeline: the user's to say, before saving. */
export type EventChoice = 'keep' | 'remove';

/** What a step would do to a goal. */
export interface YearGoalEffect extends Effect {
  /** It stops being reached and its event is on the Timeline: saving it needs an `EventChoice`. */
  asksEvent: boolean;
  /** What a lower total takes back; null for any other step. */
  takes: TakenBack | null;
}

export type YearGoalChangeKind =
  'create' | 'edit' | 'undo' | 'more_time' | 'abandon' | 'take_up' | 'delete' | 'restore';

/** One entry of a year goal's History. The field 'tag' holds tags as an event names them; 'items', names in no order. */
export interface YearGoalChange {
  id: string;
  at: Instant;
  kind: YearGoalChangeKind;
  fields: FieldChange[];
  /** The change an undo took back. */
  undoes: string | null;
  /** The undo that took this one back, while it stands. */
  undoneBy: string | null;
}

export interface Repository {
  getDefinitions(): Promise<Definitions>;
  /**
   * Whose data this is (step 5.13b): 'new' with nothing in it yet (the page shows the welcome screen), 'demo', or the
   * user's. The first metric or event created on a 'new' database makes it 'user', in the same transaction.
   */
  getOrigin(): Promise<Origin>;

  /**
   * Every setting, at its default when none is stored. `logList`, the Log's list (step 5.9c), is 'all' or a live
   * list's id: one stored for a list since deleted reads as 'all'.
   */
  getSettings(): Promise<Settings>;
  /** Change some settings; answers with all of them as saved. `logList` takes 'all' or a live list's id. */
  saveSettings(changes: Settings): Promise<Settings>;

  /** Logged days, oldest first, optionally only from/to (inclusive, 'YYYY-MM-DD'). */
  getLog(range?: { from?: string; to?: string }): Promise<LoggedDay[]>;
  /**
   * Save the answers of one day, in one transaction: only the metrics named change, so a value not touched keeps
   * its own version, and no default is ever stored. A new or changed value is checked against, and stored under,
   * the version in force on its day. Answers with the day as stored, or null when it holds nothing.
   */
  saveValues(day: string, answers: Record<string, Answer>): Promise<LoggedDay | null>;
  /**
   * One +1 for a +1 metric on `day`: a row of its step, under the version in force that day, so taps add up and none
   * overwrites another. Refused when the day's total would go over the metric's highest value. Answers with the day
   * as stored.
   */
  tap(day: string, metricId: string): Promise<LoggedDay>;
  /**
   * Take back all that `day` holds for a metric (a soft delete). Answers with the day as stored, null when it holds
   * nothing, and with what `undoClear` needs to bring back exactly those rows (null when there was nothing to clear).
   */
  clearValue(day: string, metricId: string): Promise<{ saved: LoggedDay | null; cleared: Cleared | null }>;
  /**
   * The Undo of a clear: its rows come back as they were, a tap with its time and a value with its own version. Refused
   * once the metric has another answer that day. Answers with the day as stored.
   */
  undoClear(cleared: Cleared): Promise<LoggedDay>;
  /**
   * Delete a day as the Log shows it: the values and +1 taps of the metrics still in use. An archived or deleted
   * metric's values that day stay, so restoring it brings every one of them back.
   */
  deleteDay(day: string): Promise<void>;

  /**
   * The days on which something was logged that same day, oldest first: what the logging streak counts (ADR 0021).
   * `saveValues`, `tap`, `clearValue`, `undoClear` and `deleteDay` keep it, in their own transaction and only for the
   * user's today: the first thing logged adds the day, and taking everything back that same day removes it. Filling in or deleting a
   * past day changes nothing here.
   */
  getSameDayLogs(): Promise<Day[]>;

  /** Timeline events, by day, then in the order they were added. */
  listEvents(): Promise<TimelineEvent[]>;
  createEvent(draft: EventDraft): Promise<TimelineEvent>;
  updateEvent(id: string, draft: EventDraft): Promise<TimelineEvent>;
  /**
   * Its row stays, marked deleted, and `restoreEvent` brings it back as it was; one that isn't deleted stays as it is. A year
   * goal's turns the goal's switch off, so it doesn't come back by itself, and restoring it turns it on.
   */
  deleteEvent(id: string): Promise<void>;
  restoreEvent(id: string): Promise<TimelineEvent>;

  /**
   * Tags of the user's own, for events and year goals. A tag needs a name no other has, accents and capitals aside, in
   * either language of a built-in one (TagRefused); the built-in ones can't be changed.
   */
  createTag(draft: TagDraft): Promise<TagRow>;
  editTag(id: string, draft: TagDraft): Promise<TagRow>;
  /** Takes it off its events and goals, and deletes none of them. */
  deleteTag(id: string): Promise<void>;
  /** The Undo of a delete: back on every event and goal that had it. Refused once another tag has its name. */
  restoreTag(id: string): Promise<TagRow>;

  // Year goals (docs/specs/year-goals.md). Each change is one transaction, with its entry in the goal's own History, and one
  // that breaks a rule is refused with every problem at its field (YearGoalRefused).

  getYearGoals(): Promise<YearGoals>;
  /** A new goal with its items. The first one of a 'new' database makes it the user's. */
  createYearGoal(draft: YearGoalDraft): Promise<YearGoal>;
  /** A goal as the draft says, items included: only what changed is written, and nothing when nothing did. */
  editYearGoal(id: string, draft: YearGoalDraft): Promise<YearGoal>;
  /** A goal's History, newest first. What is written in it isn't there. */
  getYearGoalHistory(id: string): Promise<YearGoalChange[]>;
  /** Take a change back, as a change of its own; null when it was making the goal, which deletes it. */
  undoYearGoalChange(changeId: string): Promise<YearGoal | null>;

  // Writing in a goal. What was done has its own day, in the goal's term and not after today; an abandoned goal takes none.
  // The event of a goal that is reached is written with what made it reached. What takes one back under its number needs
  // `event`, whether the event stays, and is refused without it (`yearGoalEffect` says before saving: `asksEvent`).

  /** Something done: added, a value, a result. Answers with the entry's id too, for its Undo (`deleteGoalEntry`). */
  addGoalEntry(goalId: string, entry: GoalEntryDraft, event?: EventChoice): Promise<{ goal: YearGoal; entry: string }>;
  editGoalEntry(entryId: string, entry: GoalEntryDraft, event?: EventChoice): Promise<YearGoal>;
  deleteGoalEntry(entryId: string, event?: EventChoice): Promise<YearGoal>;
  /** The Undo of a delete, as long as its day is still in the term. */
  restoreGoalEntry(entryId: string, event?: EventChoice): Promise<YearGoal>;
  /**
   * A new total for a sum, in one save: more is one entry of the difference, and less takes back what was written last, the
   * last of them maybe left smaller (goals/total.ts). Answers with what `undoGoalTotal` needs, null when nothing changed.
   */
  setGoalTotal(
    goalId: string,
    total: GoalTotal,
    event?: EventChoice,
  ): Promise<{ goal: YearGoal; undo: TotalUndo | null }>;
  /** The Undo of a new total: each entry as it was before, but for one that was changed again since. */
  undoGoalTotal(undo: TotalUndo, event?: EventChoice): Promise<YearGoal>;
  /** An item ticked on the day it was done, with an optional note; on one already ticked, another day or note. */
  tickGoalItem(itemId: string, done: GoalTick): Promise<YearGoal>;
  untickGoalItem(itemId: string, event?: EventChoice): Promise<YearGoal>;
  /** "I did it", for a goal done or not; said again, it changes the day or the words. */
  finishYearGoal(goalId: string, done: GoalDone): Promise<YearGoal>;
  unfinishYearGoal(goalId: string, event?: EventChoice): Promise<YearGoal>;
  /** The goal was opened: it stops waiting to be checked. Nothing is written when it wasn't waiting. */
  seeYearGoal(goalId: string): Promise<YearGoal>;
  /** A goal that is out of time gets a new last day, from today on. What was done stays. */
  giveMoreTime(goalId: string, lastDay: Day): Promise<YearGoal>;
  /** Do again a goal that is out of time or reached: another one like it, with nothing done. The old one doesn't change. */
  repeatYearGoal(goalId: string, again: YearGoalAgain): Promise<YearGoal>;
  /** Abandon a goal that isn't reached, or take it up again: then it is judged as it is today. */
  setYearGoalAbandoned(goalId: string, abandoned: boolean): Promise<YearGoal>;
  /** Delete a goal, only an abandoned or a reached one, and ask for its erase in ERASE_WAIT_DAYS. Its event stays. */
  deleteYearGoal(goalId: string): Promise<DeletedYearGoal>;
  /** Restore a deleted goal with all that was in it, cancel its erase, and bring its event up to date. */
  restoreYearGoal(goalId: string): Promise<YearGoal>;
  /** What a step would do to a goal, without saving it: how it is before and after. Refused as saving it would be. */
  yearGoalEffect(goalId: string, step: YearGoalStep): Promise<YearGoalEffect>;
  /**
   * Brings every goal's event up to date: one reached because its last day is over gets it then. Called as the database opens
   * and as a day begins, after `eraseDue` (newDay.ts). Answers with the goals whose event it changed.
   */
  settleYearGoals(): Promise<string[]>;

  /** Values and whole days skipped on purpose, by day, the whole day first, then metric. */
  listSkipped(): Promise<Skip[]>;
  /** Skip metrics in use on a day, required or not (step 5.11b); answers with every skip. */
  skip(day: string, metrics: string[]): Promise<Skip[]>;
  /** Ask for a skipped value again; answers with every skip. */
  unskip(day: string, metric: string): Promise<Skip[]>;
  /** Skip whole days, today or before: one mark for each day, in one transaction; answers with every skip. */
  skipDays(days: string[]): Promise<Skip[]>;
  /** Ask for a whole day again; answers with every skip. */
  unskipDay(day: string): Promise<Skip[]>;

  /**
   * Metrics. Each create, edit and undo is one transaction and one entry in the metric's history; none of them ever
   * changes a logged value. What doesn't fit the one validator (metrics/validate.ts) is refused with MetricRefused,
   * and nothing is written.
   */
  createMetric(draft: MetricDraft): Promise<MetricDef>;
  editMetric(id: string, draft: MetricDraft, choices: EditChoices): Promise<MetricDef>;
  /**
   * Put a metric just before another of its category (null: at its end). The order is not history.
   * With `toCategory` (step 5.9d, a drag: a category's id, "Other"'s too, or null for "Other"), it lands in that
   * category; a change of category is an edit like screen 4's, with its History entry, and refused into an archived
   * or deleted category.
   */
  moveMetric(id: string, before: string | null, toCategory?: string | null): Promise<void>;
  /** The metric's history, newest first. */
  getHistory(id: string): Promise<MetricChange[]>;
  /** What the editor needs to check an edit or an undo of the metric before saving. */
  getEditContext(id: string): Promise<EditContext>;
  /** Take a change back, as a new change: refused, with the reason, when the result wouldn't fit. */
  undoChange(changeId: string): Promise<MetricDef>;
  /**
   * Archive a metric, or bring it back among the active ones: one change in its History, no value touched.
   * Bringing it back is refused past MAX_METRICS active metrics; from an archived category it brings the category
   * back too, with only itself (lifecycle.ts).
   */
  setArchived(id: string, archived: boolean): Promise<MetricDef>;
  /**
   * Pause metrics from `from` (today or a past day) to `to` (included; null: until resumed; may be a later day), in
   * one transaction, each with a History entry. No value changes: a value logged on a paused day stays and counts in
   * averages, while goals and streaks neither add nor break on it. A metric already paused on one of those days is
   * left as it is (`already`). Refused for an archived or deleted metric, and for a day that isn't real.
   */
  pause(scope: PauseScope, from: Day, to: Day | null): Promise<PauseResult>;
  /**
   * End the pause of each metric in scope that is paused today: today is no longer paused (a pause that began today
   * is taken back whole). A metric not paused today is left as it is (`already`).
   */
  resume(scope: PauseScope): Promise<PauseResult>;
  /** Put back the pause rows a pause or a resume wrote, as they were: the message's Undo. */
  undoPause(result: PauseResult): Promise<PauseResult>;
  /** What deleting a metric or a category takes with it, in numbers. */
  deleteSummary(target: { metric: string } | { category: string }): Promise<DeleteSummary>;
  /**
   * Delete a metric and ask for its erase in ERASE_WAIT_DAYS, in one transaction: one change in its History, no
   * value touched. With anything ever logged for it, `typedName` must be its name as shown (MetricRefused otherwise);
   * with nothing logged, none is needed. Nothing when it is deleted already.
   */
  deleteMetric(id: string, typedName?: string): Promise<DeletedMetric>;
  /**
   * Restore a deleted metric with every value, and cancel its erase, in one transaction. One deleted with its
   * category, or whose category is gone, comes back in "Other". Refused past MAX_METRICS active metrics.
   */
  restoreMetric(id: string): Promise<MetricDef>;

  /**
   * Categories (steps 5.9a, 5.9b). Each change is one transaction; only what it does to metrics is History. A
   * category of the user's own needs a name no other live category has (CategoryRefused); "Other" may be renamed,
   * and with an empty name shows the page's word for it again. A new one goes at the end, before "Other" when
   * "Other" is last. "Other" is never archived or deleted.
   */
  createCategory(draft: CategoryDraft): Promise<CategoryRow>;
  editCategory(id: string, draft: CategoryDraft): Promise<CategoryRow>;
  /** Put a category just before another (null: at the end). */
  moveCategory(id: string, before: string | null): Promise<void>;
  /** Archive a category with every active metric in it, or bring it back with exactly those. */
  setCategoryArchived(id: string, archived: boolean): Promise<CategoryRow>;
  /**
   * Delete a category with every live metric in it, archived ones included, and ask for each one's erase. With
   * anything ever logged for one of them, `typedName` must be the category's name as shown.
   */
  deleteCategory(id: string, typedName?: string): Promise<DeletedCategory>;
  /** Bring a deleted category back where it was, with exactly the metrics deleted with it, cancelling their erases. */
  restoreCategory(id: string): Promise<CategoryRow>;

  /**
   * Lists (step 5.9c): the user's own selections of metrics, which filter the Log. Each change is one transaction,
   * and none touches a metric. A list needs a name no other live list has (ListRefused); its metrics are sent whole,
   * in their order, each a live metric. A new one goes at the end.
   */
  createList(draft: ListDraft): Promise<ListDef>;
  editList(id: string, draft: ListDraft): Promise<ListDef>;
  /** Put a list just before another (null: at the end). */
  moveList(id: string, before: string | null): Promise<void>;
  /** Delete a list (its metrics untouched), or bring it back where it was, with the same metrics: the Undo. */
  setListDeleted(id: string, deleted: boolean): Promise<void>;

  /**
   * Carry out every erase that has waited long enough by `now`, all in one transaction: every row that names the
   * metric goes for good, except the events that mention it (they keep their text and lose the link) and the request
   * itself (marked done); a category goes, and what names it loses the link (a metric comes back in "Other"). Runs as
   * the database opens. Answers the ids erased.
   */
  eraseDue(now?: Date): Promise<string[]>;
}
