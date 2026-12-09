// The input under each Log card, one per kind of metric: a yes/no button, a row of numbers or level names, a slider
// for fine-grained ratings, and a number box with − and + for amounts and times. Each shows `value` and reports a new
// one through `onChange`; saving is the session's job.
import { useState, type CSSProperties } from 'react';
import { t } from '../i18n';
import type { Metric, Value } from '../types';
import { fmt, fmtClock, inputNumber, isHM, isSet, parseNumber } from '../util';
import { clamp, emptyOf, isSlider, sliderStart, snap, stepBy, toggleText } from './model';

interface ControlProps {
  m: Metric;
  value: Value;
  onChange: (value: Value) => void;
}

export function Control(p: ControlProps) {
  if (p.m.type === 'bool') return <Toggle {...p} />;
  if (isSlider(p.m)) return <Slider {...p} />;
  if (p.m.type === 'scale') return <ScaleButtons {...p} />;
  if (p.m.type === 'level') return <Levels {...p} />;
  return <Stepper {...p} />;
}

/** Done or not done. The config may name both answers in its own words. */
function Toggle({ m, value, onChange }: ControlProps) {
  const own = value === true ? m.yesLabel : m.noLabel;
  return (
    <button
      className="toggle"
      type="button"
      aria-pressed={value === true}
      data-user-text={own ? true : undefined}
      onClick={() => onChange(value !== true)}
    >
      {toggleText(m, value)}
    </button>
  );
}

/** A rating in whole steps (1–10): one button per number; pressing the chosen one again clears it. */
function ScaleButtons({ m, value, onChange }: ControlProps) {
  const numbers: number[] = [];
  for (let i = m.min ?? 0; i <= (m.max ?? 10); i++) numbers.push(i);
  return (
    <div className="scale" role="group" aria-label={m.label} data-user-text>
      {numbers.map((i) => (
        <button
          key={i}
          type="button"
          data-value={String(i)}
          aria-pressed={value === i}
          onClick={() => onChange(value === i ? null : i)}
        >
          {String(i)}
        </button>
      ))}
    </div>
  );
}

/** One button per level (None / Low / Moderate / High). The first is the default, so one is always chosen. */
function Levels({ m, value, onChange }: ControlProps) {
  const names = m.levels ?? [];
  return (
    <div
      className="scale levels"
      role="group"
      aria-label={m.label}
      data-user-text
      style={{ '--n': names.length } as CSSProperties}
    >
      {names.map((name, i) => (
        <button
          key={i}
          type="button"
          data-value={String(i)}
          aria-pressed={value === i}
          title={m.levelHints?.[i] || undefined}
          onClick={() => onChange(i)}
        >
          {name}
        </button>
      ))}
    </div>
  );
}

/**
 * A fine-grained rating (0–10 in 0.25 steps): drag the slider, or − / + by one step. Until it is touched it stays
 * "not rated", never 0; tapping the thumb of an unrated slider rates it where it waits.
 */
function Slider({ m, value, onChange }: ControlProps) {
  const unset = !isSet(value);
  const at = typeof value === 'number' ? value : sliderStart(m);
  const step = m.step ?? 1;
  // A click that doesn't move a rated thumb changes nothing, so it saves nothing.
  const take = (n: number) => {
    if (value !== n) onChange(n);
  };
  return (
    <div className={'slider' + (unset ? ' unset' : '')}>
      {/* Unrated, a card shows the hint in place of "/ 10" and Clear; compact rows keep "/ 10" and Clear's place, so
          the bar beside them never changes length, and show the hint only as the slider's tooltip (style.css). */}
      <div className="sliderhead">
        <span className="readout">{unset ? '–' : fmt(at)}</span>
        <span className="of">{'/ ' + m.max}</span>
        {unset ? <span className="notrated">{t('log.notRated')}</span> : null}
        <span className="spacer" />
        <button className="textbtn" type="button" onClick={() => onChange(null)}>
          {t('log.clear')}
        </button>
      </div>
      <div className="sliderrow">
        <button
          className="iconbtn"
          type="button"
          aria-label={t('log.decrease', { name: m.label })}
          onClick={() => onChange(snap(m, at - step))}
        >
          −
        </button>
        <input
          type="range"
          min={String(m.min ?? 0)}
          max={String(m.max ?? 10)}
          step={String(step)}
          aria-label={m.label}
          title={unset ? t('log.notRated') : undefined}
          data-user-text
          value={String(at)}
          onChange={(e) => take(Number(e.currentTarget.value))}
          onClick={(e) => take(Number(e.currentTarget.value))}
        />
        <button
          className="iconbtn"
          type="button"
          aria-label={t('log.increase', { name: m.label })}
          onClick={() => onChange(snap(m, at + step))}
        >
          +
        </button>
      </div>
    </div>
  );
}

/**
 * An amount or a time in a box, with − and + for one step. While the box has the focus it keeps what was typed
 * ("7,5", "3h45"); leaving it shows the value as saved ("7.5", "3:45"). Out-of-range numbers are kept inside min–max.
 */
function Stepper({ m, value, onChange }: ControlProps) {
  const [typed, setTyped] = useState<string | null>(null);
  const hm = isHM(m);
  const shown = (v: Value) => (typeof v !== 'number' ? '' : hm ? fmtClock(v) : inputNumber(v));
  return (
    <div className="stepper">
      <button
        className="iconbtn"
        type="button"
        aria-label={t('log.decrease', { name: m.label })}
        onClick={() => onChange(stepBy(m, value, -1))}
      >
        −
      </button>
      <input
        inputMode={hm ? 'text' : 'decimal'}
        placeholder={hm ? 'h:mm' : '–'}
        aria-label={m.label}
        data-user-text
        value={typed ?? shown(value)}
        onChange={(e) => {
          const text = e.currentTarget.value;
          setTyped(text);
          const n = parseNumber(text, m);
          onChange(n === null ? emptyOf(m) : clamp(n, m));
        }}
        onBlur={() => setTyped(null)}
      />
      <button
        className="iconbtn"
        type="button"
        aria-label={t('log.increase', { name: m.label })}
        onClick={() => onChange(stepBy(m, value, 1))}
      >
        +
      </button>
      <span className="unit" data-user-text={hm ? undefined : true}>
        {hm ? 'h:min' : m.unit || ''}
      </span>
    </div>
  );
}
