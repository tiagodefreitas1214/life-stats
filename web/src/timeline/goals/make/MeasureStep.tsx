// The step Measure: how will you know you got there? Five cards, each with its small drawing, and the fields of the chosen
// one in a card under them. It is the one thing of a goal that can't be changed later, and it says so.
import { useEffect, useRef, type ClipboardEvent } from 'react';
import { Field, FieldProblems, inputId, TextBox } from '../../../editor/fields';
import { Fold } from '../../../editor/Fold';
import type { NumberKind } from '../../../goals/defs';
import { ITEMS } from '../../../goals/validate';
import { t } from '../../../i18n';
import { UiIcon } from '../../../icons/UiIcon';
import { MAX_DECIMALS, MAX_NAME, MAX_UNIT } from '../../../metrics/validate';
import type { YearGoalKind } from '../../../model/types';
import { Button, IconButton } from '../../../parts/Button';
import { Choice, Options } from '../../../parts/choices';
import { decimalsOf, newItem, withNumbers, withPasted, type GoalForm, type TimeFormat } from './form';
import { KindDrawing } from './KindDrawing';
import type { StepProps } from './step';

const KINDS: readonly YearGoalKind[] = ['sum', 'value', 'average', 'checklist', 'once'];
const DECIMALS = Array.from({ length: MAX_DECIMALS + 1 }, (_, n) => String(n));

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
          {kind === 'checklist' ? <ListFields {...{ form, change, problems }} /> : null}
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

type FieldsProps = Pick<StepProps, 'form' | 'change' | 'problems'>;

// ------------------------------------------------------------ the kinds written in numbers

/** A number of the goal's: in its unit, or a time. */
function NumberBox(
  p: FieldsProps & { kind: NumberKind; field: 'target' | 'start'; label: string; placeholder?: string },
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

function UnitBox({ form, change, problems, kind }: FieldsProps & { kind: NumberKind }) {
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

/** The decimals and the time, which most goals never touch. An average has its unit here too. */
function MoreFields({ form, change, problems, kind }: FieldsProps & { kind: NumberKind }) {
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
      {f.time === null ? (
        <div className="ed-field">
          <span className="ed-label">{t('goalMaker.decimals')}</span>
          <Choice
            label={t('goalMaker.decimals')}
            value={String(decimalsOf(form, kind))}
            onChange={(n) => set({ decimals: Number(n) })}
            options={DECIMALS.map((value) => ({ value, text: value }))}
          />
          <FieldProblems field="more" problems={problems} />
        </div>
      ) : null}
    </Fold>
  );
}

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

// ------------------------------------------------------------ a list, and yes or no

function ListFields({ form, change, problems }: FieldsProps) {
  const { items, only } = form;
  const count = items.filter((i) => i.name.trim()).length;
  /** The item that takes the focus once it is drawn: a new one, or the one next to what was taken out. */
  const next = useRef<string | null>(null);
  useEffect(() => {
    if (next.current === null) return;
    const box = document.getElementById(inputId('item-' + next.current));
    next.current = null;
    box?.focus();
    box?.scrollIntoView?.({ block: 'nearest' });
  });
  const set = (to: GoalForm['items'], focus?: string) => {
    if (focus) next.current = focus;
    change({ items: to });
  };
  const add = (at: number) => {
    const item = newItem();
    set([...items.slice(0, at), item, ...items.slice(at)], item.id);
  };
  /** Enter goes on to the next one, and from the last one makes another; not from one with nothing in it. */
  const goOn = (at: number) => {
    const after = items[at + 1];
    if (after) document.getElementById(inputId('item-' + after.id))?.focus();
    else if (items[at]!.name.trim() && items.length < ITEMS.max) add(at + 1);
  };
  const takeOut = (at: number) => {
    const left = items.filter((_, i) => i !== at);
    if (!left.length) left.push(newItem());
    set(left, left[Math.min(at, left.length - 1)]!.id);
  };
  const paste = (e: ClipboardEvent, id: string) => {
    const pasted = withPasted(items, id, e.clipboardData.getData('text'));
    if (!pasted) return;
    e.preventDefault();
    const was = new Set(items.map((i) => i.id));
    set(pasted, pasted.filter((i) => !was.has(i.id)).at(-1)!.id);
  };
  return (
    <>
      <ol className="mk-items">
        {items.map((item, at) => (
          <li key={item.id}>
            <div>
              {/* `onPaste` on the line: the box is the creator's own. */}
              <div className="mk-item" onPaste={(e) => paste(e, item.id)}>
                <TextBox
                  field={'item-' + item.id}
                  label={t('goalMaker.item', { n: at + 1 })}
                  value={item.name}
                  onChange={(name) => change({ items: items.map((i) => (i.id === item.id ? { ...i, name } : i)) })}
                  problems={problems}
                  maxLength={MAX_NAME}
                  userText
                  onEnter={() => goOn(at)}
                />
              </div>
              <IconButton
                icon="x"
                label={t('goalMaker.itemOut', { name: item.name.trim() || t('goalMaker.item', { n: at + 1 }) })}
                onClick={() => takeOut(at)}
              />
            </div>
            <FieldProblems field={'item-' + item.id} problems={problems} />
          </li>
        ))}
      </ol>
      <FieldProblems field="items" problems={problems} />
      <Button
        kind="text"
        icon="plus"
        className="mk-add"
        id={inputId('items')}
        disabled={items.length >= ITEMS.max}
        onClick={() => add(items.length)}
      >
        {t('goalMaker.addItem')}
      </Button>
      <div className="mk-asked">
        <Choice
          label={t('goalMaker.asked')}
          value={only === null ? 'all' : 'some'}
          onChange={(value) => change({ only: value === 'all' ? null : '' })}
          options={[
            { value: 'all', text: t('goalMaker.askedAll') },
            { value: 'some', text: t('goalMaker.askedSome') },
          ]}
        />
        {only === null ? null : (
          <div className="ed-field">
            <div className="cr-line">
              <TextBox
                field="only"
                label={t('goalMaker.howMany')}
                value={only}
                onChange={(typed) => change({ only: typed })}
                problems={problems}
                number
              />
              <span>{t('goalMaker.ofItems', { count })}</span>
            </div>
            <FieldProblems field="only" problems={problems} />
          </div>
        )}
      </div>
      <p className="hint">{t('goalMaker.listHint')}</p>
    </>
  );
}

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
