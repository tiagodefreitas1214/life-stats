// What most metrics never need: the colour, which way is good, how Stats sums an amount up, the first day, a short name,
// a description and the metric it comes after. On the step Save they are behind "Colour, first day and more".
import { DEFS, activeGroups, isArchived } from '../data';
import { t } from '../i18n';
import type { MetricDef } from '../metrics/defs';
import { MAX_NAME } from '../metrics/validate';
import { Choice } from '../parts/choices';
import { DateBox } from '../parts/DateField';
import { isDay } from '../parts/readDate';
import { Option, Select } from '../parts/Select';
import { MetricGroup } from '../stats/MetricPick';
import { ColorField } from './ColorField';
import { Field, FieldProblems, inputId, NO_PROBLEMS, TextBox } from './fields';
import type { ScreenProps } from './screen';

interface MoreProps extends Pick<ScreenProps, 'form' | 'change' | 'problems' | 'today'> {
  /** The category's colour as CSS, for "The category's colour". */
  ofCategory: string;
  /** Editing: the metric's id, which can't come after itself. */
  self: string | null;
}

/** The fields drawn here: a mistake in one of them opens the fold they are in. */
export const MORE_FIELDS = ['color', 'better', 'summary', 'firstDay', 'shortName', 'hint', 'after'] as const;

export function MoreFields({ form, change, problems, today, ofCategory, self }: MoreProps) {
  return (
    <>
      <ColorField
        value={form.color}
        onChange={(color) => change({ color })}
        categoryColor={ofCategory}
        problems={problems}
      />
      <div className="ed-field">
        <span className="ed-label">{t('editor.save.betterLabel')}</span>
        <Choice
          label={t('editor.save.betterLabel')}
          value={form.better}
          options={(['higher', 'lower', 'neither'] as const).map((value) => ({
            value,
            text: t('editor.save.better.' + value),
          }))}
          onChange={(better) => change({ better })}
        />
        <FieldProblems field="better" problems={problems} />
      </div>
      {form.answer === 'number' ? (
        <div className="ed-field">
          <span className="ed-label">{t('editor.save.summary')}</span>
          <Choice
            label={t('editor.save.summary')}
            value={form.summary}
            options={[
              { value: 'average', text: t('editor.save.summary_average') },
              { value: 'total', text: t('editor.save.summary_total') },
            ]}
            onChange={(summary) => change({ summary })}
          />
          <FieldProblems field="summary" problems={problems} />
        </div>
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
      <Field field="hint" label={t('editor.save.hint')} problems={problems}>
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
      <AfterField form={form} change={change} problems={problems} self={self} />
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
