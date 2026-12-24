// The bar that answers a rating or an amount with a lowest and a highest: it moves with a finger, the mouse or the
// arrow keys. Before it is touched its handle waits in the middle, with nothing filled: what it shows is stored only
// once it is moved, or pressed where it is.
import type { CSSProperties } from 'react';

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
  disabled?: boolean;
}

export function Bar({ label, min, max, step, value, start, onChange, say, disabled }: BarProps) {
  const at = value ?? start;
  const share = max > min ? (at - min) / (max - min) : 0;
  return (
    <span className={'slide' + (value === null ? ' is-untouched' : '')} style={{ '--at': share } as CSSProperties}>
      <span className="slide-end" aria-hidden="true">
        {say(min)}
      </span>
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
      <span className="slide-end" aria-hidden="true">
        {say(max)}
      </span>
    </span>
  );
}
