// The step Measure: how will you know you got there? Five cards, each with its small drawing, and the fields of the chosen
// one in a card under them. It is the one thing of a goal that can't be changed later, and it says so.
import { FieldProblems, inputId } from '../../../editor/fields';
import { t } from '../../../i18n';
import { UiIcon } from '../../../icons/UiIcon';
import type { YearGoalKind } from '../../../model/types';
import { Choice, Options } from '../../../parts/choices';
import { MoreFields, NumberBox, UnitBox, type FieldsProps } from './fields';
import { withNumbers, type GoalForm } from './form';
import { KindDrawing } from './KindDrawing';
import { ListFields } from './ListFields';
import type { StepProps } from './step';

const KINDS: readonly YearGoalKind[] = ['sum', 'value', 'average', 'checklist', 'once'];

export function MeasureStep({ form, change, problems }: StepProps) {
  const { kind } = form;
  return (
    <>
      <div>
        <div className="cr-answers mk-kinds" role="radiogroup" aria-labelledby="ed-heading">
          {KINDS.map((k, i) => (
            <label key={k} className="cr-answer">
              <input
                type="radio"
                name="ed-kind"
                id={i ? undefined : inputId('kind')}
                value={k}
                checked={kind === k}
                onChange={() => change({ kind: k })}
              />
              <KindDrawing kind={k} />
              <span>
                <b>{t('goalMaker.kind.' + k)}</b> <span>{t('goalMaker.kindHint.' + k)}</span>
              </span>
            </label>
          ))}
        </div>
        <FieldProblems field="kind" problems={problems} />
      </div>
      {kind ? (
        <section key={kind} className="surface cr-details is-chosen" aria-label={t('goalMaker.kind.' + kind)}>
          {kind === 'sum' ? <SumFields {...{ form, change, problems }} /> : null}
          {kind === 'value' ? <ValueFields {...{ form, change, problems }} /> : null}
          {kind === 'average' ? <AverageFields {...{ form, change, problems }} /> : null}
          {kind === 'checklist' ? <ListFields {...{ form, change, problems }} hint={t('goalMaker.listHint')} /> : null}
          {kind === 'once' ? <OnceWords /> : null}
        </section>
      ) : null}
      <p className="hint mk-note">
        <UiIcon name="info" lead />
        {t('goalMaker.fixed')}
      </p>
    </>
  );
}

// ------------------------------------------------------------ the kinds written in numbers

function SumFields(props: FieldsProps) {
  const isTime = props.form.sum.time !== null;
  return (
    <>
      <div className={isTime ? undefined : 'cr-pair'}>
        <NumberBox {...props} kind="sum" field="target" label={t('goalMaker.number')} />
        {isTime ? null : <UnitBox {...props} kind="sum" />}
      </div>
      <p className="hint">{t('goalMaker.sumHint')}</p>
      <MoreFields {...props} kind="sum" />
    </>
  );
}

function ValueFields(props: FieldsProps) {
  const { form, change, problems } = props;
  const { counts, way, start, time } = form.value;
  const set = (patch: Partial<GoalForm['value']>) => change((was) => withNumbers(was, 'value', patch));
  return (
    <>
      <div className={'cr-pair' + (time === null ? ' is-three' : '')}>
        <NumberBox
          {...props}
          kind="value"
          field="start"
          label={t('goalMaker.now')}
          placeholder={counts === 'any' ? t('editor.answer.optional') : undefined}
        />
        <NumberBox {...props} kind="value" field="target" label={t('goalMaker.wanted')} />
        {time === null ? <UnitBox {...props} kind="value" /> : null}
      </div>
      <h3 className="vh" id="mk-counts">
        {t('goalMaker.counts')}
      </h3>
      <Options
        labelledBy="mk-counts"
        value={counts}
        onChange={(value) => set({ counts: value })}
        options={(['end', 'any'] as const).map((value) => ({
          value,
          name: t('goalMaker.count.' + value),
          line: t('goalMaker.countHint.' + value),
        }))}
      />
      {counts === 'any' && !start.trim() ? (
        <div className="ed-field" id={inputId('way')} tabIndex={-1}>
          <span className="ed-label">{t('goalMaker.which')}</span>
          <Choice
            label={t('goalMaker.which')}
            value={way}
            onChange={(value) => set({ way: value })}
            options={(['up', 'down'] as const).map((value) => ({ value, text: t('goalMaker.way.' + value) }))}
          />
          <FieldProblems field="way" problems={problems} />
        </div>
      ) : null}
      <p className="hint">{t('goalMaker.valueHint')}</p>
      <MoreFields {...props} kind="value" />
    </>
  );
}

function AverageFields(props: FieldsProps) {
  const { form, change } = props;
  return (
    <>
      <NumberBox {...props} kind="average" field="target" label={t('goalMaker.averageWanted')} />
      <h3 className="vh" id="mk-better">
        {t('goalMaker.which')}
      </h3>
      <Options
        labelledBy="mk-better"
        value={form.average.way}
        onChange={(way) => change((was) => withNumbers(was, 'average', { way }))}
        options={(['up', 'down'] as const).map((value) => ({
          value,
          name: t('goalMaker.better.' + value),
          line: t('goalMaker.betterHint.' + value),
        }))}
      />
      <p className="hint">{t('goalMaker.averageHint')}</p>
      <MoreFields {...props} kind="average" />
    </>
  );
}

// ------------------------------------------------------------ yes or no

const MARK = '\u0000';
function OnceWords() {
  const [before = '', after = ''] = t('goalMaker.once', { didIt: MARK }).split(MARK);
  return (
    <>
      <p>
        {before}
        <b>{t('yearGoals.didIt')}</b>
        {after}
      </p>
      <p className="hint">{t('goalMaker.onceHint')}</p>
    </>
  );
}
