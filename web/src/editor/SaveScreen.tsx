// Screen 4: the preview and the last fields. The Log's own card for the metric as it would be created, its line of
// Stats in words, and what is already filled in: required, what a day with nothing logged shows, the category; under
// "More", which way is good, average or total, the first day, a short name and a description. Then what is still in
// the way, and Save (in the dialog's footer).
import { useState } from 'react';
import { DEFS, weekStart } from '../data';
import { t } from '../i18n';
import { MetricCard } from '../log/MetricCard';
import { cardOf, shownOf } from '../log/model';
import { logSource, weekLine } from '../log/week';
import type { MetricDef } from '../metrics/defs';
import { readDays } from '../metrics/reading';
import { MAX_NAME } from '../metrics/validate';
import type { Day, WhenBlank } from '../model/types';
import type { Answer } from '../repository/types';
import { categoryKey } from '../repository/rules';
import { daysInclusive } from '../util';
import { Choice, Field, FieldProblems, inputId, Switch, TextBox } from './fields';
import { blankChoices } from './form';
import { goalLine, statsLine } from './preview';
import type { ScreenProps } from './screen';

/** Something still in the way of saving, in words, and the screen to fix it on. */
export interface Blocker {
  screen: 1 | 2 | 3 | 4;
  text: string;
}

interface SaveProps extends ScreenProps {
  def: MetricDef | null;
  warnings: readonly string[];
  blockers: readonly Blocker[];
  onGo: (screen: 1 | 2 | 3 | 4) => void;
}

export function SaveScreen({ form, change, problems, today, def, warnings, blockers, onGo }: SaveProps) {
  const past = form.required ? daysInclusive(form.firstDay, today) - 1 : 0;
  const categories = DEFS?.categories ?? [];
  return (
    <>
      <section className="ed-preview" aria-label={t('editor.save.preview')}>
        {def ? <PreviewCard def={def} today={today} /> : <div className="hint">{t('editor.save.noPreview')}</div>}
        {def ? (
          <div className="ed-statsline">
            <div>{statsLine(def, new Map(), today)}</div>
            <div className="hint">{goalLine(def, today)}</div>
          </div>
        ) : null}
      </section>

      <Switch
        field="required"
        on={form.required}
        label={t('editor.save.required')}
        hint={
          form.required
            ? past > 0
              ? t('editor.save.asksPast', { count: past })
              : t('editor.save.requiredHint')
            : t('editor.save.optionalHint')
        }
        onChange={(required) => change({ required })}
      />
      {form.required ? null : <BlankField form={form} change={change} problems={problems} />}

      <Field field="categoryId" label={t('editor.save.category')} problems={problems}>
        <select
          id={inputId('categoryId')}
          value={form.categoryId ?? ''}
          onChange={(e) => change({ categoryId: e.currentTarget.value || null })}
        >
          {categories.map((c) => (
            <option key={c.id} value={c.id} data-user-text={c.name ? true : undefined}>
              {c.name || categoryKey(c)}
            </option>
          ))}
          <option value="">{t('common.other')}</option>
        </select>
      </Field>

      <details className="ed-more">
        <summary>{t('editor.save.more')}</summary>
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
          problems={problems}
          hint={t('editor.save.firstDayHint')}
        >
          <input
            type="date"
            id={inputId('firstDay')}
            value={form.firstDay}
            max={today}
            onChange={(e) => e.currentTarget.value && change({ firstDay: e.currentTarget.value })}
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
    </>
  );
}

/** What an optional day with nothing logged shows: the choices the answer offers, in its own words. */
function BlankField({ form, change, problems }: Pick<ScreenProps, 'form' | 'change' | 'problems'>) {
  const choices = blankChoices(form);
  const kind = form.answer === 'number' && form.plusOne ? 'increment' : form.answer;
  const label = (w: WhenBlank) => t('editor.save.blank.' + kind + '_' + w, { level: form.levels[0]?.name ?? '' });
  if (choices.length === 1) {
    return (
      <div className="ed-field">
        <div className="ed-label">{t('editor.save.whenBlank')}</div>
        <div>{label(choices[0]!)}</div>
      </div>
    );
  }
  return (
    <Field field="whenBlank" label={t('editor.save.whenBlank')} problems={problems}>
      <Choice
        field="whenBlank"
        value={form.whenBlank}
        options={choices.map((w) => ({ value: w, label: label(w) }))}
        onChange={(whenBlank) => change({ whenBlank })}
      />
    </Field>
  );
}

/** The Log's card for the metric as it would be created, on today: it can be tried, and nothing is stored. */
export function PreviewCard({ def, today }: { def: MetricDef; today: Day }) {
  const [answer, setAnswer] = useState<Answer | undefined>(undefined);
  const log = new Map();
  const card = cardOf(def, today, readDays(def, today, today, log, today)[0]);
  if (!card) return null;
  const draft = answer === undefined ? {} : { [def.metric.id]: answer };
  return (
    <div className="ed-card">
      <MetricCard
        card={card}
        shown={shownOf(card, draft)}
        touched={answer !== undefined}
        week={weekLine(def, today, answer, logSource(log, today, weekStart()))}
        onChange={setAnswer}
      />
    </div>
  );
}
