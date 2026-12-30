// The changes of a year goal in words: each field, before and after, as the card that edits says it before saving and as the
// History keeps it (docs/specs/design/goals.md, "Changing a goal, and its end"); each entry's title, icon and date. No DOM.
import { colorLabel, isColor } from '../../../colors';
import { whenOf, type FieldLine, type Piece } from '../../../editor/entries';
import { t } from '../../../i18n';
import { iconLabel, isIcon } from '../../../icons/icons';
import type { UiIconName } from '../../../icons/interface';
import { MAX_DECIMALS } from '../../../metrics/validate';
import type { Day, YearGoalRow } from '../../../model/types';
import { writeDate } from '../../../parts/readDate';
import type { FieldChange, YearGoalChange, YearGoalEffect } from '../../../repository/types';
import { allOf, fmtTime, localDayOf } from '../../../util';
import { amountText } from '../amounts';
import { fullDay } from '../say';
import { isBuiltIn, tagLabel } from '../../tags';

const said = (text: string): Piece[] => [{ text }];
const theirs = (text: unknown): Piece[] =>
  typeof text === 'string' && text.trim() ? [{ text, user: true }] : said(t('goalEdit.nothing'));

/** A tag as it reads now; one that is gone, as none. */
export const tagSaid = (key: unknown): Piece[] => {
  const name = typeof key === 'string' ? tagLabel(key) : '';
  if (!name) return said(t('goalEdit.noTag'));
  return isBuiltIn(key as string) ? said(name) : theirs(name);
};
export const iconSaid = (icon: unknown): string =>
  typeof icon !== 'string' ? t('goalEdit.noIcon') : isIcon(icon) ? iconLabel(icon) : icon;

/** How a goal's numbers are spelt: by its row, with what the same change set of it. */
type Spelt = Pick<YearGoalRow, 'kind' | 'time_format' | 'decimals' | 'unit'>;

/** A field's value in words: the user's own text as written, the rest in the page's language. */
function valueOf(field: string, value: unknown, goal: Spelt, today: Day): Piece[] {
  switch (field) {
    case 'name':
    case 'why':
    case 'unit':
      return theirs(value);
    case 'icon':
      return said(iconSaid(value));
    case 'color':
      if (typeof value !== 'string') return said(t('goalEdit.tagColour'));
      return said(isColor(value) ? colorLabel(value) : value);
    case 'tag':
      return tagSaid(value);
    case 'target':
      if (goal.kind === 'checklist') return said(value === null ? t('goalMaker.askedAll') : String(value));
      return said(typeof value === 'number' ? amountText(goal, value) : t('goalEdit.nothing'));
    case 'start_value':
      return said(typeof value === 'number' ? amountText(goal, value) : t('goalEdit.nothing'));
    case 'first_day':
      return said(fullDay(String(value), today));
    case 'last_day':
      return said(typeof value === 'string' ? fullDay(value, today) : t('goalEdit.noLast'));
    case 'reminders':
      return said(t('goalMaker.reminders.' + String(value)));
    case 'on_timeline':
      return said(t(value ? 'history.yes' : 'history.no'));
    default:
      return said(String(value ?? t('goalEdit.nothing')));
  }
}

/** The items of a list, by the names that go and come; with none on one side, how many there were there. */
function itemsLine(line: Pick<FieldLine, 'field' | 'label'>, before: string[], after: string[]): FieldLine {
  const missing = (from: string[], other: string[]) => {
    const left = [...other];
    return from.filter((name) => {
      const at = left.indexOf(name);
      if (at < 0) return true;
      left.splice(at, 1);
      return false;
    });
  };
  const [out, added] = [missing(before, after), missing(after, before)];
  const count = (names: string[]) => t('goalEdit.items', { count: names.length });
  const names = (of: string[]): Piece[] => [{ text: allOf(of), user: true }];
  if (out.length && added.length) return { ...line, before: names(out), after: names(added) };
  const both = (all: string[], of: string[]): Piece[] =>
    of.length ? [{ text: count(all) + ': ' }, ...names(of)] : said(count(all));
  return { ...line, before: both(before, out), after: both(after, added) };
}

const labelOf = (field: string, kind: YearGoalRow['kind']): string => {
  if (field === 'target' && kind === 'checklist') return t('goalMaker.howMany');
  return ORDER.includes(field) ? t('goalEdit.field.' + field) : field;
};
/** Every field that changes, in the order the card that edits asks for them. */
const ORDER: readonly string[] = [
  'name',
  'target',
  'start_value',
  'unit',
  'decimals',
  'items',
  'first_day',
  'last_day',
  'reminders',
  'tag',
  'icon',
  'color',
  'why',
  'on_timeline',
];

/** Each field that changed, before and after. `goal` is the one it is of, as it is now. */
export function goalLines(fields: readonly FieldChange[], goal: YearGoalRow, today: Day): FieldLine[] {
  /** What the same change said of how a number is spelt, on each side of it. */
  const speltAs = (side: 'before' | 'after'): Spelt => {
    const of = <T>(field: string, now: T): T => {
      const changed = fields.find((f) => f.field === field);
      return changed ? (changed[side] as T) : now;
    };
    return { kind: goal.kind, time_format: goal.time_format, unit: of('unit', goal.unit), decimals: MAX_DECIMALS };
  };
  const [was, is] = [speltAs('before'), speltAs('after')];
  const inOrder = [...fields].sort((a, b) => ORDER.indexOf(a.field) - ORDER.indexOf(b.field));
  return inOrder.map(({ field, before, after }) => {
    const line = { field, label: labelOf(field, goal.kind) };
    if (field === 'items') return itemsLine(line, before as string[], after as string[]);
    return { ...line, before: valueOf(field, before, was, today), after: valueOf(field, after, is, today) };
  });
}

// ------------------------------------------------------------ an entry of the History

const KIND_ICONS: Readonly<Record<Exclude<YearGoalChange['kind'], 'edit'>, UiIconName>> = {
  create: 'plus',
  undo: 'undo-2',
  more_time: 'calendar-days',
  abandon: 'circle-pause',
  take_up: 'circle-play',
  delete: 'trash',
  restore: 'rotate-ccw',
};
const FIELD_ICONS: Readonly<Record<string, UiIconName>> = {
  target: 'crosshair',
  start_value: 'crosshair',
  unit: 'crosshair',
  decimals: 'crosshair',
  items: 'crosshair',
  first_day: 'calendar-days',
  last_day: 'calendar-days',
  reminders: 'hourglass',
  tag: 'palette',
  icon: 'palette',
  color: 'palette',
  why: 'info',
  on_timeline: 'milestone',
};

/** An entry's icon: what was done, and for an edit of one thing, that thing's. */
export function iconOfChange({ kind }: YearGoalChange, lines: readonly FieldLine[]): UiIconName {
  if (kind !== 'edit') return KIND_ICONS[kind];
  return (lines.length === 1 && FIELD_ICONS[lines[0]!.field]) || 'square-pen';
}

/** An entry's title: what the edit changed, or how many things; made, abandoned… or an earlier entry undone. */
export function titleOfChange(
  { kind, undoes }: YearGoalChange,
  all: readonly YearGoalChange[],
  lines: readonly FieldLine[],
): string {
  if (kind === 'undo') {
    const undone = all.find((c) => c.id === undoes);
    return undone ? t('history.undid', { when: whenOf(undone.at) }) : t('history.undidAny');
  }
  if (kind !== 'edit') return t('goalEdit.kind.' + kind);
  const [only, more] = lines;
  return !only ? t('history.changed') : more ? t('history.changes', { count: lines.length }) : only.label;
}

/** When it was made: its day with the year, and the time. */
export const dateOfChange = ({ at }: YearGoalChange): string =>
  t('history.when', { day: writeDate(localDayOf(at)), time: fmtTime(at) });

/** True for an entry its Undo is offered on: the rest are undone by their opposite, and making it, by deleting it. */
export const canUndoChange = ({ kind, undoneBy }: YearGoalChange): boolean =>
  (kind === 'edit' || kind === 'undo' || kind === 'more_time') && !undoneBy;

/** What an Undo would do besides each field going back: where the goal ends up, and what becomes of its event. */
export function undoSaid({ fields }: YearGoalChange, { before, after }: YearGoalEffect): string[] {
  if (before.group !== after.group) return [t('goalEdit.undo.' + after.group)];
  const shown = fields.find((f) => f.field === 'on_timeline');
  if (after.group !== 'reached' || !shown) return [];
  return [t(shown.before ? 'goalEdit.undo.eventBack' : 'goalEdit.undo.event')];
}
