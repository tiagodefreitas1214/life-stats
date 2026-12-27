// The card that edits a metric, with no DOM: its six lines, what each says the metric is now, which of them a field or
// a change belongs to, and what "The past too" would do to how the goal did. The words of a change, before and after,
// are History's (entries.ts), so the card says an edit as History will record it.
import { t } from '../i18n';
import { colorLabel, isColor } from '../colors';
import { iconLabel, isIcon } from '../icons/icons';
import type { UiIconName } from '../icons/interface';
import { blankDayOf } from '../metrics/blank';
import { cueOf, firstDay, isImportant, levelsOn, liveVersions, type MetricDef } from '../metrics/defs';
import type { Day, MetricType } from '../model/types';
import { stepShown } from '../parts/RowButton';
import { fmt, plural, shortDate } from '../util';
import { countsAs } from './blankWords';
import { changedLines, metricName, type FieldLine, type Piece } from './entries';
import { blankDay, screenOf, type Form } from './form';
import type { GoalPreview, GoalSide } from './goalPreview';
import { goalSaid } from './preview';

/** The card's lines, in their order; each opens that part of the form alone. */
export const PARTS = ['name', 'answer', 'goal', 'blank', 'looks', 'more'] as const;
export type Part = (typeof PARTS)[number];

const ANSWER_ICONS: Readonly<Record<MetricType, UiIconName>> = {
  bool: 'toggle-right',
  number: 'hash',
  scale: 'sliders-horizontal',
  level: 'chart-no-axes-column-increasing',
};

/** A line's icon; the answer's is that of its kind. */
export function iconOf(part: Part, def: MetricDef): UiIconName {
  const icons: Record<Exclude<Part, 'answer'>, UiIconName> = {
    name: 'square-pen',
    goal: 'crosshair',
    blank: 'circle-dashed',
    looks: 'palette',
    more: 'ellipsis',
  };
  if (part !== 'answer') return icons[part];
  return ANSWER_ICONS[liveVersions(def).at(-1)?.type ?? 'bool'];
}

/** What each part holds of the form. What the form only remembers (a goal's other numbers) is in none. */
const FORM_OF: Readonly<Record<Part, readonly (keyof Form)[]>> = {
  name: ['name'],
  answer: [
    'answer',
    'yesLabel',
    'noLabel',
    'unit',
    'decimals',
    'plusOne',
    'increment',
    'amountStep',
    'min',
    'max',
    'amountControl',
    'low',
    'high',
    'step',
    'ratingControl',
    'lowLabel',
    'highLabel',
    'levels',
  ],
  goal: [
    'goal',
    'counting',
    'condition',
    'target',
    'targetHigh',
    'ideal',
    'level',
    'idealLevel',
    'period',
    'which',
    'daysCount',
    'weekdays',
    'everyDays',
    'strict',
    'unsaid',
  ],
  blank: ['blankPicked'],
  looks: ['categoryId', 'newCategory', 'icon', 'color'],
  more: ['important', 'after', 'better', 'summary', 'firstDay', 'shortName', 'hint'],
};

/** The parts the form says otherwise than it did when the card opened; one typed back as it was isn't there. */
export function touchedParts(form: Form, opened: Form): Part[] {
  const same = (key: keyof Form) => JSON.stringify(form[key]) === JSON.stringify(opened[key]);
  return PARTS.filter((part) => (part === 'blank' ? blankDay(form) !== blankDay(opened) : !FORM_OF[part].every(same)));
}

/** The form with some parts as they were when the card opened: what the rest makes while those have a mistake. */
export function withoutParts(form: Form, opened: Form, parts: ReadonlySet<Part>): Form {
  const keys = [...parts].flatMap((part) => FORM_OF[part]);
  return { ...form, ...Object.fromEntries(keys.map((key) => [key, opened[key]])) };
}

/** The part a field of the form is in; null for what the card itself asks (from when) or says (the save). */
export function partOfField(field: string): Part | null {
  if (field === 'from' || field === 'save') return null;
  if (field === 'blankDay') return 'blank';
  if (['categoryId', 'new_category', 'icon', 'color'].includes(field)) return 'looks';
  return (['name', 'answer', 'goal', 'more'] as const)[screenOf(field) - 1]!;
}

/** The part each field of a change belongs to, by its name in History; the rest are the answer's. */
const PART_OF_CHANGE: Readonly<Record<string, Part>> = {
  name: 'name',
  name_from_template: 'name',
  goal: 'goal',
  blank_day: 'blank',
  category_id: 'looks',
  icon: 'looks',
  color: 'looks',
  priority: 'more',
  after: 'more',
  better: 'more',
  summary: 'more',
  first_day: 'more',
  short_name: 'more',
  hint: 'more',
  hint_from_template: 'more',
};

/** The fields that are their line's whole subject: said with no name of their own. */
export const isWhole = (field: string): boolean => ['name', 'goal', 'blank_day'].includes(field);

/** What the edit changes, by line: each field before and after. */
export function linesByPart(
  before: MetricDef,
  after: MetricDef,
  today: Day,
  categoryOf: (id: string | null) => Piece,
): Map<Part, FieldLine[]> {
  const lines = changedLines(before, after, today, categoryOf);
  const has = (field: string) => lines.some((l) => l.field === field);
  const out = new Map<Part, FieldLine[]>();
  for (const line of lines) {
    // A template's words typed over: the words say it.
    if (line.field === 'name_from_template' && has('name')) continue;
    if (line.field === 'hint_from_template' && has('hint')) continue;
    const part = PART_OF_CHANGE[line.field] ?? 'answer';
    const said = isWhole(line.field) ? { ...line, before: asLine(line.before), after: asLine(line.after) } : line;
    out.set(part, [...(out.get(part) ?? []), said]);
  }
  return out;
}

// ------------------------------------------------------------ what the metric is now

const plain = (text: string): Piece[] => [{ text }];
/** A sentence with words of the user's in it, in the order it has them, each marked as theirs. */
function marked(text: string, theirs: readonly string[]): Piece[] {
  const out: Piece[] = [];
  let from = 0;
  for (const name of theirs) {
    const at = text.indexOf(name, from);
    if (at < 0) continue;
    out.push({ text: text.slice(from, at) }, { text: name, user: true });
    from = at + name.length;
  }
  return [...out, { text: text.slice(from) }].filter((p) => p.text);
}
/** Several things in one line, a point between them. */
const together = (list: readonly Piece[][]): Piece[] => list.flatMap((p, i) => (i ? [{ text: ' · ' }, ...p] : p));

/** What a line says while nothing in it changed. */
export function nowSaid(part: Part, def: MetricDef, today: Day, categoryOf: (id: string | null) => Piece): Piece[] {
  const m = def.metric;
  switch (part) {
    case 'name':
      return [{ text: m.name, user: true }];
    case 'answer':
      return answerSaid(def, today);
    case 'goal': {
      const said = goalSaid(def, today);
      return plain(said ? capital(said) : t('goal.none'));
    }
    case 'blank': {
      const v = liveVersions(def).at(-1);
      return plain(v ? t('blankDay.option.' + blankDayOf(v), { as: countsAs(def, today) }) : '');
    }
    case 'looks':
      return together([
        [categoryOf(m.category_id)],
        plain(m.icon && isIcon(m.icon) ? iconLabel(m.icon) : (m.icon ?? t('editor.save.noIcon'))),
        ...(m.color ? [plain(isColor(m.color) ? colorLabel(m.color) : m.color)] : []),
      ]);
    case 'more': {
      const cue = cueOf(def);
      const after = cue && metricName(cue);
      const first = firstDay(def);
      const said = together([
        ...(isImportant(def) ? [plain(t('editor.save.important'))] : []),
        ...(after ? [marked(t('editor.card.after', { name: after }), [after])] : []),
        ...(first ? [plain(t('editor.card.since', { day: shortDate(first) }))] : []),
      ]);
      return asLine(said);
    }
  }
}

/** Its answer in a few words: "Amount, in min", "Rating, 0 to 10", "Levels: None, Low, High". */
function answerSaid(def: MetricDef, today: Day): Piece[] {
  const v = liveVersions(def).at(-1);
  if (!v) return [];
  const kind = t('editor.answer.' + v.type);
  if (v.type === 'number') {
    const unit = v.unit?.trim();
    const plus = v.input === 'increment' && v.increment !== null;
    const values = { step: stepShown(v), unit: unit ?? '' };
    if (!unit) return plain(plus ? t('editor.card.amountPlus', values) : kind);
    return marked(t(plus ? 'editor.card.amountInPlus' : 'editor.card.amountIn', values), [unit]);
  }
  if (v.type === 'scale') return plain(t('editor.card.rating', { min: fmt(v.min ?? 0), max: fmt(v.max ?? 0) }));
  if (v.type === 'level') {
    const names = levelsOn(def, today).map((l) => l.name);
    return marked(t('editor.card.levels', { levels: names.join(', ') }), names);
  }
  const own = [v.yes_label, v.no_label].map((w) => w?.trim()).filter((w): w is string => !!w);
  return own.length ? marked(t('editor.card.words', { kind, words: own.join(' / ') }), own) : plain(kind);
}

const capital = (text: string): string => text.charAt(0).toLocaleUpperCase() + text.slice(1);
/** The app's own words start a line in a capital; a name of the user's stays as it is. */
const asLine = (said: readonly Piece[]): Piece[] =>
  said.map((p, i) => (i || p.user ? p : { ...p, text: capital(p.text) }));

// ------------------------------------------------------------ the past too

/** The past judged by the goal as the edit leaves it, in a line: "6 weeks met instead of 9. Your streak goes from 8 to 5." */
export function pastTooSaid(p: GoalPreview | null, logged: boolean): string {
  if (!logged) return t('editor.card.past.noDays');
  if (!p) return t('editor.card.past.same');
  if (!p.after) return t('editor.card.past.none');
  const { before, after } = p;
  const count = (side: GoalSide, n: number) => plural(n, side.unit);
  const alike = before?.unit === after.unit && (before.met === null) === (after.met === null);
  const said: string[] = [];
  if (after.met !== null) {
    const met = count(after, after.met);
    const was = alike ? before!.met! : null;
    if (was === null) said.push(t('editor.card.past.met', { met }));
    else
      said.push(t(was === after.met ? 'editor.card.past.metSame' : 'editor.card.past.metNow', { met, was: fmt(was) }));
  }
  if (!alike) said.push(t('editor.card.past.streak', { is: count(after, after.current) }));
  else if (before!.current !== after.current)
    said.push(t('editor.card.past.streakNow', { is: fmt(after.current), was: fmt(before!.current) }));
  return said.join(' ') || t('editor.card.past.same');
}
