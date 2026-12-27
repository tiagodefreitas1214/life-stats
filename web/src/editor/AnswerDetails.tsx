// What the chosen answer still needs, in one card: a yes or no's two words; an amount's unit, decimals and how it is
// logged; a rating's ends; the levels in their order. Limits, the step, how it looks on the Log and the words at the
// ends are behind "Limits and step", which opens by itself when something in it is wrong. Editing, a new unit asks
// whether it is the same unit written differently or one of another size; a stored level is retired rather than
// removed; levels in another order, once something is logged, ask whether only their order on screen changes or their
// ranking too.
import { useContext, useId, useState, type ReactNode } from 'react';
import { t } from '../i18n';
import { UiIcon } from '../icons/UiIcon';
import { LEVELS, MAX_DECIMALS, MAX_UNIT } from '../metrics/validate';
import { newId } from '../model/ids';
import { Button, IconButton } from '../parts/Button';
import { Choice, Options } from '../parts/choices';
import { Choice as ListChoice, Field, FieldProblems, inputId, NotesContext, TextBox, type Problems } from './fields';
import {
  blankDay,
  controlQuestion,
  decimalsToFit,
  isTimeAmount,
  liveLevels,
  pickControl,
  type Form,
  type LevelForm,
} from './form';
import type { EditProps } from './screen';

interface DetailsProps {
  form: Form;
  change: (patch: Partial<Form>) => void;
  problems: Problems;
  edit: EditProps | null;
}

export function AnswerDetails(props: DetailsProps) {
  return (
    <section className="surface cr-details" aria-label={t('editor.answer.details')}>
      {props.form.answer === 'bool' ? <YesNoDetails {...props} /> : null}
      {props.form.answer === 'number' ? <AmountDetails {...props} /> : null}
      {props.form.answer === 'scale' ? <RatingDetails {...props} /> : null}
      {props.form.answer === 'level' ? <LevelDetails {...props} /> : null}
    </section>
  );
}

/** A question an edit asks, under the field that made it: each answer with a line of what it does. */
function Asked<T extends string>(p: {
  question: string;
  /** Where its answers' words are: a name and a line each. */
  words: string;
  options: readonly T[];
  value: T | null;
  onChange: (value: T) => void;
}) {
  const id = useId();
  return (
    <div className="cr-asked">
      <h3 id={id}>{p.question}</h3>
      <Options
        labelledBy={id}
        value={p.value}
        onChange={p.onChange}
        options={p.options.map((value) => ({
          value,
          name: t(p.words + value + '.name'),
          line: t(p.words + value + '.line'),
        }))}
      />
    </div>
  );
}

/**
 * Editing an amount whose unit's text changed: the same unit written differently (shown so on every day), or a unit
 * of another size (a new measurement from a day). The planner refuses the edit until it is answered.
 */
function UnitQuestion({ form, edit }: DetailsProps) {
  const was = form.base?.answer;
  if (!edit || !was || was.type !== 'number' || (was.unit ?? '').trim() === form.unit.trim()) return null;
  return (
    <Asked
      question={t('editor.edit.unitQuestion', { was: (was.unit ?? '').trim() || '–', now: form.unit.trim() || '–' })}
      words="editor.edit.unit."
      options={['spelling', 'size']}
      value={edit.choices.unit ?? null}
      onChange={(unit) => edit.choose({ unit })}
    />
  );
}

/**
 * "Limits and step": what most metrics never change, behind a button. It opens by itself while something in it is wrong
 * or the edit does something there, and then stays open: what is being fixed never closes under the user.
 */
function Limits({ fields, label, children, problems }: LimitsProps) {
  const notes = useContext(NotesContext);
  const wrong = fields.some((f) => problems.get(f)?.length);
  const [open, setOpen] = useState(() => fields.some((f) => notes.get(f)?.length));
  const id = useId();
  if (wrong && !open) setOpen(true);
  return (
    <>
      <Button kind="text" className="cr-limits" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        {label}
        <UiIcon name="chevron-down" />
      </Button>
      <div id={id} className="cr-limits-body" hidden={!open}>
        {children}
      </div>
    </>
  );
}
interface LimitsProps extends Pick<DetailsProps, 'problems'> {
  /** The fields in it. */
  fields: readonly string[];
  label: string;
  children: ReactNode;
}

/**
 * How the question looks on the Log: a bar, a number, or a button per value. One comes already picked, by how many
 * values the range has, and the row to try shows each as it is picked. Asked only where there is a choice.
 */
function ControlQuestion({ form, change, problems }: DetailsProps) {
  const question = controlQuestion(form);
  if (!question) return null;
  return (
    <div className="ed-field">
      <span className="ed-label">{t('editor.answer.control')}</span>
      <Choice
        label={t('editor.answer.control')}
        value={question.picked}
        options={question.choices.map((value) => ({ value, text: t('editor.answer.controls.' + value) }))}
        onChange={(control) => change(pickControl(form, control))}
      />
      <FieldProblems field="control" problems={problems} />
    </div>
  );
}

function YesNoDetails({ form, change, problems }: DetailsProps) {
  const words = [
    ['yesLabel', t('log.done')],
    ['noLabel', t('log.notDone')],
  ] as const;
  // Not on one that must be answered, nor with both words: there a no is answered too.
  const tapped = blankDay(form) === 'default' && !(form.yesLabel.trim() && form.noLabel.trim());
  return (
    <>
      <div className="cr-pair">
        {words.map(([field, placeholder]) => (
          <Field key={field} field={field} label={t('editor.answer.' + field)} problems={problems}>
            <TextBox
              field={field}
              value={form[field]}
              onChange={(text) => change({ [field]: text })}
              problems={problems}
              placeholder={placeholder}
              userText
              maxLength={30}
            />
          </Field>
        ))}
      </div>
      {tapped ? <p className="hint">{t('log.yesNoHelp')}</p> : null}
    </>
  );
}

function AmountDetails(props: DetailsProps) {
  const { form, change, problems } = props;
  const hm = isTimeAmount(form);
  // Leaving the step or "Each +1 adds", Decimals rises to what it needs: every value − and + reach can be saved.
  const leave = () => {
    const fit = decimalsToFit(form);
    if (fit) change(fit);
  };
  // "As typed" only for a metric stored so: a new one picks how many.
  const asTyped = form.decimals === null || form.base?.answer.decimals === null;
  const decimals = [
    ...(asTyped ? [{ value: '', label: t('editor.answer.decimalsAny') }] : []),
    ...Array.from({ length: MAX_DECIMALS + 1 }, (_, i) => ({
      value: String(i),
      label: t('editor.answer.decimalsN', { count: i }),
    })),
  ];
  return (
    <>
      <div className="cr-pair">
        <Field field="unit" label={t('editor.answer.unit')} problems={problems}>
          <TextBox
            field="unit"
            value={form.unit}
            onChange={(unit) => change({ unit })}
            problems={problems}
            maxLength={MAX_UNIT}
            userText
            placeholder={t('editor.answer.unitPlaceholder')}
          />
        </Field>
        <Field field="decimals" label={t('editor.answer.decimals')} problems={problems}>
          <ListChoice
            field="decimals"
            value={form.decimals === null ? '' : String(form.decimals)}
            options={decimals}
            onChange={(v) => change({ decimals: v === '' ? null : Number(v) })}
          />
        </Field>
      </div>
      <UnitQuestion {...props} />
      <div className="ed-field">
        <span className="ed-label">{t('editor.answer.input')}</span>
        <Choice
          label={t('editor.answer.input')}
          value={form.plusOne ? 'plusOne' : 'typed'}
          options={(['typed', 'plusOne'] as const).map((value) => ({ value, text: t('editor.answer.' + value) }))}
          onChange={(v) => change({ plusOne: v === 'plusOne' })}
        />
        <FieldProblems field="plusOne" />
      </div>
      {form.plusOne ? (
        <Field field="increment" label={t('editor.answer.increment')} problems={problems}>
          <TextBox
            field="increment"
            number
            value={form.increment}
            onChange={(increment) => change({ increment })}
            onLeave={leave}
            problems={problems}
          />
        </Field>
      ) : null}
      <Limits
        fields={['min', 'max', 'amountStep', 'control']}
        label={t(form.plusOne ? 'editor.answer.limitsOnly' : 'editor.answer.limits')}
        problems={problems}
      >
        <div className="cr-pair">
          {(['min', 'max'] as const).map((field) => (
            <Field key={field} field={field} label={t('editor.answer.' + field)} problems={problems}>
              <TextBox
                field={field}
                number
                value={form[field]}
                onChange={(text) => change({ [field]: text })}
                problems={problems}
                placeholder={t('editor.answer.noLimit')}
              />
            </Field>
          ))}
        </div>
        {form.plusOne ? null : (
          <Field
            field="amountStep"
            label={t('editor.answer.step')}
            problems={problems}
            hint={t('editor.answer.stepHint')}
          >
            <TextBox
              field="amountStep"
              number
              time={hm}
              value={form.amountStep}
              onChange={(amountStep) => change({ amountStep })}
              onLeave={leave}
              problems={problems}
              placeholder={hm ? '1:00' : '1'}
            />
          </Field>
        )}
        <ControlQuestion {...props} />
      </Limits>
    </>
  );
}

function RatingDetails(props: DetailsProps) {
  const { form, change, problems } = props;
  const { low, high, step } = form;
  const box = (field: 'low' | 'high' | 'step', placeholder?: string) => (
    <Field field={field} label={t('editor.answer.' + field)} problems={problems}>
      <TextBox
        field={field}
        number
        value={form[field]}
        onChange={(text) => change({ [field]: text })}
        problems={problems}
        placeholder={placeholder}
      />
    </Field>
  );
  return (
    <>
      <p className="cr-range">{t('editor.answer.range', { low, high, step: step.trim() || '1' })}</p>
      <Limits
        fields={['low', 'high', 'step', 'control', 'lowLabel', 'highLabel']}
        label={t('editor.answer.limits')}
        problems={problems}
      >
        <div className="cr-pair is-three">
          {box('low')}
          {box('high')}
          {box('step', '1')}
        </div>
        <ControlQuestion {...props} />
        <div className="cr-pair">
          {(['lowLabel', 'highLabel'] as const).map((field) => (
            <Field key={field} field={field} label={t('editor.answer.' + field)} problems={problems}>
              <TextBox
                field={field}
                value={form[field]}
                onChange={(text) => change({ [field]: text })}
                problems={problems}
                userText
                maxLength={30}
                placeholder={t('editor.answer.optional')}
              />
            </Field>
          ))}
        </div>
      </Limits>
    </>
  );
}

/**
 * The levels in order: each with a name and an optional description, moved up or down, removed, or added. Editing, a
 * stored level is retired instead (the days that used it keep it) and can be offered again.
 */
function LevelDetails({ form, change, problems, edit: editing }: DetailsProps) {
  const levels = form.levels;
  const stored = new Set(form.base?.levels.map((l) => l.id) ?? []);
  const offered = liveLevels(form).length;
  const set = (next: LevelForm[]) => change({ levels: next });
  const edit = (i: number, patch: Partial<LevelForm>) => set(levels.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const move = (i: number, by: -1 | 1) => {
    const next = levels.slice();
    [next[i], next[i + by]] = [next[i + by]!, next[i]!];
    set(next);
  };
  return (
    <>
      <div>
        <h3 id="ed-levels-label">{t('editor.answer.levels')}</h3>
        <p className="hint">{t('editor.answer.levelsHint')}</p>
      </div>
      <ol className="ed-levels" aria-labelledby="ed-levels-label">
        {levels.map((l, i) => {
          const field = 'level:' + l.id;
          const n = i + 1;
          return (
            <li key={l.id} className={l.retired ? 'retired' : undefined}>
              {l.retired ? <div className="hint">{t('editor.answer.levelRetired')}</div> : null}
              <div className="ed-levelrow">
                <TextBox
                  field={field}
                  value={l.name}
                  onChange={(name) => edit(i, { name })}
                  problems={problems}
                  userText
                  maxLength={40}
                  label={t('editor.answer.levelName', { n })}
                />
                <TextBox
                  field={field + '-hint'}
                  value={l.hint}
                  onChange={(hint) => edit(i, { hint })}
                  problems={problems}
                  userText
                  maxLength={80}
                  label={t('editor.answer.levelDescription', { n })}
                  placeholder={t('editor.answer.levelHintPlaceholder')}
                />
                <IconButton
                  icon="arrow-up"
                  label={t('editor.answer.levelUp', { n })}
                  disabled={i === 0}
                  onClick={() => move(i, -1)}
                />
                <IconButton
                  icon="arrow-down"
                  label={t('editor.answer.levelDown', { n })}
                  disabled={i === levels.length - 1}
                  onClick={() => move(i, 1)}
                />
                {!stored.has(l.id) ? (
                  <IconButton
                    icon="x"
                    label={t('editor.answer.levelRemove', { n })}
                    disabled={offered <= LEVELS.min}
                    onClick={() => set(levels.filter((_, j) => j !== i))}
                  />
                ) : l.retired ? (
                  <Button
                    kind="text"
                    aria-label={t('editor.answer.levelBackN', { n })}
                    onClick={() => edit(i, { retired: false })}
                  >
                    {t('editor.answer.levelBack')}
                  </Button>
                ) : (
                  <Button
                    kind="text"
                    aria-label={t('editor.answer.levelRetireN', { n })}
                    disabled={offered <= LEVELS.min}
                    onClick={() => edit(i, { retired: true })}
                  >
                    {t('editor.answer.levelRetire')}
                  </Button>
                )}
              </div>
              <FieldProblems field={field} problems={problems} />
            </li>
          );
        })}
      </ol>
      <FieldProblems field="levels" problems={problems} />
      <Button
        kind="text"
        icon="plus"
        id={inputId('levels')}
        disabled={offered >= LEVELS.max}
        onClick={() => set([...levels, { id: newId(), name: '', hint: '', retired: false, key: null }])}
      >
        {t('editor.answer.addLevel')}
      </Button>
      {editing?.hasValues && reordered(form) ? (
        <Asked
          question={t('editor.edit.orderQuestion')}
          words="editor.edit.order."
          options={['screen', 'ranking']}
          value={editing.choices.levelOrder ?? 'screen'}
          onChange={(levelOrder) => editing.choose({ levelOrder })}
        />
      ) : null}
    </>
  );
}

/** True when the stored levels are in another order on screen than in the metric. */
function reordered(form: Form): boolean {
  const base = form.base?.levels ?? [];
  const ids = new Set(base.map((l) => l.id));
  return (
    base.map((l) => l.id).join() !==
    form.levels
      .filter((l) => ids.has(l.id))
      .map((l) => l.id)
      .join()
  );
}
