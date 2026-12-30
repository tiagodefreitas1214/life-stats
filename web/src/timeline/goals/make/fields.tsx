// The fields of a year goal's form, which making one and the card that edits it share: its tag, a number in its unit or as a
// time, the unit, the decimals, why it is wanted, and whether it goes to the Timeline.
import { useState, type ReactNode } from 'react';
import { events, yearGoals } from '../../../data';
import { Field, FieldProblems, inputId, SwitchField, TextBox } from '../../../editor/fields';
import { Fold } from '../../../editor/Fold';
import type { NumberKind } from '../../../goals/defs';
import { offeredTags } from '../../../goals/making';
import { t } from '../../../i18n';
import { UiIcon } from '../../../icons/UiIcon';
import { MAX_DECIMALS, MAX_UNIT } from '../../../metrics/validate';
import { MAX_TEXT } from '../../../model/limits';
import { Chip, Choice } from '../../../parts/choices';
import type { YearGoal } from '../../../repository/types';
import { fmtDate } from '../../../util';
import { countTags, tagLabel, TagName, tagsThere } from '../../tags';
import { decimalsOf, tagOf, withNumbers, type GoalForm, type TimeFormat } from './form';
import type { StepProps } from './step';

const DECIMALS = Array.from({ length: MAX_DECIMALS + 1 }, (_, n) => String(n));

export type FieldsProps = Pick<StepProps, 'form' | 'change' | 'problems'>;

/** Its tag: one of the few offered, or of all of them, on a page of their own (`onAll`). A second press takes it off. */
export function TagField({ form, change, onAll }: Omit<FieldsProps, 'problems'> & { onAll: () => void }) {
  // The ones offered keep their places while one after another is chosen.
  const [offered] = useState(() =>
    offeredTags([...events.flatMap((e) => e.tags), ...yearGoals().flatMap((g) => g.tag ?? [])]),
  );
  const chosen = tagOf(form);
  const tags = tagsThere(chosen === null || offered.includes(chosen) ? offered : [chosen, ...offered]);
  return (
    <div className="mk-tags" role="group" aria-labelledby="mk-tag">
      <h3 id="mk-tag">{t('goalMaker.tag')}</h3>
      <div className="tagpick">
        {tags.map((tag) => (
          <Chip key={tag} on={tag === chosen} onClick={() => change({ tag: tag === chosen ? null : tag })}>
            {tag === chosen ? <UiIcon name="check" /> : null}
            <TagName tag={tag} dot={tag !== chosen} />
          </Chip>
        ))}
        <Chip onClick={onAll}>
          <span className="mk-all">{t('goalMaker.allTags', { count: countTags() })}</span>
          <UiIcon name="chevron-right" />
        </Chip>
      </div>
    </div>
  );
}

/** A number of the goal's: in its unit, or a time. */
export function NumberBox(
  p: FieldsProps & { kind: NumberKind; field: 'target' | 'start'; label: ReactNode; placeholder?: string },
) {
  const { form, change, problems, kind, field, label, placeholder } = p;
  const f = form[kind];
  return (
    <Field field={field} label={label} problems={problems} className="mk-number">
      <TextBox
        field={field}
        value={field === 'target' ? f.target : form.value.start}
        onChange={(typed) => change((was) => withNumbers(was, kind, { [field]: typed }))}
        problems={problems}
        placeholder={placeholder}
        number
        time={f.time !== null}
      />
    </Field>
  );
}

export function UnitBox({ form, change, problems, kind }: FieldsProps & { kind: NumberKind }) {
  return (
    <Field field="unit" label={t('goalMaker.unit')} problems={problems}>
      <TextBox
        field="unit"
        value={form[kind].unit}
        onChange={(unit) => change((was) => withNumbers(was, kind, { unit }))}
        problems={problems}
        maxLength={MAX_UNIT}
        placeholder={t('editor.answer.optional')}
        userText
      />
    </Field>
  );
}

/** The decimals and the time, which most goals never touch. An average being made has its unit here too. */
export function MoreFields({ form, change, problems, kind }: FieldsProps & { kind: NumberKind }) {
  const f = form[kind];
  const set = (patch: Partial<GoalForm[NumberKind]>) => change((was) => withNumbers(was, kind, patch));
  const unitHere = kind === 'average';
  return (
    <Fold
      fields={unitHere ? ['more', 'unit'] : ['more']}
      label={t(unitHere ? 'goalMaker.moreUnit' : 'goalMaker.more')}
      problems={problems}
    >
      {unitHere && f.time === null ? <UnitBox {...{ form, change, problems, kind }} /> : null}
      <div className="ed-field">
        <span className="ed-label">{t('goalMaker.time')}</span>
        <Choice
          label={t('goalMaker.time')}
          value={f.time ?? 'none'}
          onChange={(time) => set({ time: time === 'none' ? null : (time as TimeFormat) })}
          options={(['none', 'ms', 'hm'] as const).map((value) => ({ value, text: t('goalMaker.timeIs.' + value) }))}
        />
        {f.time ? <p className="hint">{t('goalMaker.timeHint.' + f.time)}</p> : null}
      </div>
      {f.time === null ? <DecimalsField {...{ form, change, problems, kind }} /> : null}
    </Fold>
  );
}

export function DecimalsField({ form, change, problems, kind }: FieldsProps & { kind: NumberKind }) {
  return (
    <div className="ed-field">
      <span className="ed-label">{t('goalMaker.decimals')}</span>
      <Choice
        label={t('goalMaker.decimals')}
        value={String(decimalsOf(form, kind))}
        onChange={(n) => change((was) => withNumbers(was, kind, { decimals: Number(n) }))}
        options={DECIMALS.map((value) => ({ value, text: value }))}
      />
      <FieldProblems field="more" problems={problems} />
    </div>
  );
}

// ------------------------------------------------------------ why, and the Timeline

/** Why it is wanted. Said to be optional as it is made. */
export function WhyField({
  form,
  change,
  problems,
  goal,
  quiet,
}: FieldsProps & { goal: YearGoal | null; quiet?: boolean }) {
  return (
    <Field
      field="why"
      label={
        <>
          {t('goalMaker.why')} {quiet ? null : <span className="mk-optional">{t('goalMaker.optional')}</span>}
        </>
      }
      problems={problems}
      className="mk-why"
    >
      <TextBox
        field="why"
        value={form.why}
        onChange={(why) => change({ why })}
        problems={problems}
        maxLength={MAX_TEXT}
        placeholder={whyHolder(goal)}
        userText
      />
    </Field>
  );
}

/** Why it is wanted is read when it ends: the box names that month. */
const whyHolder = (goal: YearGoal | null): string =>
  goal?.goal.last_day
    ? t('goalMaker.whyHolder', { month: fmtDate(goal.goal.last_day, { month: 'long' }) })
    : t('goalMaker.whyHolderNoEnd');

/** Whether it goes to the Timeline once it is reached. */
export function TimelineField({ form, change, label }: Omit<FieldsProps, 'problems'> & { label?: string }) {
  const tag = tagOf(form);
  return (
    <section className="surface cr-details mk-timeline" aria-labelledby={inputId('on_timeline') + '-label'}>
      <UiIcon name="milestone" />
      <SwitchField
        field="on_timeline"
        on={form.onTimeline}
        label={label ?? t('goalMaker.timeline')}
        hint={tag === null ? t('goalMaker.timelineHint') : t('goalMaker.timelineTag', { tag: tagLabel(tag) })}
        onChange={(onTimeline) => change({ onTimeline })}
      />
    </section>
  );
}
