// How a metric is answered on its row of the Log (design.md, "Answering on the Log"), as measured on the open day. RowEnd
// is what the row ends in: one tap (a tick, +1), two words, or a button that opens the row, and Clear once a number is
// open; RowPanel is what opens, across the row: a large number over its bar, a number to type between − and +, or a
// button for each value, or a tile for each level and each of two words. Each shows what `shown` holds and reports an answer through `onChange`; saving is the
// session's job. A default or a kept last value is only shown: Done (or the check) keeps it for the day, and nothing is
// stored before that.
import { useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { t } from '../i18n';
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
  wordSigns,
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
  // An open number is in the panel, with Done under it: here is what takes it back.
  return open && clears(how) ? <Clear {...p} /> : <RowButton {...button} />;
}

/** The check of an open row, and Done. What a day with nothing logged shows (a default, the last value) is kept for this day. */
function keepAndClose({ shown, onPick, onClose }: AnswerProps) {
  const { hint } = shown;
  if (isAnswered(shown) || !hint) return onClose();
  if (hint.level !== null) return onPick({ level: hint.level });
  return hint.value !== null ? onPick({ value: hint.value }) : onClose();
}

/** The room a typed number keeps while it changes, in letters: with its step's decimals, and more only once it needs it. */
function useRoom(v: MetricVersionRow, value: number): number {
  const now = digitsOf(value);
  const [digits, setDigits] = useState(now);
  if (now > digits) setDigits(now);
  const decimals = Math.min(3, Math.max(v.decimals ?? 0, decimalsNeeded(stepOf(v))));
  const widest = widestAmount({ ...v, unit: isHM(v) ? v.unit : null, decimals }, digits);
  return Math.max(...widest.map((s) => s.length));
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

/** A yes and a no at the end of a row not answered yet, each with its word. */
function TwoWords({ card, shown, onPick }: AnswerProps) {
  const words = answerWords(card.version);
  const word = (n: 0 | 1) => (
    <Button
      aria-pressed={shown.value === n}
      className={shown.value === null && shown.hint?.value === n ? 'is-default' : undefined}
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

/**
 * The number of an open bar, large and in the middle, which can be typed too. It always has its step's decimals, in
 * figures of one width, in a box as wide as the range's widest end: nothing moves as the bar does. "/ 10" says what a
 * rating is out of; an amount has its unit.
 */
function BarNumber(p: AnswerProps) {
  const v = p.card.version;
  const unit = v.unit && !isHM(v) ? v.unit : null;
  const room = Math.max(...readoutEnds(v).map((s) => s.length));
  return (
    <span className="bar-number" style={{ '--room': room } as CSSProperties}>
      <NumberBox {...p} text={(n) => readout(v, n)} nothing="–" />
      {v.type === 'scale' || unit ? (
        <span className="unit" data-user-text>
          {v.type === 'scale' ? '/ ' + fmt(v.max ?? 10) + (unit ? ' ' + unit : '') : unit}
        </span>
      ) : null}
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

export interface PanelProps extends AnswerProps {
  /** The user's own usual values, for an amount that is typed. */
  quick: readonly number[];
  /** Its goal's ring: where the bar is marked, and how full a typed amount's goal is. Null without a goal. */
  ring: Ring | null;
  /** How that goal goes in words, under a typed amount. */
  going: ReactNode;
}

/** Whether the row's line goes to the foot of what opens, beside the number it follows: a typed amount with a goal. */
export const lineInPanel = (how: HowAnswered, ring: Ring | null): boolean =>
  ring !== null && (how === 'typed' || how === 'tap');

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
    default:
      return <Typed {...p} />;
  }
}

/**
 * Closes an open number, which was saved as it changed. What a day with nothing logged shows is kept for this day, but
 * a +1's total, which its own button only opens and closes.
 */
function Done(p: AnswerProps) {
  const { card, shown, how, onClose } = p;
  const v = card.version;
  const metric = card.def.metric.name;
  const says = (n: number) => (how === 'bar' ? readout(v, n) : numShort(v, n));
  const kept = how === 'tap' ? null : (shown.hint?.value ?? null);
  return (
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
      onClick={() => (how === 'tap' ? onClose() : keepAndClose(p))}
    >
      {t('row.finished')}
    </Button>
  );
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
            // A press that doesn't move the handle of an answered bar changes nothing, so it saves nothing.
            if (shown.value !== n) p.onChange({ value: n });
          }}
        />
        <Step p={p} dir={1} />
      </div>
      <Done {...p} />
    </>
  );
}

/** An amount or a time, typed or stepped, with the user's usual values under it, and how its goal goes. */
function Typed(p: PanelProps) {
  const { card, shown, quick, onChange, ring, going } = p;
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
      {quick.length ? (
        <div className="quick" role="group" aria-label={t('row.quick')}>
          {quick.map((n) => (
            <Button key={n} aria-pressed={shown.value === n} data-user-text onClick={() => onChange({ value: n })}>
              {numShort(v, n)}
            </Button>
          ))}
        </div>
      ) : null}
      {ring ? (
        <div className="goes">
          <Going ring={ring} />
          {going}
        </div>
      ) : null}
      <Done {...p} />
    </>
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

/**
 * A tile per level in use that day, sent by its id, its circle fuller the further it is from the first one. A retired
 * level the day was logged with stays, marked.
 */
function Levels({ card, shown, onPick }: AnswerProps) {
  const last = Math.max(1, card.levels.length - 1);
  return (
    <Tiles label={card.def.metric.name}>
      {card.levels.map((l, i) => {
        const retired = l.id === card.retired;
        return (
          <Tile
            key={l.id}
            sign={{ fill: i / last }}
            name={l.name}
            hint={retired ? t('log.retired') : l.hint}
            spoken={spokenLevel(l) ?? l.name}
            on={shown.level === l.id}
            byDefault={shown.level === null && shown.hint?.level === l.id}
            retired={retired}
            onPick={() => onPick(shown.level === l.id ? null : { level: l.id })}
          />
        );
      })}
    </Tiles>
  );
}

/** The two words of a yes or no, in the order the closed row has them; what a blank day counts as is in quiet text. */
function WordTiles({ card, shown, onPick }: AnswerProps) {
  const words = answerWords(card.version);
  const signs = wordSigns(card);
  const tile = (n: 0 | 1) => (
    <Tile
      sign={n === 1 ? signs.yes : signs.no}
      name={n === 1 ? words.yes : words.no}
      on={shown.value === n}
      byDefault={shown.value === null && shown.hint?.value === n}
      onPick={() => onPick(shown.value === n ? null : { value: n })}
    />
  );
  return (
    <Tiles label={card.def.metric.name} words>
      {tile(1)}
      {tile(0)}
    </Tiles>
  );
}
