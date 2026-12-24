// How a metric is answered on its row of the Log (design.md, "Answering on the Log"), as measured on the open day. RowEnd
// is what the row ends in: one tap (a tick, +1), two words, or a button that opens the row; RowPanel is what opens: a
// bar, the number to type with its − and +, or a button for each value or level. Each shows what `shown` holds and
// reports an answer through `onChange`; saving is the session's job. A default or a kept last value is only shown: the
// check keeps it for the day, and nothing is stored before that.
import { useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { t } from '../i18n';
import type { MetricVersionRow } from '../model/types';
import { Bar } from '../parts/Bar';
import { Button, IconButton } from '../parts/Button';
import { Chip, Tick } from '../parts/choices';
import { RowButton, TapButtons, type Widest } from '../parts/RowButton';
import { tidy } from '../repository/save';
import type { Answer } from '../repository/types';
import { fmt, inputNumber, isHM, numShort, parseNumber } from '../util';
import {
  answerWords,
  clamp,
  digitsOf,
  isAnswered,
  ratingValues,
  readout,
  readoutEnds,
  saidOf,
  sliderStart,
  snap,
  spokenLevel,
  stepBy,
  stepOf,
  widestAmount,
  type Card,
  type HowAnswered,
  type Shown,
  type TapControl,
} from './model';

export interface AnswerProps {
  card: Card;
  how: HowAnswered;
  shown: Shown;
  /** True once the day's answer was touched: what it said before no longer applies. */
  touched: boolean;
  open: boolean;
  onOpen: () => void;
  /** Close the row, the focus back on its button. */
  onClose: () => void;
  onChange: (answer: Answer) => void;
  /** An answer that says all there is to say (a word, a level, one of a few values): the row closes with it. */
  onPick: (answer: Answer) => void;
  /** A +1 metric on the Log: its taps not written yet, and what +1 and Undo +1 do. A preview's +1 adds to its total. */
  tapping?: TapControl;
}

// ------------------------------------------------------------ the end of the row

export function RowEnd(p: AnswerProps) {
  const { card, how, shown, open } = p;
  const { answer, shows, spoken } = saidOf(card, shown, p.touched);
  if (how === 'tick') return <OneTap {...p} />;
  if (how === 'tap') return <Taps {...p} />;
  if (how === 'words' && answer === null && !open) return <TwoWords {...p} />;
  const button = {
    metric: card.def.metric.name,
    version: card.version,
    answer,
    shows,
    spoken,
    open,
    onClick: open ? () => keepAndClose(p) : p.onOpen,
  };
  if (!open || how === 'words' || how === 'levels' || how === 'values') return <RowButton {...button} />;
  if (how === 'bar') return <BarNumber {...p} />;
  return (
    <WhileTyping version={card.version} value={shown.value ?? shown.hint?.value ?? 0}>
      {(widest) => <RowButton {...button} widest={widest} />}
    </WhileTyping>
  );
}

/** The check of an open row. What a day with nothing logged shows (a default, the last value) is kept for this day. */
function keepAndClose({ shown, onPick, onClose }: AnswerProps) {
  const { hint } = shown;
  if (isAnswered(shown) || !hint) return onClose();
  if (hint.level !== null) return onPick({ level: hint.level });
  return hint.value !== null ? onPick({ value: hint.value }) : onClose();
}

/** The room a number keeps while it changes: a digit more than it opened with, and more only if it needs it. */
function WhileTyping({
  version,
  value,
  children,
}: {
  version: MetricVersionRow;
  value: number;
  children: (widest: Widest) => ReactNode;
}) {
  const now = digitsOf(value);
  const [digits, setDigits] = useState(Math.max(2, now + 1));
  if (now > digits) setDigits(now);
  return children(widestAmount(version, version.max === null ? digits : digitsOf(version.max)));
}

/** One tap is a yes, another takes it back: the no of a day without one is worked out, never stored. */
function OneTap({ card, shown, onChange }: AnswerProps) {
  return (
    <Tick
      on={shown.value === 1}
      label={t('row.named', { word: answerWords(card.version).yes, metric: card.def.metric.name })}
      onChange={(on) => onChange(on ? { value: 1 } : null)}
    />
  );
}

/** A yes and a no, each with its word; what a day with nothing logged counts as is in quiet text. */
function TwoWords({ card, shown, onPick, how }: AnswerProps) {
  const words = answerWords(card.version);
  const word = (n: 0 | 1) => (
    <Button
      aria-pressed={shown.value === n}
      className={how === 'words' && shown.value === null && shown.hint?.value === n ? 'is-default' : undefined}
      data-user-text={(n === 1 ? words.own.yes : words.own.no) || undefined}
      onClick={() => onPick(shown.value === n ? null : { value: n })}
    >
      {n === 1 ? words.yes : words.no}
    </Button>
  );
  return (
    <div className="picks" role="group" aria-label={card.def.metric.name} data-user-text>
      {word(1)}
      {word(0)}
    </div>
  );
}

/**
 * A metric counted with +1: the day's total, which opens the row to type it, and "+1" (its own step). Taps still being
 * written are never added into the total: it is always one the log holds or was asked to hold. Undo +1 takes back the
 * newest tap since the last correction, and shows while there is one. At the metric's highest value, +1 is off.
 */
function Taps({ card, shown, tapping, open, onOpen, onClose, onChange }: AnswerProps) {
  const v = card.version;
  const name = card.def.metric.name;
  const end = useRef<HTMLSpanElement>(null);
  const step = stepOf(v);
  const total = shown.value ?? shown.hint?.value ?? 0;
  const pending = tapping?.pending ?? 0;
  const full = v.max !== null && tidy(total + pending * step + step) > v.max;
  const digits = Math.max(2, digitsOf(v.max ?? total));
  const write = (n: number) => numShort({ ...v, unit: null }, n);
  return (
    <span className="taps" ref={end}>
      {tapping && tapping.undoable > 0 ? (
        <IconButton
          icon="undo-2"
          label={t('log.undoTapLabel', { step: fmt(step, 3), name })}
          onClick={() => {
            // The last tap taken back takes Undo +1 away: the focus goes to +1, not to the page.
            if (tapping.undoable <= 1) end.current?.querySelector<HTMLElement>('.tap-add')?.focus();
            tapping.onUndo();
          }}
        />
      ) : null}
      <TapButtons
        metric={name}
        version={v}
        total={write(total)}
        logged={shown.value !== null}
        widest={widestAmount(v, digits, false)}
        open={open}
        onTotal={open ? onClose : onOpen}
        full={full ? t('log.tapFull', { max: fmt(v.max!) }) : null}
        saving={pending === 0 ? null : t('log.tapsPending')}
        onAdd={() => {
          if (full) return;
          if (tapping) tapping.onTap();
          else onChange({ value: clamp(tidy(total + step), v) });
        }}
      />
    </span>
  );
}

/** While a bar is open: its number, large enough to read as the bar moves, which can be typed too, and the check. */
function BarNumber(p: AnswerProps) {
  const { card, shown } = p;
  const v = card.version;
  const answered = isAnswered(shown) || shown.hint !== null;
  return (
    <span className="btn-soft bar-number">
      <NumberBox
        {...p}
        text={(n) => readout(v, n)}
        // As wide as the range's widest end, so nothing beside it moves as the bar does.
        style={{ width: `calc(${Math.max(...readoutEnds(v).map((s) => s.length))}ch + 14px)` }}
      />
      {v.unit && !isHM(v) ? (
        <span className="unit" data-user-text>
          {v.unit}
        </span>
      ) : null}
      <IconButton
        icon={answered ? 'check' : 'x'}
        className="plus"
        label={
          isAnswered(shown)
            ? t('row.done', { answer: readout(v, shown.value!), metric: card.def.metric.name })
            : shown.hint?.value != null
              ? t('row.keep', { answer: readout(v, shown.hint.value), metric: card.def.metric.name })
              : t('row.close', { metric: card.def.metric.name })
        }
        onClick={() => keepAndClose(p)}
      />
    </span>
  );
}

/**
 * A number to type. While it has the focus it keeps what was typed ("7,5", "3h45"); leaving it shows the value as
 * saved ("7.5", "3 h 45"). A number past the limits is kept inside them, and a rating's moves onto its nearest step. A
 * default or a kept last value shows as its placeholder. Emptied, it takes the answer back; Enter closes the row.
 */
function NumberBox({
  card,
  shown,
  onChange,
  onClose,
  text,
  className,
  style,
}: AnswerProps & { text: (n: number) => string; className?: string; style?: CSSProperties }) {
  const v = card.version;
  const [typed, setTyped] = useState<string | null>(null);
  const hint = shown.hint?.value ?? null;
  return (
    <input
      className={className}
      style={style}
      type="text"
      inputMode={isHM(v) ? 'text' : 'decimal'}
      autoComplete="off"
      placeholder={hint === null ? '' : text(hint)}
      aria-label={card.def.metric.name}
      data-user-text
      value={typed ?? (shown.value === null ? '' : text(shown.value))}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => {
        const raw = e.currentTarget.value;
        setTyped(raw);
        const n = parseNumber(raw, v);
        onChange(n === null ? null : { value: fitted(v, n) });
      }}
      onBlur={() => setTyped(null)}
      onKeyDown={(e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        onClose();
      }}
    />
  );
}

/** A number as this metric can hold it: inside its limits, and a rating on one of its steps. */
const fitted = (v: MetricVersionRow, n: number): number => (v.type === 'scale' ? snap(v, n) : clamp(n, v));

// ------------------------------------------------------------ what opens in the row

/** What opens under a row's name. `quick`: the user's own usual values, for an amount that is typed. */
export function RowPanel(p: AnswerProps & { quick: readonly number[] }) {
  switch (p.how) {
    case 'tick':
      return null; // one tap says it: nothing opens
    case 'words':
      return <TwoWords {...p} />;
    case 'values':
      return <Values {...p} />;
    case 'levels':
      return <Levels {...p} />;
    case 'bar':
      return <BarPanel {...p} />;
    default:
      return <Typed {...p} />;
  }
}

/** − and +, one step each, from what is shown: the value, or else the default or the last one. */
function Step({ p, dir }: { p: AnswerProps; dir: 1 | -1 }) {
  const { card, shown, how, onChange } = p;
  const v = card.version;
  const name = card.def.metric.name;
  // An untouched bar moves from its middle, where its handle waits.
  const from = shown.value ?? shown.hint?.value ?? (how === 'bar' ? sliderStart(v) : null);
  return (
    <IconButton
      icon={dir < 0 ? 'minus' : 'plus'}
      label={t(dir < 0 ? 'log.decrease' : 'log.increase', { name })}
      onClick={() => onChange({ value: fitted(v, stepBy(v, from, dir)) })}
    />
  );
}

/** What Clear takes back: a number. A word, a level or one of a few values is taken back by pressing it again. */
const clears = (how: HowAnswered): boolean => how === 'bar' || how === 'typed' || how === 'tap';

/**
 * Takes the answer back. Its place is kept while there is nothing to clear, so what is under the finger doesn't move as
 * the first value comes. It goes with the value, so the focus goes to the control it leaves.
 */
export function Clear(p: AnswerProps) {
  if (!clears(p.how)) return null;
  return (
    <Button
      kind="text"
      className="clear"
      style={{ visibility: isAnswered(p.shown) ? undefined : 'hidden' }}
      onClick={(e) => {
        const panel = e.currentTarget.closest('.metric');
        p.onChange(null);
        panel?.querySelector<HTMLElement>(FIRST)?.focus();
      }}
    >
      {t('log.clear')}
    </Button>
  );
}

/** What takes the focus as a row opens: its bar, its number, the value chosen, or the first one. */
export const FIRST =
  '.metric-panel :is(input[type="range"], .figure input), .metric-panel [aria-pressed="true"], .metric-panel .picks button';

/** A rating, or an amount between two limits: the bar, with − and + at its ends where there is a finger to press them. */
function BarPanel(p: AnswerProps) {
  const { card, shown } = p;
  const v = card.version;
  const unit = v.unit && !isHM(v) ? ' ' + v.unit : '';
  return (
    <div className="bar-row">
      <Step p={p} dir={-1} />
      <Bar
        label={card.def.metric.name}
        min={v.min ?? 0}
        max={v.max ?? 10}
        step={v.step ?? 1}
        value={shown.value}
        start={shown.hint?.value ?? sliderStart(v)}
        say={(n) => numShort(v, n) + (v.type === 'scale' ? unit : '')}
        onChange={(n) => {
          // A press that doesn't move the handle of an answered bar changes nothing, so it saves nothing.
          if (shown.value !== n) p.onChange({ value: n });
        }}
      />
      <Step p={p} dir={1} />
    </div>
  );
}

/** An amount or a time, typed or stepped, with the user's usual values under it. */
function Typed(p: AnswerProps & { quick: readonly number[] }) {
  const { card, quick, onChange } = p;
  const v = card.version;
  const hm = isHM(v);
  return (
    <>
      <div className="typed-row">
        <Step p={p} dir={-1} />
        <span className={'figure' + (v.unit && !hm ? ' has-unit' : '')}>
          <NumberBox {...p} text={(n) => (hm ? numShort(v, n) : inputNumber(n))} />
          {v.unit && !hm ? (
            <span className="unit" data-user-text>
              {v.unit}
            </span>
          ) : null}
        </span>
        <Step p={p} dir={1} />
      </div>
      {quick.length ? (
        <div className="quick" role="group" aria-label={t('row.quick')}>
          {quick.map((n) => (
            <Chip key={n} onClick={() => onChange({ value: n })}>
              <span data-user-text>{numShort(v, n)}</span>
            </Chip>
          ))}
        </div>
      ) : null}
    </>
  );
}

/** One button per value of a rating with few of them; a value logged on another range shows beside them, marked. */
function Values({ card, shown, onPick }: AnswerProps) {
  const numbers = ratingValues(card.version);
  const off = shown.value !== null && !numbers.includes(shown.value) ? shown.value : null;
  return (
    <div className="picks" role="group" aria-label={card.def.metric.name} data-user-text>
      {numbers.map((n) => (
        <Button
          key={n}
          className="btn-round"
          data-value={String(n)}
          aria-pressed={shown.value === n}
          onClick={() => onPick(shown.value === n ? null : { value: n })}
        >
          {fmt(n)}
        </Button>
      ))}
      {off === null ? null : (
        <span className="offscale" title={t('log.offScale')}>
          {fmt(off)}
        </span>
      )}
    </div>
  );
}

/** One button per level in use that day, sent by its id. A retired level the day was logged with stays, marked. */
function Levels({ card, shown, onPick }: AnswerProps) {
  return (
    <div className="picks" role="group" aria-label={card.def.metric.name} data-user-text>
      {card.levels.map((l) => {
        const byDefault = shown.level === null && shown.hint?.level === l.id;
        const retired = l.id === card.retired;
        return (
          <Button
            key={l.id}
            aria-pressed={shown.level === l.id}
            className={[byDefault ? 'is-default' : '', retired ? 'retired' : ''].filter(Boolean).join(' ') || undefined}
            title={(retired ? t('log.retired') : l.hint) || undefined}
            aria-label={spokenLevel(l)}
            onClick={() => onPick(shown.level === l.id ? null : { level: l.id })}
          >
            {l.name}
          </Button>
        );
      })}
    </div>
  );
}
