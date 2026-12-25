// The bar that answers a rating or an amount with a lowest and a highest: it moves with a finger, the mouse or the
// arrow keys. Before it is touched its handle waits in the middle, with nothing filled: what it shows is stored only
// once it is moved, or pressed where it is. Under it, its two ends and, where there is one, the goal at its place.
import type { CSSProperties } from 'react';

/** The goal under a bar: a mark at its place (two for "stay between") and its words. */
export interface BarMark {
  marks: readonly number[];
  words: string;
  /** Whether the number at each end stays beside those words: 'tight' gives way on a narrow bar, 'taken' always. */
  low: 'free' | 'tight' | 'taken';
  high: 'free' | 'tight' | 'taken';
}

export interface BarProps {
  /** The metric's name, which the user wrote. */
  label: string;
  min: number;
  max: number;
  step: number;
  /** null: not touched yet. */
  value: number | null;
  /** Where the handle waits until then. */
  start: number;
  onChange: (value: number) => void;
  /** The value in words, for a screen reader: "6.5 km". */
  say: (value: number) => string;
  goal?: BarMark | null;
  disabled?: boolean;
}

export function Bar({ label, min, max, step, value, start, onChange, say, goal, disabled }: BarProps) {
  const at = value ?? start;
  const share = (n: number) => (max > min ? (n - min) / (max - min) : 0);
  const place = (n: number) => ({ '--at': share(n) }) as CSSProperties;
  const middle = goal ? goal.marks.reduce((sum, m) => sum + m, 0) / goal.marks.length : 0;
  return (
    <span className={'slide' + (value === null ? ' is-untouched' : '')} style={place(at)}>
      <input
        type="range"
        aria-label={label}
        data-user-text
        min={min}
        max={max}
        step={step}
        value={at}
        aria-valuetext={say(at)}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.currentTarget.value))}
        onClick={(e) => {
          // Pressed where the handle waits, nothing moves, so the browser tells no change: it is an answer all the same.
          if (value === null) onChange(Number(e.currentTarget.value));
        }}
      />
      <span className="slide-under" aria-hidden="true">
        <span className="slide-end" data-room={goal?.low}>
          {say(min)}
        </span>
        {goal ? (
          <span className="slide-goal">
            {goal.marks.map((m) => (
              <i key={m} style={place(m)} />
            ))}
            <span data-user-text style={place(middle)}>
              {goal.words}
            </span>
          </span>
        ) : null}
        <span className="slide-end" data-room={goal?.high}>
          {say(max)}
        </span>
      </span>
    </span>
  );
}
