// The Goal step: cards for what the user wants of the metric, then how it is counted, in buttons side by side, and one
// sentence to fill in, with the ideal under it. Only what the answer allows is drawn (goalForm.ts). Under it, how the
// goal will look on the Log, on a made-up day (goalLook.ts).
import { useMemo, type ReactNode } from 'react';
import { UiIcon } from '../icons/UiIcon';
import { t } from '../i18n';
import { lineText } from '../log/line';
import { RowDrawing } from '../log/MetricRow';
import type { MetricDef } from '../metrics/defs';
import { Button } from '../parts/Button';
import { Chip, Choice } from '../parts/choices';
import { Option, Select } from '../parts/Select';
import { weekdayAbbr, WEEKDAYS } from '../util';
import { Choice as ListChoice, FieldProblems, inputId, SwitchField, TextBox, type Problems } from './fields';
import { betterConflict, summaryConflict, unitOf, type Form } from './form';
import {
  cardsOf,
  countingOf,
  countingsOf,
  countsDays,
  limitOf,
  unsaidGoal,
  type GoalCard,
  type GoalPeriodChoice,
  type Limit,
  type WhichDays,
} from './goalForm';
import { goalLook } from './goalLook';
import { typed } from './numbers';
import { goalSaid } from './preview';
import type { ScreenProps } from './screen';

interface GoalScreenProps extends ScreenProps {
  /** The metric as it would be saved; null while something in the form isn't right. */
  def: MetricDef | null;
}

export function GoalScreen({ form, change, problems, today, def }: GoalScreenProps) {
  const cards: (GoalCard | null)[] = [...cardsOf(form.answer), null];
  const unsaid = unsaidGoal(form) !== null;
  return (
    <>
      {unsaid && def ? (
        <p className="surface cr-unsaid">{t('editor.goal.unsaid', { goal: goalSaid(def, today) ?? '' })}</p>
      ) : null}
      <div className="cr-answers cr-goals" role="radiogroup" aria-labelledby="ed-heading">
        {cards.map((card) => (
          <label key={card} className="cr-answer">
            <input
              type="radio"
              name="ed-goal"
              checked={!unsaid && form.goal === card}
              onChange={() => change({ goal: card })}
            />
            <GoalDrawing card={card} />
            <span className="cr-card-words">
              <b>{t('editor.goal.card.' + (card ?? 'observe') + '.name')}</b>
              <span>{t('editor.goal.card.' + (card ?? 'observe') + '.line')}</span>
            </span>
          </label>
        ))}
      </div>
      <FieldProblems field="goal" problems={problems} />
      {form.goal ? (
        <section className="surface cr-details is-chosen" aria-label={t('editor.goal.card.' + form.goal + '.name')}>
          {form.goal === 'none' ? (
            <SwitchField
              field="strict"
              on={form.strict}
              label={t('editor.goal.strict')}
              hint={t('editor.goal.strictHint')}
              onChange={(strict) => change({ strict })}
            />
          ) : (
            <Sentence form={form} change={change} problems={problems} />
          )}
        </section>
      ) : null}
      <Questions form={form} change={change} />
      {form.goal ? <Look def={def} today={today} /> : null}
    </>
  );
}

/** What each card asks for, still and small: a ring to fill, one to leave open, a stretch, none, and just a point. */
function GoalDrawing({ card }: { card: GoalCard | null }) {
  const ring = <circle className="track" cx="21" cy="21" r="18" />;
  return (
    <svg className="cr-goal-drawing" viewBox="0 0 42 42" aria-hidden="true">
      {card === 'reach' || card === 'under' ? (
        <>
          {ring}
          <circle
            className="line"
            cx="21"
            cy="21"
            r="18"
            pathLength="100"
            strokeDasharray={card === 'reach' ? '75 100' : '25 100'}
            transform="rotate(-90 21 21)"
          />
        </>
      ) : null}
      {card === 'none' ? (
        <>
          {ring}
          <path className="line" d="m11 11 20 20" />
        </>
      ) : null}
      {card === 'between' ? (
        <>
          <path className="track" d="M3 21h36" />
          <path className="line" d="M12 21h18M12 11v20M30 11v20" />
        </>
      ) : null}
      {card === null ? (
        <>
          <path className="track" d="M3 21h36" />
          <circle className="full" cx="21" cy="21" r="5" />
        </>
      ) : null}
    </svg>
  );
}

/**
 * Where the goal says otherwise than a choice the user made: which way is good, or how Stats sums the metric up.
 * Nothing changes until the user answers; keeping their choice stops the question.
 */
function Questions({ form, change }: Pick<ScreenProps, 'form' | 'change'>) {
  const better = betterConflict(form);
  const summary = summaryConflict(form);
  const way = (b: string) => t('editor.goal.way.' + b);
  const sum = (s: string) => t('editor.goal.sum.' + s);
  return (
    <>
      {better ? (
        <div className="surface cr-question" role="group" aria-labelledby="ed-better-question">
          <p id="ed-better-question">
            {t('editor.goal.betterQuestion', { better: way(form.better), goal: way(better) })}
          </p>
          <div className="cr-question-ways">
            <Button onClick={() => change({ better })}>{t('editor.goal.betterChange', { goal: way(better) })}</Button>
            <Button onClick={() => change({ betterKept: better })}>
              {t('editor.goal.betterKeep', { better: way(form.better) })}
            </Button>
          </div>
        </div>
      ) : null}
      {summary ? (
        <div className="surface cr-question" role="group" aria-labelledby="ed-summary-question">
          <p id="ed-summary-question">
            {t('editor.goal.summaryQuestion', { summary: sum(form.summary), goal: sum(summary) })}
          </p>
          <div className="cr-question-ways">
            <Button onClick={() => change({ summary })}>
              {t('editor.goal.summaryChange', { goal: sum(summary) })}
            </Button>
            <Button onClick={() => change({ summaryKept: summary })}>
              {t('editor.goal.summaryKeep', { summary: sum(form.summary) })}
            </Button>
          </div>
        </div>
      ) : null}
    </>
  );
}

/** The goal's ring and line as the Log has them, on a made-up day; while the sentence isn't whole, what it waits for. */
function Look({ def, today }: { def: MetricDef | null; today: string }) {
  const line = useMemo(() => def && goalLook(def, today), [def, today]);
  return (
    <section className="cr-look" aria-labelledby="cr-look">
      {line ? <RowDrawing line={line} icon={def!.metric.icon} /> : <GoalDrawing card={null} />}
      <span>
        <b id="cr-look">{t('editor.goal.look')}</b>
        <span>{line ? lineText(line) : t('editor.goal.lookWaits')}</span>
      </span>
    </section>
  );
}

// ------------------------------------------------------------ the sentence

type SentenceProps = Pick<ScreenProps, 'form' | 'change' | 'problems'>;

/** One line of the sentence, and what is wrong in it. */
function Line({ fields, problems, children }: { fields: string[]; problems: Problems; children: ReactNode }) {
  return (
    <>
      <div className="cr-line">{children}</div>
      {fields.map((field) => (
        <FieldProblems key={field} field={field} problems={problems} />
      ))}
    </>
  );
}

/** How the goal is counted, where there is a choice, then its sentence: "At least 4 days a week". */
function Sentence(props: SentenceProps) {
  const { form, change, problems } = props;
  const countings = countingsOf(form);
  const counting = countingOf(form);
  const days = countsDays(form);
  return (
    <>
      {countings.length > 1 ? (
        <div className="ed-field cr-counting">
          <span className="ed-label">{t('editor.goal.counting')}</span>
          <Choice
            label={t('editor.goal.counting')}
            value={counting}
            options={countings.map((value) => ({ value, text: t('editor.goal.countings.' + value) }))}
            onChange={(value) => change({ counting: value })}
          />
        </div>
      ) : null}
      {form.answer === 'bool' && form.goal === 'reach' ? <WhichDaysLine {...props} /> : null}
      {days ? <DaysLines {...props} /> : null}
      {!days && form.answer !== 'bool' ? (
        <>
          <Line fields={form.answer === 'level' ? ['level'] : ['target', 'targetHigh']} problems={problems}>
            {form.goal === 'between' ? (
              <>
                <span>{t('editor.goal.from')}</span>
                <NumberBox {...props} field="target" label={t('editor.goal.low')} />
                <span>{t('editor.goal.to')}</span>
                <NumberBox {...props} field="targetHigh" label={t('editor.goal.high')} />
              </>
            ) : (
              <>
                <span>{t(limitOf(form) === 'at_least' ? 'editor.goal.atLeast' : 'editor.goal.atMost')}</span>
                <Amount {...props} />
              </>
            )}
            {counting === 'total' ? <Unit form={form} /> : <Unit form={form} aDay />}
            {counting === 'total' || counting === 'average' ? <PeriodList {...props} /> : null}
          </Line>
          {counting === 'day' ? <WhichDaysLine {...props} /> : null}
        </>
      ) : null}
      <IdealLine {...props} />
    </>
  );
}

/** "At least 4 days a week", and for anything but a yes, "A day counts with 20 min or more". */
function DaysLines(props: SentenceProps) {
  const { form, change, problems } = props;
  return (
    <>
      <Line fields={['daysCount']} problems={problems}>
        <span>{t(limitOf(form) === 'at_least' ? 'editor.goal.atLeast' : 'editor.goal.atMost')}</span>
        <NumberBox {...props} field="daysCount" label={t('editor.goal.daysCount')} />
        <span>{t('editor.goal.daysWord', { count: typed(form.daysCount) || 0 })}</span>
        <PeriodList {...props} />
      </Line>
      {form.answer === 'bool' ? null : (
        <Line fields={['target', 'level']} problems={problems}>
          <span>{t('editor.goal.dayCounts')}</span>
          <Amount {...props} />
          <Unit form={form} />
          <ListChoice<Limit>
            field="condition"
            label={t('editor.goal.condition')}
            value={form.condition}
            options={[
              { value: 'at_least', label: t('editor.goal.orMore') },
              { value: 'at_most', label: t('editor.goal.orLess') },
            ]}
            onChange={(condition) => change({ condition })}
          />
        </Line>
      )}
    </>
  );
}

/** The goal's number, or its level. */
const Amount = (props: SentenceProps) =>
  props.form.answer === 'level' ? (
    <LevelList {...props} field="level" label={t('editor.goal.level')} />
  ) : (
    <NumberBox {...props} field="target" label={t('editor.goal.target')} />
  );

type NumberField = 'target' | 'targetHigh' | 'ideal' | 'daysCount' | 'everyDays';
function NumberBox({ form, change, problems, field, label }: SentenceProps & { field: NumberField; label: string }) {
  return (
    <TextBox
      field={field}
      number
      value={form[field]}
      label={label}
      problems={problems}
      onChange={(text) => change({ [field]: text })}
    />
  );
}

function LevelList({ form, change, field, label }: SentenceProps & { field: 'level' | 'idealLevel'; label: string }) {
  const optional = field === 'idealLevel';
  // One not offered any more stays in the list while the goal is on it.
  const levels = form.levels.filter((l) => !l.retired || l.id === form[field]);
  return (
    <Select
      id={inputId(field)}
      label={label}
      value={form[field] ?? ''}
      onChange={(id) => change({ [field]: id || null })}
      quiet={optional && !form[field]}
      userText
    >
      {optional ? <Option value="" text={t('editor.goal.noIdeal')} /> : null}
      {levels.map((l) => (
        <Option key={l.id} value={l.id} text={l.name} userText />
      ))}
    </Select>
  );
}

/** "min", or "min a day"; a rating or a level has no unit, and an average of one says no day. */
function Unit({ form, aDay = false }: { form: Form; aDay?: boolean }) {
  const unit = unitOf(form);
  const per = !aDay ? '' : form.answer === 'number' || countingOf(form) === 'day' ? t('goal.per.day') : '';
  const onAverage = aDay && !per ? t('editor.goal.onAverage') : '';
  if (!unit && !per && !onAverage) return null;
  return (
    <span>
      {unit ? <span data-user-text>{unit}</span> : null}
      {unit && per ? ' ' : null}
      {per || onAverage}
    </span>
  );
}

/** "a week", or "each week" after an average; a number of days has no year. */
function PeriodList({ form, change }: SentenceProps) {
  const counting = countingOf(form);
  const periods: GoalPeriodChoice[] = counting === 'days' ? ['week', 'month'] : ['week', 'month', 'year'];
  const words = counting === 'average' ? 'goal.each.' : 'goal.per.';
  return (
    <ListChoice<GoalPeriodChoice>
      field="period"
      label={t('editor.goal.period')}
      value={form.period}
      options={periods.map((value) => ({ value, label: t(words + value) }))}
      onChange={(period) => change({ period })}
    />
  );
}

/** Every day, set weekdays or every N days; for a yes or no, a number of days a week or month too. */
function WhichDaysLine(props: SentenceProps) {
  const { form, change, problems } = props;
  const each: WhichDays[] = ['every', 'weekdays', 'every_n'];
  const options = form.answer === 'bool' ? (['count', ...each] as const) : each;
  return (
    <>
      <Line fields={form.which === 'every_n' ? ['everyDays'] : []} problems={problems}>
        <label htmlFor={inputId('which')}>{t('editor.goal.which')}</label>
        <ListChoice<WhichDays>
          field="which"
          value={form.which}
          options={options.map((value) => ({ value, label: t('editor.goal.whichDays.' + value) }))}
          onChange={(which) => change({ which })}
        />
        {form.which === 'every_n' ? (
          <span className="cr-together">
            <span>{t('editor.goal.every')}</span>
            <NumberBox {...props} field="everyDays" label={t('editor.goal.everyDays')} />
            <span>{t('editor.goal.daysWord', { count: typed(form.everyDays) || 0 })}</span>
          </span>
        ) : null}
      </Line>
      {form.which === 'weekdays' ? (
        <div>
          <div className="cr-weekdays" role="group" aria-label={t('editor.goal.weekdays')} id={inputId('weekdays')}>
            {WEEKDAYS.map((i) => (
              <Chip
                key={i}
                on={(form.weekdays & (1 << i)) !== 0}
                onClick={() => change({ weekdays: form.weekdays ^ (1 << i) })}
              >
                {weekdayAbbr(i)}
              </Chip>
            ))}
          </div>
          <FieldProblems field="weekdays" problems={problems} />
        </div>
      ) : null}
      {form.which === 'every' ? <p className="hint">{t('editor.goal.whichHint')}</p> : null}
    </>
  );
}

/** The ideal, only where the goal can have one: beyond it, in the same words. */
function IdealLine(props: SentenceProps) {
  const { form, problems } = props;
  const days = countsDays(form);
  if (form.goal === 'between' || (form.answer === 'bool' && !days)) return null;
  const level = form.answer === 'level' && !days;
  return (
    <div className="cr-ideal">
      <Line fields={level ? ['idealLevel'] : ['ideal']} problems={problems}>
        <UiIcon name="star" />
        <label htmlFor={inputId(level ? 'idealLevel' : 'ideal')}>{t('editor.goal.ideal')}</label>
        {level ? (
          <LevelList {...props} field="idealLevel" label={t('editor.goal.ideal')} />
        ) : (
          <NumberBox {...props} field="ideal" label={t(days ? 'editor.goal.idealDays' : 'editor.goal.ideal')} />
        )}
        {days ? (
          <span>
            {t('editor.goal.daysWord', { count: typed(form.ideal) || 0 })} {t('goal.per.' + form.period)}
          </span>
        ) : countingOf(form) === 'total' ? (
          <span>
            <span data-user-text>{unitOf(form)}</span> {t('goal.per.' + form.period)}
          </span>
        ) : (
          <Unit form={form} aDay />
        )}
      </Line>
      <p className="hint">{t('editor.goal.idealHint')}</p>
    </div>
  );
}
