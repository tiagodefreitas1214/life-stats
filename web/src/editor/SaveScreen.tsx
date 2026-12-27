// Screen 4: the preview and the last fields. The Log's own card for the metric as it would be saved, its line of
// Stats in words, and what is already filled in: required, what a day with nothing logged shows, "Important", the
// category, the icon and the colour; under
// "More", which way is good, average or total, the first day, a short name, a description and the metric it comes
// after ("After…", step 5.12). Editing, it asks from
// when a change that starts from a day applies, and lists what the edit will do. Then what is still in the way, and
// Save (in the dialog's footer); editing a metric in use, "Archive this metric" and "Delete this metric" last.
import type { CSSProperties } from 'react';
import { colorVar, isColor } from '../colors';
import { CatDot } from '../components/CatDot';
import { ColorChoice } from '../components/ColorChoice';
import {
  activeGroups,
  categoryColor,
  categoryLabel,
  DEFS,
  isArchived,
  isOther,
  nextCategoryColor,
  nextSlotColor,
  ownLabel,
} from '../data';
import { Named } from '../components/Named';
import { Summary } from '../components/Summary';
import { t } from '../i18n';
import { UiIcon } from '../icons/UiIcon';
import { logSource, rowLine } from '../log/line';
import { MetricRow } from '../log/MetricRow';
import { cardOf } from '../log/model';
import { useTrial } from '../log/useTrial';
import { isImportant, noneLevelOn, type MetricDef } from '../metrics/defs';
import { addDays } from '../metrics/calendar';
import { readDays, type MetricLog } from '../metrics/reading';
import { MAX_NAME } from '../metrics/validate';
import { newId } from '../model/ids';
import type { Day } from '../model/types';
import { Options } from '../parts/choices';
import { DateBox } from '../parts/DateField';
import { isDay } from '../parts/readDate';
import { Option, Select } from '../parts/Select';
import { MetricGroup } from '../stats/MetricPick';
import { daysInclusive } from '../util';
import { Choice, Field, FieldProblems, inputId, NO_PROBLEMS, SwitchField, TextBox } from './fields';
import { countsAs } from './blankWords';
import { blankChoices, blankDay, isBlankDayChosen, liveLevels, type Form } from './form';
import type { FieldLine } from './entries';
import { sideWords, type GoalPreview } from './goalPreview';
import { Words } from './History';
import { ColorField } from './ColorField';
import { IconField } from './IconField';
import { goalLine, statsLine } from './preview';
import type { ScreenProps } from './screen';

/** The colour of a category's dot in a list. */
const dotVars = (color: string) => ({ '--cat': color }) as CSSProperties;

/** Something still in the way of saving, in words, and the screen to fix it on. */
export interface Blocker {
  screen: 1 | 2 | 3 | 4;
  text: string;
}

/** One thing the edit will do, in words; it may offer to start today instead. */
export interface Said {
  text: string;
  startToday?: boolean;
}

interface SaveProps extends ScreenProps {
  def: MetricDef | null;
  /** Editing: the metric's id (null for a new one), left out of the count of the other important metrics. */
  self: string | null;
  warnings: readonly string[];
  blockers: readonly Blocker[];
  onGo: (screen: 1 | 2 | 3 | 4) => void;
  /** The metric's days as stored: none for a new metric. */
  log: MetricLog;
  /** Editing: each field that will differ, before and after; what the edit will do; whether anything changes at all,
   * and whether it starts from a day. */
  lines: readonly FieldLine[];
  effects: readonly Said[];
  changed: boolean;
  dated: boolean;
  /** Editing: the goal's days judged again, when the edit changes a goal or a level's ranking. */
  goal: GoalPreview | null;
  /** Editing: the draft's goal differs from the one in force, so it may apply since the start. */
  goalEdited: boolean;
  /** Editing a metric in use (step 5.14a): archive or delete it, from the end of the screen; null otherwise. */
  onLifecycle: ((action: 'archive' | 'delete') => void) | null;
}

export function SaveScreen(props: SaveProps) {
  const { form, change, problems, today, def, warnings, blockers, onGo, edit, log } = props;
  const made = form.newCategory && form.categoryId === form.newCategory.id ? form.newCategory : null;
  // A category not saved yet has no place in the store: its own colour, or the one its place will give it.
  const madeColor = made ? (isColor(made.color) ? colorVar(made.color) : nextSlotColor()) : null;
  const ofCategory = madeColor ?? categoryColor(form.categoryId);
  return (
    <>
      <section className="ed-preview" aria-label={t('editor.save.preview')}>
        {def ? (
          <PreviewCard
            def={def}
            today={today}
            log={log}
            color={madeColor && !isColor(def.metric.color) ? madeColor : undefined}
          />
        ) : (
          <div className="hint">{t('editor.save.noPreview')}</div>
        )}
        {def ? (
          <div className="ed-statsline">
            <div>{statsLine(def, log, today)}</div>
            <div className="hint">{goalLine(def, today)}</div>
          </div>
        ) : null}
      </section>
      {edit ? <Changes {...props} /> : null}
      {edit && props.dated ? <FromField {...props} /> : null}

      <BlankDayField {...props} />
      <SwitchField
        field="important"
        on={form.important}
        label={t('editor.save.important')}
        hint={<ImportantHint form={form} self={props.self} />}
        onChange={(important) => change({ important })}
      />

      <CategoryField form={form} change={change} problems={problems} />
      <IconField value={form.icon} onChange={(icon) => change({ icon })} problems={problems} />
      <ColorField
        value={form.color}
        onChange={(color) => change({ color })}
        categoryColor={ofCategory}
        problems={problems}
      />

      <details className="ed-more">
        <Summary>{t('editor.save.more')}</Summary>
        <fieldset className="ed-field">
          <legend>{t('editor.save.betterLabel')}</legend>
          <div className="ed-inline">
            {(['higher', 'lower', 'neither'] as const).map((b) => (
              <label key={b} className="ed-radio">
                <input
                  type="radio"
                  name="ed-better"
                  checked={form.better === b}
                  onChange={() => change({ better: b })}
                />
                <span>{t('editor.save.better.' + b)}</span>
              </label>
            ))}
          </div>
        </fieldset>
        {form.answer === 'number' ? (
          <Field field="summary" label={t('editor.save.summary')} problems={problems}>
            <Choice
              field="summary"
              value={form.summary}
              options={[
                { value: 'average', label: t('editor.save.summary_average') },
                { value: 'total', label: t('editor.save.summary_total') },
              ]}
              onChange={(summary) => change({ summary })}
            />
          </Field>
        ) : null}
        <Field
          field="firstDay"
          label={t('editor.save.firstDay')}
          // What was typed and isn't a date is said by the box itself.
          problems={isDay(form.firstDay) ? problems : NO_PROBLEMS}
          hint={t('editor.save.firstDayHint')}
        >
          <DateBox
            id={inputId('firstDay')}
            label={t('editor.save.firstDay')}
            value={form.firstDay}
            today={today}
            max={today}
            // A metric always has a first day: emptied, the box keeps the one it had.
            onChange={(firstDay) => firstDay && change({ firstDay })}
          />
        </Field>
        <div className="formrow">
          <Field field="shortName" label={t('editor.save.shortName')} problems={problems}>
            <TextBox
              field="shortName"
              value={form.shortName}
              onChange={(shortName) => change({ shortName })}
              problems={problems}
              userText
              maxLength={20}
              placeholder={t('editor.answer.optional')}
            />
          </Field>
          <Field field="hint" label={t('editor.save.hint')} problems={problems} className="grow">
            <TextBox
              field="hint"
              value={form.hint}
              onChange={(hint) => change({ hint })}
              problems={problems}
              userText
              maxLength={MAX_NAME * 2}
              placeholder={t('editor.answer.optional')}
            />
          </Field>
        </div>
        <AfterField form={form} change={change} problems={problems} self={props.self} />
      </details>

      {blockers.length || warnings.length ? (
        <section className="ed-before" aria-labelledby="ed-before-head">
          <div className="eyebrow" id="ed-before-head">
            {t('editor.save.before')}
          </div>
          <ul>
            {blockers.map((b) => (
              <li key={b.screen + b.text} className="ed-blocker">
                <span>{b.text}</span>
                {b.screen === 4 ? null : (
                  <button className="textbtn" type="button" onClick={() => onGo(b.screen)}>
                    {t('editor.save.fix', { n: b.screen })}
                  </button>
                )}
              </li>
            ))}
            {warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </section>
      ) : null}
      <FieldProblems field="save" problems={problems} />
      {props.onLifecycle ? (
        <div className="ed-field ed-lifecycle">
          <button className="textbtn" type="button" onClick={() => props.onLifecycle!('archive')}>
            {t('editor.save.archiveThis')}
          </button>
          <button className="textbtn danger" type="button" onClick={() => props.onLifecycle!('delete')}>
            {t('editor.save.deleteThis')}
          </button>
        </div>
      ) : null}
    </>
  );
}

/**
 * Editing, from when a change that starts from a day applies: today, or a day before it, from the first day on (the
 * planner refuses a day before the current measurement began, at this field).
 */
function FromField({ form, problems, today, edit, goalEdited }: SaveProps) {
  if (!edit) return null;
  const start = goalEdited && edit.choices.goalFrom === 'start';
  const picking = !start && edit.choices.from !== today;
  const earliest = isDay(form.firstDay) && form.firstDay < today ? form.firstDay : today;
  const yesterday = addDays(today, -1);
  return (
    <fieldset className="ed-field ed-question">
      <legend>{t('editor.edit.from')}</legend>
      <div className="ed-inline">
        <label className="ed-radio">
          <input
            type="radio"
            name="ed-from"
            checked={!picking && !start}
            onChange={() => edit.choose({ from: today, goalFrom: 'from' })}
          />
          <span>{t('editor.edit.fromToday')}</span>
        </label>
        <label className="ed-radio">
          <input
            type="radio"
            name="ed-from"
            checked={picking}
            disabled={earliest >= today}
            onChange={() => edit.choose({ from: yesterday < earliest ? earliest : yesterday, goalFrom: 'from' })}
          />
          <span>{t('editor.edit.fromDay')}</span>
        </label>
        {goalEdited ? (
          <label className="ed-radio">
            <input
              type="radio"
              name="ed-from"
              checked={start}
              onChange={() => edit.choose({ from: today, goalFrom: 'start' })}
            />
            <span>{t('editor.edit.fromStart')}</span>
          </label>
        ) : null}
        {picking ? (
          <DateBox
            id={inputId('from')}
            label={t('editor.edit.fromDate')}
            value={edit.choices.from}
            today={today}
            min={earliest}
            max={today}
            onChange={(from) => from && edit.choose({ from })}
          />
        ) : null}
      </div>
      {start ? <p className="hint">{t('editor.edit.fromStartHint')}</p> : null}
      <FieldProblems field="from" problems={isDay(edit.choices.from) ? problems : NO_PROBLEMS} />
    </fieldset>
  );
}

/**
 * Editing, right under the preview: each field that will differ, before and after, then everything the edit will
 * do, in words, with "Start today instead" where that avoids a loss of counting.
 */
function Changes({ today, edit, lines, effects, changed, goal }: SaveProps) {
  if (!changed) return <p className="hint ed-changes">{t('editor.edit.nothing')}</p>;
  if (!lines.length && !effects.length && !goal) return null;
  return (
    <section className="ed-changes" aria-labelledby="ed-changes-head">
      <div className="eyebrow" id="ed-changes-head">
        {t('editor.edit.changes')}
      </div>
      {lines.length ? (
        <ul className="hist-fields ed-fields">
          {lines.map((l) => (
            <li key={l.field}>
              <span className="hist-label">{l.label}:</span> <Words pieces={l.before} />
              {' → '}
              <Words pieces={l.after} />
            </li>
          ))}
        </ul>
      ) : null}
      <ul>
        {effects.map((e) => (
          <li key={e.text}>
            <span>{e.text}</span>
            {e.startToday && edit ? (
              <button className="textbtn" type="button" onClick={() => edit.choose({ from: today })}>
                {t('editor.edit.startToday')}
              </button>
            ) : null}
          </li>
        ))}
      </ul>
      {goal ? <GoalJudged goal={goal} /> : null}
    </section>
  );
}

/**
 * What a day with nothing logged is, asked as one question: what the answer offers, each with what it means. Under them,
 * why it came chosen with "none at all", and how many past days a required metric that starts earlier asks for.
 */
function BlankDayField({ form, change, problems, def, today, edit }: SaveProps) {
  const day = blankDay(form);
  // The first level is the one with the lowest score, wherever it stands on screen; its name is the user's.
  const level = form.answer === 'level' ? ((def && noneLevelOn(def, today)) ?? liveLevels(form)[0])?.name : undefined;
  const words = () => (level ? t('blankDay.quoted', { name: level }) : form.answer === 'bool' ? t('blankDay.no') : '0');
  const as = def ? countsAs(def, today) : words();
  const past = day === 'required' && !edit && isDay(form.firstDay) ? daysInclusive(form.firstDay, today) - 1 : 0;
  const chosen = isBlankDayChosen(form);
  return (
    <section className="ed-blank">
      <h3 id="ed-blank-title">{t('blankDay.title')}</h3>
      <Options
        labelledBy="ed-blank-title"
        describedBy={chosen ? 'ed-blank-why' : undefined}
        value={day}
        onChange={(blankPicked) => change({ blankPicked })}
        options={blankChoices(form).map((value) => ({
          value,
          name: (
            <Named text={t('blankDay.option.' + value, { as })} names={level && value === 'default' ? [level] : []} />
          ),
          line: t('blankDay.line.' + value),
        }))}
      />
      {chosen ? (
        <p id="ed-blank-why">
          <b>{t('blankDay.chosen')}</b> {t('blankDay.chosenWhy')}
        </p>
      ) : null}
      {past > 0 ? <p>{t('blankDay.asksPast', { count: past })}</p> : null}
      <FieldProblems field="blankDay" problems={problems} />
    </section>
  );
}

/** The Log's row for the metric as it would be saved, on today: it can be tried, and nothing is stored. */
export function PreviewCard({
  def,
  today,
  log = new Map(),
  color,
}: {
  def: MetricDef;
  today: Day;
  log?: MetricLog;
  /** Its colour as CSS, in place of the metric's: a category not saved yet. */
  color?: string;
}) {
  const card = cardOf(def, today, readDays(def, today, today, log, today)[0]);
  const trial = useTrial(card);
  if (!card || !trial) return null;
  const { answer, ...row } = trial;
  return (
    <div className="surface rows">
      <MetricRow card={card} {...row} line={rowLine(def, today, answer, logSource(log, today))} color={color} />
    </div>
  );
}

/** The choice for a category made here: not a category's id. */
const NEW = 'new-category';

/** What "Important" does; from the sixth important metric, a word against making everything important (it never
 * blocks the save). */
function ImportantHint({ form, self }: { form: Form; self: string | null }) {
  const others = form.important ? importantOthers(self) : 0;
  return (
    <>
      {t('editor.save.importantHint')}
      <span role="status">
        {others >= TOO_MANY_IMPORTANT ? ' ' + t('editor.save.tooImportant', { count: others }) : ''}
      </span>
    </>
  );
}

/** From this many other important metrics on, the sentence shows (step 5.10: "from the sixth one"). */
const TOO_MANY_IMPORTANT = 5;

/** How many metrics other than `self` are important and still asked for (not archived). */
const importantOthers = (self: string | null): number =>
  (DEFS?.metrics ?? []).filter((d) => d.metric.id !== self && isImportant(d) && !isArchived(d)).length;

/**
 * The category: each live one in use in its order, "Other" where it was put (a metric in it has none), then "New category…",
 * which shows a name box and a colour. That category is saved with the metric, so cancelling leaves none behind.
 */
function CategoryField({ form, change, problems }: Pick<ScreenProps, 'form' | 'change' | 'problems'>) {
  // An archived category only for the metric already in it (an archived one, being edited).
  const categories = DEFS?.categories.filter((c) => c.archived_at === null || c.id === form.categoryId) ?? [];
  const made = form.newCategory && form.categoryId === form.newCategory.id ? form.newCategory : null;
  // A template's group not among the categories yet (step 5.13a): offered by its name, made with the metric.
  const group = form.newCategory?.key ? form.newCategory : null;
  const pick = (value: string) => {
    if (value !== NEW) return change({ categoryId: value || null });
    const next =
      form.newCategory && !form.newCategory.key
        ? form.newCategory
        : { id: newId(), name: '', color: nextCategoryColor() };
    change({ categoryId: next.id, newCategory: next });
    requestAnimationFrame(() => document.getElementById(inputId('new_category'))?.focus());
  };
  const edit = (p: Partial<NonNullable<typeof made>>) => change({ newCategory: { ...made!, ...p } });
  return (
    <>
      <Field field="categoryId" label={t('editor.save.category')} problems={problems}>
        <Select id={inputId('categoryId')} value={made && !made.key ? NEW : (form.categoryId ?? '')} onChange={pick}>
          {categories.map((c) => (
            <Option
              key={c.id}
              value={isOther(c) ? '' : c.id}
              text={categoryLabel(c)}
              mark={<CatDot />}
              style={dotVars(categoryColor(c.id))}
              userText={ownLabel(c)}
            />
          ))}
          {categories.some(isOther) ? null : <Option value="" text={t('common.other')} />}
          {group ? (
            <Option
              value={group.id}
              text={categoryLabel({ ...group, key: group.key ?? null })}
              mark={<CatDot />}
              style={dotVars(isColor(group.color) ? colorVar(group.color) : nextSlotColor())}
            />
          ) : null}
          <Option value={NEW} text={t('editor.save.newCategory')} mark={<UiIcon name="plus" />} />
        </Select>
      </Field>
      {made && !made.key ? (
        <div className="ed-newcat">
          <Field
            field="new_category"
            label={t('editor.save.newCategoryName')}
            hint={t('editor.save.newCategoryHint')}
            problems={problems}
          >
            <TextBox
              field="new_category"
              value={made.name}
              maxLength={MAX_NAME}
              userText
              problems={problems}
              onChange={(name) => edit({ name })}
            />
          </Field>
          <ColorChoice
            name="ed-newcat-color"
            legend={t('editor.save.newCategoryColor')}
            value={made.color}
            onChange={(color) => edit({ color })}
            none={{ label: t('settings.categories.autoColor'), color: nextSlotColor() }}
          />
        </div>
      ) : null}
    </>
  );
}

/**
 * "After…": the metric this one comes after, so once that one is answered on the Log its card says "Next: this one".
 * Any other metric in use, in the Log's order; the one it comes after now stays offered while archived or deleted
 * (its chain is only hidden then), marked so.
 */
function AfterField({
  form,
  change,
  problems,
  self,
}: Pick<ScreenProps, 'form' | 'change' | 'problems'> & { self: string | null }) {
  const groups = activeGroups()
    .map((g) => ({ ...g, metrics: g.metrics.filter((d) => d.metric.id !== self) }))
    .filter((g) => g.metrics.length);
  const current = form.after;
  const hidden =
    current && !groups.some((g) => g.metrics.some((d) => d.metric.id === current))
      ? (DEFS?.metrics.find((d) => d.metric.id === current) ??
        DEFS?.deleted.find((d) => d.def.metric.id === current)?.def)
      : undefined;
  const mark = (d: MetricDef) =>
    d.metric.deleted_at !== null ? t('editor.save.afterDeleted') : isArchived(d) ? t('editor.save.afterArchived') : '';
  return (
    <Field field="after" label={t('editor.save.after')} problems={problems} hint={t('editor.save.afterHint')}>
      <Select
        id={inputId('after')}
        value={current ?? ''}
        onChange={(v) => change({ after: v || null })}
        quiet={!current}
      >
        <Option value="" text={t('editor.save.afterNone')} />
        {groups.map((g) => (
          <MetricGroup key={g.cat.key} label={g.cat.label} metrics={g.metrics} />
        ))}
        {hidden ? <Option value={hidden.metric.id} text={hidden.metric.name + ' · ' + mark(hidden)} /> : null}
      </Select>
    </Field>
  );
}

/** The goal's days judged again: the streak now, the best, the periods met, and the Records rows that change. */
function GoalJudged({ goal }: { goal: GoalPreview }) {
  const line = (label: string, what: 'current' | 'best' | 'met') => (
    <li key={what}>
      <span className="hist-label">{label}:</span> {sideWords(goal.before, what)} → {sideWords(goal.after, what)}
    </li>
  );
  const met = goal.before?.met != null || goal.after?.met != null;
  return (
    <section className="ed-judged" aria-labelledby="ed-judged-head">
      <div className="eyebrow" id="ed-judged-head">
        {t('goalPreview.title')}
      </div>
      <ul className="hist-fields ed-fields">
        {line(t('goalPreview.current'), 'current')}
        {line(t('goalPreview.best'), 'best')}
        {met ? line(t('goalPreview.met'), 'met') : null}
        {goal.records.map((r) => (
          <li key={r.label}>
            <span className="hist-label">{r.label}:</span> {r.before} → {r.after}
          </li>
        ))}
      </ul>
      {goal.restarts ? <p className="hint">{t('goalPreview.restarts')}</p> : null}
    </section>
  );
}
