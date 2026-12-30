// The card that edits a year goal, with no DOM: its lines, what each says the goal is now, and which of them a field or a change
// belongs to (docs/specs/design/goals.md, "Changing a goal, and its end"). The words of a change are the History's own
// (changeSay.ts), so the card says an edit as the History will keep it.
import { goalReading } from '../../../data';
import { asLine, type FieldLine, type Piece } from '../../../editor/entries';
import { partsOfForm } from '../../../editor/parts';
import { isNumberKind, live } from '../../../goals/defs';
import { valueOf } from '../../../goals/done';
import type { Group } from '../../../goals/groups';
import { leastTarget } from '../../../goals/least';
import { progressOf } from '../../../goals/progress';
import { reminderDays } from '../../../goals/reminders';
import { t } from '../../../i18n';
import type { UiIconName } from '../../../icons/interface';
import type { Day } from '../../../model/types';
import type { FieldChange, YearGoal } from '../../../repository/types';
import { goalFields } from '../../../repository/yearGoalHistory';
import { allOf, fmtDate, uncapital } from '../../../util';
import { colorLabel, isColor } from '../../../colors';
import { amountText } from '../amounts';
import { fullDay, shortDay } from '../say';
import { canRemind, type GoalForm } from '../make/form';
import { goalLines, iconSaid, tagSaid } from './changeSay';

/** The card's lines, in their order; each opens that part of the form alone. */
export const PARTS = ['name', 'number', 'dates', 'reminders', 'looks', 'why', 'timeline'] as const;
export type Part = (typeof PARTS)[number];

export const PART_ICONS: Readonly<Record<Part, UiIconName>> = {
  name: 'square-pen',
  number: 'crosshair',
  dates: 'calendar-days',
  reminders: 'hourglass',
  looks: 'palette',
  why: 'info',
  timeline: 'milestone',
};

const form = partsOfForm<Part, GoalForm>({
  name: ['name'],
  number: ['sum', 'value', 'average', 'items', 'only'],
  dates: ['first', 'last'],
  reminders: ['reminders'],
  looks: ['tag', 'icon', 'color'],
  why: ['why'],
  timeline: ['onTimeline'],
});
export const touchedParts = form.touched;
export const withoutParts = form.without;

const PART_OF: Readonly<Record<string, Part>> = {
  name: 'name',
  first: 'dates',
  last: 'dates',
  first_day: 'dates',
  last_day: 'dates',
  reminders: 'reminders',
  tag: 'looks',
  icon: 'looks',
  color: 'looks',
  why: 'why',
  on_timeline: 'timeline',
};
/** The part a field of the form, or of a change, is in: the number has all the rest, and a list's items. */
export const partOf = (field: string): Part => PART_OF[field] ?? 'number';

/** The fields that are their line's whole subject: said with no name of their own. */
export const isWhole = (field: string): boolean =>
  ['name', 'target', 'items', 'reminders', 'why', 'on_timeline'].includes(field);

/** The lines a goal has. One that is done or not has no number, and only a goal with a last day has reminders. */
export const partsShown = (now: GoalForm): Part[] =>
  PARTS.filter((part) => (part !== 'number' || now.kind !== 'once') && (part !== 'reminders' || canRemind(now)));

/** A reached goal keeps its days, and its number: of a time, that is all there is to change in its line. */
export const isKept = (part: Part, group: Group, { goal }: YearGoal): boolean =>
  group === 'reached' && (part === 'dates' || (part === 'number' && goal.time_format !== null));

/** What changes from one goal to the other, field by field, as the History will keep it. */
export function changesOf(was: YearGoal, now: YearGoal): FieldChange[] {
  const fields = goalFields(was, now, []);
  return was.tag === now.tag ? fields : [...fields, { field: 'tag', before: was.tag, after: now.tag }];
}

export function linesByPart(was: YearGoal, now: YearGoal, today: Day): Map<Part, FieldLine[]> {
  const out = new Map<Part, FieldLine[]>();
  for (const line of goalLines(changesOf(was, now), now.goal, today)) {
    const part = partOf(line.field);
    const said = isWhole(line.field) ? { ...line, before: asLine(line.before), after: asLine(line.after) } : line;
    out.set(part, [...(out.get(part) ?? []), said]);
  }
  return out;
}

// ------------------------------------------------------------ what the goal is now

const plain = (text: string): Piece[] => [{ text }];
const joined = (pieces: readonly Piece[][]): Piece[] =>
  pieces.flatMap((of, i) => (i ? [{ text: ' \u00b7 ' }, ...of] : of));

export const nowSaid = (part: Part, now: YearGoal, today: Day): Piece[] => asLine(heldIn(part, now, today));

function heldIn(part: Part, now: YearGoal, today: Day): Piece[] {
  const { goal } = now;
  switch (part) {
    case 'name':
      return [{ text: goal.name, user: true }];
    case 'number':
      return joined(numberSaid(now).map(plain));
    case 'dates':
      return plain(datesSaid(now, today));
    case 'reminders': {
      const kind = t('goalMaker.reminders.' + goal.reminders);
      const days = reminderDays(now).map((day) => fullDay(day, goal.last_day ?? today));
      return plain(days.length ? `${kind}: ${allOf(days)}` : kind);
    }
    case 'looks':
      return joined([
        tagSaid(now.tag),
        plain(iconSaid(goal.icon)),
        ...(isColor(goal.color) ? [plain(colorLabel(goal.color))] : []),
      ]);
    case 'why':
      return goal.why ? [{ text: goal.why, user: true }] : plain(t('goalEdit.noWhy'));
    case 'timeline':
      if (!goal.on_timeline) return plain(t('goalEdit.offTimeline'));
      return plain(t(goalReading(now).group === 'reached' ? 'goalEdit.isOnTimeline' : 'goalEdit.onTimeline'));
  }
}

/** "12 books", then how far it is and the least it can be: "7 so far, 8 at least". */
function numberSaid(now: YearGoal): string[] {
  const { goal } = now;
  if (goal.kind === 'checklist') {
    const count = live(now.items).length;
    const all = t('goalEdit.items', { count });
    const { now: done } = progressOf(now);
    return [
      goal.target === null ? all : t('goalEdit.itemsAsked', { n: goal.target, count }),
      ...(done ? [t('goalEdit.itemsDone', { count: done })] : []),
    ];
  }
  if (!isNumberKind(goal.kind) || goal.target === null) return [];
  const amount = (n: number) => amountText(goal, n);
  const target = amount(goal.target);
  const start = goal.start_value;
  return [
    start === null ? target : t('goalEdit.fromTo', { from: amount(start), to: target }),
    ...[leastSaid(now) ?? []].flat(),
  ];
}

/** "7 so far, 8 at least"; null when nothing done says how far the number can come. */
export function leastSaid(now: YearGoal): string | null {
  const { goal } = now;
  const least = goalReading(now).group === 'reached' ? null : leastTarget(now);
  if (!least || !isNumberKind(goal.kind)) return null;
  const bare = (n: number) => amountText(goal, n, { bare: goal.kind === 'sum' && !goal.decimals });
  const soFar = goal.kind === 'value' ? valueOf(now)!.amount : (progressOf(now).now ?? 0);
  const far = t(goal.kind === 'value' ? 'goalEdit.valueNow' : 'goalEdit.soFar', { n: bare(soFar) });
  return `${far}, ${t('goalEdit.' + least.is, { n: bare(least.n) })}`;
}

/** "1 Jan to 31 Dec 2027", the year said once when it is the same. */
function datesSaid({ goal: { first_day: first, last_day: last } }: YearGoal, today: Day): string {
  if (last === null) return t('goalEdit.fromOn', { day: shortDay(first, today) });
  const dated = (day: Day) => fmtDate(day, { day: 'numeric', month: 'short', year: 'numeric' });
  const from =
    first.slice(0, 4) === last.slice(0, 4) ? fmtDate(first, { day: 'numeric', month: 'short' }) : dated(first);
  return t('yearGoals.span', { from, to: dated(last) });
}

/** "Add up to a number", and the choices that went with it. */
export function measureSaid({ goal }: YearGoal): string {
  const { kind, counts, direction } = goal;
  const more =
    kind === 'value' && counts
      ? t('goalMaker.count.' + counts)
      : kind === 'average' && direction
        ? t('goalMaker.better.' + direction)
        : null;
  const how = t('goalMaker.kind.' + kind);
  return t('goalEdit.fixed', { how: more === null ? how : `${how}, ${uncapital(more)}` });
}
