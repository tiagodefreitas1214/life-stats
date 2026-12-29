// How a metric is answered on its row of the Log (design/log.md, "Answering on the Log"), as measured on the open day.
// RowEnd is what the row ends in: one tap (a tick, +1), two words, or a button that opens the row, and closes it;
// RowPanel is what opens, in a sunken box across the row: a large number over its bar, a number to type between − and
// +, the total of a +1, or a button for each value, or a tile for each level and each of two words. Each shows what
// `shown` holds and says what was pressed through its `RowActs`: what is moved, stepped or typed is only shown until
// Done; one press on a value, a level or a word is an answer. What becomes of either is for whoever draws the row (the
// session on the Log, a trial in the creator).
import { useState, type CSSProperties, type ReactNode } from 'react';
import { t } from '../i18n';
import { goalOn } from '../metrics/defs';
import { levelFill } from '../metrics/levels';
import type { Ring } from '../metrics/ring';
import type { MetricVersionRow } from '../model/types';
import { Bar } from '../parts/Bar';
import { Button, IconButton } from '../parts/Button';
import { Tick } from '../parts/choices';
import { RowButton, TapButtons } from '../parts/RowButton';
import { Tile, Tiles } from '../parts/Tile';
import { tidy } from '../repository/save';
import type { Answer } from '../repository/types';
import { decimalsNeeded, fmt, inputNumber, isHM, numShort, parseNumber } from '../util';
import { barGoal, goalBarOf } from './goalBar';
import {
  answerWords,
  clamp,
  digitsOf,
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
  wordSigns,
  type Card,
  type HowAnswered,
  type Shown,
} from './model';

/** What a row can be told (design/log.md, "Saving with Done"). */
export interface RowActs {
  open: () => void;
  /** Close it without storing what it holds. */
  close: () => void;
  /** It shows another answer, not stored. Null once emptied. */
  change: (answer: Answer) => void;
  /** "Done": store what it holds, and close it. */
  done: () => void;
  /** An answer that says all there is to say in one press: stored at once, and the row closes. Null takes it back. */
  pick: (answer: Answer) => void;
  /** Take back what is stored, and close. */
  clear: () => void;
}

/** A +1 metric on the Log: its taps still being written, and what "+1" does. */
export interface TapControl {
  pending: number;
  onTap: () => void;
}

export interface AnswerProps {
  card: Card;
  how: HowAnswered;
  shown: Shown;
  /** True once the day's answer was touched: what it said before no longer applies. */
  touched: boolean;
  open: boolean;
  /** Something is stored: "Clear" takes it back. */
  clearable: boolean;
  acts: RowActs;
  /** On the Log; a preview's +1 adds to its own total. */
  tapping?: TapControl;
}

// ------------------------------------------------------------ the end of the row

export function RowEnd(p: AnswerProps) {
  const { card, how, shown, open, acts } = p;
  const { answer, shows, spoken } = saidOf(card, shown, p.touched);
  if (how === 'tick') return <OneTap {...p} />;
  if (how === 'tap' && !open) return <Taps {...p} />;
  if (how === 'words' && answer === null && !open) return <TwoWords {...p} />;
  return (
    <RowButton
      metric={card.def.metric.name}
      version={card.version}
      answer={answer}
      shows={shows}
      spoken={spoken}
      open={open}
      onClick={open ? acts.close : acts.open}
    />
  );
}

/** The room a typed number keeps while it changes, in letters: with its step's decimals, and more only once it needs it. */
function useRoom(v: MetricVersionRow, value: number): number {
  const now = { digits: digitsOf(value), decimals: Math.min(3, decimalsNeeded(value)) };
  const [most, setMost] = useState(now);
  if (now.digits > most.digits || now.decimals > most.decimals)
    setMost({ digits: Math.max(now.digits, most.digits), decimals: Math.max(now.decimals, most.decimals) });
  const decimals = Math.min(3, Math.max(v.decimals ?? 0, decimalsNeeded(stepOf(v)), most.decimals));
  const widest = widestAmount({ ...v, unit: isHM(v) ? v.unit : null, decimals }, most.digits);
  return Math.max(...widest.map((s) => s.length));
}

/** One tap is a yes, another takes it back: the no of a day without one is worked out, never stored. */
function OneTap({ card, shown, acts }: AnswerProps) {
  return (
    <Tick
      on={shown.value === 1}
      label={t('row.named', { word: answerWords(card.version).yes, metric: card.def.metric.name })}
      onChange={(on) => acts.pick(on ? { value: 1 } : null)}
    />
  );
}

/** A yes and a no at the end of a row not answered yet, each with its word. */
function TwoWords({ card, shown, acts }: AnswerProps) {
  const words = answerWords(card.version);
  const word = (n: 0 | 1) => (
    <Button
      aria-pressed={shown.value === n}
      className={shown.value === null && shown.hint?.value === n ? 'is-default' : undefined}
      data-user-text={(n === 1 ? words.own.yes : words.own.no) || undefined}
      onClick={() => acts.pick(shown.value === n ? null : { value: n })}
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
 * A metric counted with +1: the day's total, which opens the row to correct it, and "+1" (its own step). Taps still being
 * written are never added into the total: it is always one the log holds or was asked to hold. At the metric's highest
 * value, +1 is off.
 */
function Taps({ card, shown, tapping, acts }: AnswerProps) {
  const v = card.version;
  const step = stepOf(v);
  const total = shown.value ?? shown.hint?.value ?? 0;
  const pending = tapping?.pending ?? 0;
  const full = v.max !== null && tidy(total + pending * step + step) > v.max;
  const digits = Math.max(2, digitsOf(v.max ?? total));
  const write = (n: number) => numShort({ ...v, unit: null }, n);
  return (
    <TapButtons
      metric={card.def.metric.name}
      version={v}
      total={write(total)}
      logged={shown.value !== null}
      widest={widestAmount(v, digits, false)}
      onTotal={acts.open}
      full={full ? t('log.tapFull', { max: fmt(v.max!) }) : null}
      saving={pending === 0 ? null : t('log.tapsPending')}
      onAdd={() => {
        if (full) return;
        if (tapping) tapping.onTap();
        else acts.pick({ value: clamp(tidy(total + step), v) });
      }}
    />
  );
}

/**
 * The number of an open bar, large and in the middle, which can be typed too. It always has its step's decimals, in
 * figures of one width, in a box as wide as the range's widest end: nothing moves as the bar does. "/ 10" says what a
 * rating is out of; an amount has its unit, and so has the total of a +1.
 */
function BarNumber(p: AnswerProps) {
  const v = p.card.version;
  const unit = v.unit && !isHM(v) ? v.unit : null;
  const room = Math.max(...readoutEnds(v).map((s) => s.length));
  return (
    <LargeNumber room={room} unit={v.type === 'scale' ? '/ ' + fmt(v.max ?? 10) + (unit ? ' ' + unit : '') : unit}>
      <NumberBox {...p} text={(n) => readout(v, n)} nothing="–" />
    </LargeNumber>
  );
}

/** A number on its own line, and what it is in beside it. `room`: the letters of the widest it can be. */
function LargeNumber({ room, unit, children }: { room: number; unit: string | null; children: ReactNode }) {
  return (
    <span className={'bar-number' + (unit ? ' has-unit' : '')} style={{ '--room': room } as CSSProperties}>
      {children}
      {unit ? (
        <span className="unit" data-user-text>
          {unit}
        </span>
      ) : null}
    </span>
  );
}

/**
 * A number to type. While it has the focus it keeps what was typed ("7,5", "3h45"); leaving it shows the value as it
 * would be stored ("7.5", "3 h 45"). A number past the limits is kept inside them, and a rating's moves onto its nearest
 * step. A default or a kept last value shows as its placeholder. Emptied, Done takes the answer back.
 */
function NumberBox({
  card,
  shown,
  acts,
  text,
  nothing = '',
}: AnswerProps & { text: (n: number) => string; /** Shown with no value and no default. */ nothing?: string }) {
  const v = card.version;
  const [typed, setTyped] = useState<string | null>(null);
  const hint = shown.hint?.value ?? null;
  return (
    <input
      className={hint === null && nothing ? 'is-open-ended' : undefined}
      type="text"
      inputMode={isHM(v) ? 'text' : 'decimal'}
      autoComplete="off"
      placeholder={hint === null ? nothing : text(hint)}
      aria-label={card.def.metric.name}
      data-user-text
      value={typed ?? (shown.value === null ? '' : text(shown.value))}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => {
        const raw = e.currentTarget.value;
        setTyped(raw);
        const n = parseNumber(raw, v);
        acts.change(n === null ? null : { value: fitted(v, n) });
      }}
      onBlur={() => setTyped(null)}
    />
  );
}

/** A number as this metric can hold it: inside its limits, and a rating on one of its steps. */
const fitted = (v: MetricVersionRow, n: number): number => (v.type === 'scale' ? snap(v, n) : clamp(n, v));

// ------------------------------------------------------------ what opens in the row

export interface PanelProps extends AnswerProps {
  /** The user's own usual values, for an amount that is typed. */
  quick: readonly number[];
  /** Its goal's ring: where the bar is marked, and how full a typed amount's goal is. Null without a goal. */
  ring: Ring | null;
}

/** What opens under a row's name, as wide as the row. */
export function RowPanel(p: PanelProps) {
  switch (p.how) {
    case 'tick':
      return null; // one tap says it: nothing opens
    case 'words':
      return <WordTiles {...p} />;
    case 'values':
      return <Values {...p} />;
    case 'levels':
      return <Levels {...p} />;
    case 'bar':
      return <BarPanel {...p} />;
    case 'tap':
      return <Total {...p} />;
    default:
      return <Typed {...p} />;
  }
}

/**
 * What ends an open number: Done, which stores it, a default or the last value shown included, and closes the row; and,
 * only when something is stored, Clear, which takes it back at once.
 */
function Finish({ card, shown, how, clearable, acts }: AnswerProps) {
  const v = card.version;
  const metric = card.def.metric.name;
  const says = (n: number) => (how === 'bar' ? readout(v, n) : numShort(v, n));
  const kept = shown.hint?.value ?? null;
  return (
    <div className="row-ends">
      {clearable ? (
        <Button kind="text" className="clear" aria-label={t('row.clearNamed', { metric })} onClick={acts.clear}>
          {t('log.clear')}
        </Button>
      ) : null}
      <Button
        kind="calm"
        className="row-done"
        aria-label={
          shown.value !== null
            ? t('row.doneWith', { answer: says(shown.value), metric })
            : kept !== null
              ? t('row.doneKeeping', { answer: says(kept), metric })
              : t('row.doneNamed', { metric })
        }
        onClick={acts.done}
      >
        {t('row.finished')}
      </Button>
    </div>
  );
}

/** − and +, one step each, from what is shown: the value, or else the default or the last one. */
function Step({ p, dir }: { p: AnswerProps; dir: 1 | -1 }) {
  const { card, shown, how, acts } = p;
  const v = card.version;
  const name = card.def.metric.name;
  // An untouched bar moves from its middle, where its handle waits.
  const from = shown.value ?? shown.hint?.value ?? (how === 'bar' ? sliderStart(v) : null);
  return (
    <IconButton
      icon={dir < 0 ? 'minus' : 'plus'}
      label={t(dir < 0 ? 'log.decrease' : 'log.increase', { name })}
      onClick={() => acts.change({ value: fitted(v, stepBy(v, from, dir)) })}
    />
  );
}

/** A rating, or an amount between two limits: its number, large, over the bar, with − and + at the bar's ends. */
function BarPanel(p: PanelProps) {
  const { card, shown } = p;
  const v = card.version;
  const unit = v.unit && !isHM(v) ? ' ' + v.unit : '';
  return (
    <>
      <BarNumber {...p} />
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
          goal={barGoal(v, p.ring)}
          onChange={(n) => {
            // A press that doesn't move the handle of an answered bar changes nothing.
            if (shown.value !== n) p.acts.change({ value: n });
          }}
        />
        <Step p={p} dir={1} />
      </div>
      <Finish {...p} />
    </>
  );
}

/** An amount or a time, typed or stepped, with the user's usual values under it, and how full its goal is. */
function Typed(p: PanelProps) {
  const { card, shown, ring } = p;
  const v = card.version;
  const unit = v.unit && !isHM(v) ? v.unit : null;
  const room = useRoom(v, shown.value ?? shown.hint?.value ?? 0);
  return (
    <>
      <div className="typed-row">
        <Step p={p} dir={-1} />
        <span className={'figure' + (unit ? ' has-unit' : '')} style={{ '--room': room } as CSSProperties}>
          <NumberBox {...p} text={(n) => (isHM(v) ? numShort(v, n) : inputNumber(n))} />
          {unit ? (
            <span className="unit" data-user-text>
              {unit}
            </span>
          ) : null}
        </span>
        <Step p={p} dir={1} />
      </div>
      <Quick {...p} />
      {ring ? <Going ring={ring} /> : null}
      <Finish {...p} />
    </>
  );
}

/**
 * The day's total of a metric counted with +1: a large number, typed or stepped by what one press adds. Taking back a
 * press too many is − and Done.
 */
function Total(p: PanelProps) {
  const { card, shown } = p;
  const v = card.version;
  const room = useRoom(v, shown.value ?? shown.hint?.value ?? 0);
  const step = stepOf(v);
  return (
    <>
      <LargeNumber room={room} unit={isHM(v) ? null : v.unit}>
        <NumberBox {...p} text={(n) => (isHM(v) ? numShort(v, n) : inputNumber(n))} />
      </LargeNumber>
      <div className="typed-row">
        <Step p={p} dir={-1} />
        <span className="by">{t('row.by', { step: isHM(v) ? numShort(v, step) : fmt(step, 3) })}</span>
        <Step p={p} dir={1} />
      </div>
      <Quick {...p} />
      <Finish {...p} />
    </>
  );
}

/** The user's own usual values, each shown with one press and stored with Done. */
function Quick({ card, shown, quick, acts }: PanelProps) {
  if (!quick.length) return null;
  return (
    <div className="quick" role="group" aria-label={t('row.quick')}>
      {quick.map((n) => (
        <Button key={n} aria-pressed={shown.value === n} data-user-text onClick={() => acts.change({ value: n })}>
          {numShort(card.version, n)}
        </Button>
      ))}
    </div>
  );
}

/** How full the goal is: a slim bar in its state's colour, or, for "stay between", a point along its zone. */
function Going({ ring }: { ring: Ring }) {
  const bar = goalBarOf(ring);
  if (!bar) return null;
  return (
    <span
      className="goes-bar"
      data-zone={bar.zone || undefined}
      data-state={ring.state ?? 'none'}
      style={{ '--at': bar.at ?? 0 } as CSSProperties}
      aria-hidden="true"
    >
      {bar.at === null || (bar.at === 0 && !bar.zone) ? null : <i />}
    </span>
  );
}

/** One button per value of a rating with few of them; a value logged on another range shows beside them, marked. */
function Values({ card, shown, acts }: AnswerProps) {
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
          onClick={() => acts.pick(shown.value === n ? null : { value: n })}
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

/**
 * A tile per level in use that day, sent by its id, its circle fuller the further it is from the first one, as Stats
 * draws the day. With "none at all" every level but the first is a slip, in amber. A retired level the day was logged
 * with stays, marked.
 */
function Levels({ card, shown, acts }: AnswerProps) {
  const { day } = card.reading;
  const clean = goalOn(card.def, day)?.direction === 'none';
  return (
    <Tiles label={card.def.metric.name}>
      {card.levels.map((l) => {
        const fill = levelFill(card.def, day, l.score);
        const retired = l.id === card.retired;
        return (
          <Tile
            key={l.id}
            sign={{ fill, slip: clean && fill > 0 }}
            name={l.name}
            hint={retired ? t('log.retired') : l.hint}
            spoken={spokenLevel(l) ?? l.name}
            on={shown.level === l.id}
            byDefault={shown.level === null && shown.hint?.level === l.id}
            retired={retired}
            onPick={() => acts.pick(shown.level === l.id ? null : { level: l.id })}
          />
        );
      })}
    </Tiles>
  );
}

/** The two words of a yes or no, in the order the closed row has them; what a blank day counts as is in quiet text. */
function WordTiles({ card, shown, acts }: AnswerProps) {
  const words = answerWords(card.version);
  const signs = wordSigns(card);
  const tile = (n: 0 | 1) => (
    <Tile
      sign={n === 1 ? signs.yes : signs.no}
      name={n === 1 ? words.yes : words.no}
      on={shown.value === n}
      byDefault={shown.value === null && shown.hint?.value === n}
      onPick={() => acts.pick(shown.value === n ? null : { value: n })}
    />
  );
  return (
    <Tiles label={card.def.metric.name} words>
      {tile(1)}
      {tile(0)}
    </Tiles>
  );
}
