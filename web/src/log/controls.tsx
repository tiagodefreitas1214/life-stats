// The input under each Log card, one per kind of answer, drawn with the version in force on the open day: two buttons
// for yes/no, level names, the total with "+1" for a metric counted with +1, and for a rating or an amount what its
// maker chose, or the automatic one (metrics/control.ts): a button per value, a slider, or a number box with − and +.
// Each shows what `shown` holds and reports an answer through `onChange`; saving is the session's job. A default or a
// kept last value is only a hint: pressing or typing it stores it as a real answer.
import { useRef, useState, type CSSProperties } from 'react';
import { t } from '../i18n';
import { UiIcon } from '../icons/UiIcon';
import { controlOf } from '../metrics/control';
import { hasWords } from '../metrics/validate';
import type { MetricLevelRow } from '../model/types';
import type { Answer } from '../repository/types';
import { tidy } from '../repository/save';
import { Steady } from '../components/Steady';
import { fmt, fmtClock, inputNumber, parseNumber } from '../util';
import {
  answerWords,
  clamp,
  isTapped,
  pendingWidest,
  ratingValues,
  readout,
  readoutEnds,
  sliderStart,
  snap,
  stepBy,
  stepOf,
  type Card,
  type Shown,
  type TapControl,
} from './model';

interface ControlProps {
  card: Card;
  shown: Shown;
  onChange: (answer: Answer) => void;
  tapping?: TapControl;
}

export function Control(p: ControlProps) {
  const type = p.card.version.type;
  if (isTapped(p.card)) return <PlusOne {...p} />;
  if (type === 'bool') return <YesNo {...p} />;
  if (type === 'level') return <Levels {...p} />;
  const control = controlOf(p.card.version);
  if (control === 'buttons') return <ScaleButtons {...p} />;
  return control === 'bar' ? <Slider {...p} /> : <Stepper {...p} />;
}

/**
 * Two buttons with the metric's own words, or "Done" and "Not done". An unanswered day has neither pressed; the
 * default shows as a hint; pressing the chosen answer again takes it back.
 */
function YesNo({ card, shown, onChange }: ControlProps) {
  const words = answerWords(card.version);
  const answer = (n: 0 | 1) => (
    <button
      type="button"
      className={shown.value === null && shown.hint?.value === n ? 'suggested' : undefined}
      aria-pressed={shown.value === n}
      title={shown.value === null && shown.hint?.value === n ? t('log.defaultHint') : undefined}
      data-user-text={(n === 1 ? words.own.yes : words.own.no) || undefined}
      onClick={() => onChange(shown.value === n ? null : { value: n })}
    >
      {n === 1 ? words.yes : words.no}
    </button>
  );
  return (
    <div className="scale yesno" role="group" aria-label={card.def.metric.name} data-user-text>
      {answer(1)}
      {answer(0)}
    </div>
  );
}

/**
 * A rating with few values (1–5, 0 to 3 in halves): one button per value, in its own step, on one row; pressing the
 * chosen one again clears it. A logged value that is none of them (logged on another range) shows beside them.
 */
function ScaleButtons({ card, shown, onChange }: ControlProps) {
  const numbers = ratingValues(card.version);
  const off = shown.value !== null && !numbers.includes(shown.value) ? shown.value : null;
  return (
    <div
      className="scale"
      role="group"
      aria-label={card.def.metric.name}
      data-user-text
      style={{ '--n': numbers.length + (off === null ? 0 : 1) } as CSSProperties}
    >
      {numbers.map((i) => (
        <button
          key={i}
          type="button"
          data-value={String(i)}
          aria-pressed={shown.value === i}
          className={shown.value === null && shown.hint?.value === i ? 'suggested' : undefined}
          onClick={() => onChange(shown.value === i ? null : { value: i })}
        >
          {fmt(i)}
        </button>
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
 * What a screen reader says for a level: its name, and for a name with no letter or digit ("😀") its description too,
 * which the validator requires there. Other names are said alone, the description staying the tooltip.
 */
export function spokenLevel(l: Pick<MetricLevelRow, 'name' | 'hint'>): string | undefined {
  return hasWords(l.name) || !l.hint?.trim() ? undefined : l.name + ' ' + l.hint.trim();
}

/**
 * One button per level in use that day (None / Low / Moderate / High), sent by its id. The default shows as a hint;
 * pressing the chosen level again takes it back. A retired level the day was logged with stays, marked.
 */
function Levels({ card, shown, onChange }: ControlProps) {
  return (
    <div
      className="scale levels"
      role="group"
      aria-label={card.def.metric.name}
      data-user-text
      style={{ '--n': card.levels.length } as CSSProperties}
    >
      {card.levels.map((l) => {
        const hint = shown.level === null && shown.hint?.level === l.id;
        const retired = l.id === card.retired;
        return (
          <button
            key={l.id}
            type="button"
            aria-pressed={shown.level === l.id}
            className={[hint ? 'suggested' : '', retired ? 'retired' : ''].filter(Boolean).join(' ') || undefined}
            title={(retired ? t('log.retired') : hint ? t('log.defaultHint') : l.hint) || undefined}
            aria-label={spokenLevel(l)}
            onClick={() => onChange(shown.level === l.id ? null : { level: l.id })}
          >
            {l.name}
          </button>
        );
      })}
    </div>
  );
}

/**
 * A rating (0–10, in 1s or 0.25s) or an amount between two limits: drag the slider, or − / + by one step. Until it is
 * touched it stays "not rated", never 0; tapping the thumb of an unrated slider rates it where it waits: in the
 * middle, or on an amount's default or last value.
 */
function Slider({ card, shown, onChange }: ControlProps) {
  const v = card.version;
  const name = card.def.metric.name;
  const unset = shown.value === null;
  const at = shown.value ?? shown.hint?.value ?? sliderStart(v);
  const rating = v.type === 'scale';
  const step = v.step ?? 1;
  const bar = useRef<HTMLInputElement>(null);
  // A click that doesn't move a rated thumb changes nothing, so it saves nothing.
  const take = (n: number) => {
    if (shown.value !== n) onChange({ value: n });
  };
  return (
    <div className={'slider' + (unset ? ' unset' : '')}>
      {/* Unrated, the hint takes the place of "/ 10", and there is nothing to clear: "Next" from another card puts the
          focus on the first control here, which must be one that shows. */}
      <div className="sliderhead">
        {/* As wide as the range's widest value and aligned to its end, so the digits, "/ 10" and Clear never move. */}
        <Steady className="readout" widest={readoutEnds(v)}>
          {unset ? '–' : readout(v, at)}
        </Steady>
        {unset && rating ? (
          <span className="notrated">{t('log.notRated')}</span>
        ) : (
          <span className="of">{'/ ' + (rating ? fmt(v.max ?? 10) : readout(v, v.max ?? 10))}</span>
        )}
        {rating || !v.unit || v.time_format === 'hm' ? null : (
          <span className="unit" data-user-text>
            {v.unit}
          </span>
        )}
        <span className="spacer" />
        {unset ? null : (
          <button
            className="textbtn"
            type="button"
            onClick={() => {
              onChange(null);
              bar.current?.focus(); // Clear goes with the value: the focus stays in the card
            }}
          >
            {t('log.clear')}
          </button>
        )}
      </div>
      <div className="sliderrow">
        <button
          className="iconbtn"
          type="button"
          aria-label={t('log.decrease', { name })}
          onClick={() => onChange({ value: snap(v, at - step) })}
        >
          <UiIcon name="minus" />
        </button>
        <input
          ref={bar}
          type="range"
          min={String(v.min ?? 0)}
          max={String(v.max ?? 10)}
          step={String(step)}
          aria-label={name}
          title={unset && rating ? t('log.notRated') : undefined}
          data-user-text
          value={String(at)}
          onChange={(e) => take(Number(e.currentTarget.value))}
          onClick={(e) => take(Number(e.currentTarget.value))}
        />
        <button
          className="iconbtn"
          type="button"
          aria-label={t('log.increase', { name })}
          onClick={() => onChange({ value: snap(v, at + step) })}
        >
          <UiIcon name="plus" />
        </button>
      </div>
    </div>
  );
}

/**
 * An amount, a time or a rating in a box, with − and + for one step (a rating's number moves onto its nearest step). While the box has the focus it keeps what was typed
 * ("7,5", "3h45"); leaving it shows the value as saved ("7.5", "3:45"). Out-of-range numbers are kept inside the
 * limits. A default or a kept last value shows as the box's placeholder; the card says where a kept one is from.
 */
function Stepper({ card, shown, onChange }: ControlProps) {
  const v = card.version;
  const name = card.def.metric.name;
  const [typed, setTyped] = useState<string | null>(null);
  const hm = v.time_format === 'hm';
  const text = (n: number | null) => (n === null ? '' : hm ? fmtClock(n) : inputNumber(n));
  const fit = (n: number) => (v.type === 'scale' ? snap(v, n) : clamp(n, v));
  const hint = shown.hint && shown.hint.value !== null ? shown.hint : null;
  const placeholder = hint ? text(hint.value) : hm ? 'h:mm' : '–';
  // − and + start from what the box shows: the value, or else the hint.
  const from = shown.value ?? hint?.value ?? null;
  return (
    <div className="stepper">
      <button
        className="iconbtn"
        type="button"
        aria-label={t('log.decrease', { name })}
        onClick={() => onChange({ value: fit(stepBy(v, from, -1)) })}
      >
        <UiIcon name="minus" />
      </button>
      <input
        inputMode={hm ? 'text' : 'decimal'}
        placeholder={placeholder}
        aria-label={name}
        data-user-text
        value={typed ?? text(shown.value)}
        onChange={(e) => {
          const raw = e.currentTarget.value;
          setTyped(raw);
          const n = parseNumber(raw, v);
          onChange(n === null ? null : { value: fit(n) });
        }}
        onBlur={() => setTyped(null)}
      />
      <button
        className="iconbtn"
        type="button"
        aria-label={t('log.increase', { name })}
        onClick={() => onChange({ value: fit(stepBy(v, from, 1)) })}
      >
        <UiIcon name="plus" />
      </button>
      <span className="unit" data-user-text={hm ? undefined : true}>
        {hm ? 'h:min' : v.unit || ''}
      </span>
    </div>
  );
}

/**
 * A metric counted with +1: the day's total in a box and "+1" (its own step) beside it. The box is the hand correction:
 * a total typed there is saved as the difference. Taps still being written show as "+2…" beside the total, never
 * added into it; Undo +1 takes back the newest tap since the last correction, and shows while there is one. At the
 * metric's highest value, +1 is off. In the creator's preview (no `tapping`), +1 adds to the box.
 */
function PlusOne({ card, shown, onChange, tapping }: ControlProps) {
  const v = card.version;
  const name = card.def.metric.name;
  const [typed, setTyped] = useState<string | null>(null);
  const plus = useRef<HTMLButtonElement>(null);
  const step = stepOf(v);
  const hint = shown.hint && shown.hint.value !== null ? shown.hint.value : null;
  const total = shown.value ?? hint ?? 0;
  const pending = tapping?.pending ?? 0;
  const full = v.max !== null && tidy(total + pending * step + step) > v.max;
  const tap = () => {
    if (full) return;
    if (tapping) tapping.onTap();
    else onChange({ value: clamp(tidy(total + step), v) });
  };
  const undo = () => {
    // The last tap taken back takes Undo +1 away: the focus goes to +1, not to the page.
    if (tapping && tapping.undoable <= 1) plus.current?.focus();
    tapping?.onUndo();
  };
  return (
    <div className="stepper plusone">
      <input
        inputMode="decimal"
        placeholder={hint === null ? '–' : inputNumber(hint)}
        aria-label={name}
        data-user-text
        value={typed ?? (shown.value === null ? '' : inputNumber(shown.value))}
        onChange={(e) => {
          const raw = e.currentTarget.value;
          setTyped(raw);
          const n = parseNumber(raw, v);
          onChange(n === null ? null : { value: clamp(n, v) });
        }}
        onBlur={() => setTyped(null)}
      />
      <span className="unit" data-user-text>
        {v.unit || ''}
      </span>
      {/* Always there, and as wide as it can get, so "+1" never moves under a finger tapping quickly. */}
      <Steady
        className="pending"
        widest={[pendingWidest(step)]}
        title={pending === 0 ? undefined : t('log.tapsPending')}
      >
        {pending === 0 ? '' : (pending > 0 ? '+' : '−') + fmt(tidy(Math.abs(pending) * step), 3) + '…'}
      </Steady>
      <button
        ref={plus}
        className="plusbtn"
        type="button"
        aria-label={t('log.tap', { step: fmt(step, 3), name })}
        title={full ? t('log.tapFull', { max: fmt(v.max!) }) : undefined}
        // Off, but still focusable: the focus of a quick run of taps stays on it.
        aria-disabled={full || undefined}
        onClick={tap}
      >
        {'+' + fmt(step, 3)}
      </button>
      {tapping && tapping.undoable > 0 ? (
        <button
          className="textbtn"
          type="button"
          aria-label={t('log.undoTapLabel', { step: fmt(step, 3), name })}
          onClick={undo}
        >
          {t('log.undoTap', { step: fmt(step, 3) })}
        </button>
      ) : null}
    </div>
  );
}
