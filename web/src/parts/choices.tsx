// What is on or off, or one of a few: the tick of a yes or of one of several in a list, a switch, chips, a choice with
// its options side by side, and one with a line for each that says what it means.
import { useId, type ReactNode } from 'react';
import { UiIcon } from '../icons/UiIcon';

interface OnOff {
  on: boolean;
  onChange: (on: boolean) => void;
  /** What it says yes to: "Exercise: Done". */
  label: string;
  disabled?: boolean;
}

/** The circle of a yes or no answered with one tap: an outline, then full with a check. Another tap takes it back. */
export function Tick({ on, onChange, label, disabled }: OnOff) {
  return (
    <button
      type="button"
      className="tickbtn"
      aria-pressed={on}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!on)}
    >
      <UiIcon name="check" />
    </button>
  );
}

/** One of several that can be chosen together, in a list: the same tick, before what it chooses. The line presses it. */
export function TickLine(p: { on: boolean; onChange: (on: boolean) => void; children: ReactNode; disabled?: boolean }) {
  return (
    <label className="tickline">
      <input
        type="checkbox"
        checked={p.on}
        disabled={p.disabled}
        onChange={(e) => p.onChange(e.currentTarget.checked)}
      />
      <span className="tickline-mark">
        <UiIcon name="check" />
      </span>
      {p.children}
    </label>
  );
}

interface SwitchProps extends Omit<OnOff, 'label'> {
  /** What it turns on, where no <label> for its `id` says it. */
  label?: string;
  id?: string;
  describedBy?: string;
}

/** Something that is on or off for good, as a setting is. */
export function Switch({ on, onChange, label, disabled, id, describedBy }: SwitchProps) {
  return (
    <button
      type="button"
      className="switch"
      role="switch"
      id={id}
      aria-checked={on}
      aria-label={label}
      aria-describedby={describedBy}
      disabled={disabled}
      onClick={() => onChange(!on)}
    >
      <span />
    </button>
  );
}

/** A small button that is chosen or not, drawn 38 px high inside its 44 px to press. */
export function Chip(p: { on?: boolean; onClick: () => void; children: ReactNode; disabled?: boolean }) {
  return (
    <button type="button" className="chip-btn" aria-pressed={p.on} disabled={p.disabled} onClick={p.onClick}>
      <span>{p.children}</span>
    </button>
  );
}

export interface ChoiceProps<T extends string> {
  /** What is being chosen, read out: "Period". */
  label: string;
  options: readonly { value: T; text: ReactNode; disabled?: boolean }[];
  /** Null while it is none of them. */
  value: T | null;
  onChange: (value: T) => void;
  /** The chosen one pressed again, where that means something. */
  onAgain?: (value: T) => void;
}

interface OptionsProps<T extends string> {
  /** The id of what is asked, the heading over them. */
  labelledBy: string;
  /** The id of what is said about the choice as it is. */
  describedBy?: string;
  options: readonly { value: T; name: ReactNode; line: ReactNode }[];
  /** Null while none is chosen. */
  value: T | null;
  onChange: (value: T) => void;
}

/** One of a few that need a word each: its name, and a line of what it means. The arrow keys move between them. */
export function Options<T extends string>({ labelledBy, describedBy, options, value, onChange }: OptionsProps<T>) {
  const id = useId();
  return (
    <div className="options" role="radiogroup" aria-labelledby={labelledBy} aria-describedby={describedBy}>
      {options.map((o) => (
        <label key={o.value} className="option">
          <input
            type="radio"
            name={id}
            value={o.value}
            checked={o.value === value}
            aria-labelledby={id + o.value}
            aria-describedby={id + o.value + '-line'}
            onChange={() => onChange(o.value)}
          />
          <span className="option-mark" />
          <span className="option-words">
            <b id={id + o.value}>{o.name}</b>
            <span id={id + o.value + '-line'}>{o.line}</span>
          </span>
        </label>
      ))}
    </div>
  );
}

/** One of a few, side by side. They are radio buttons, so the arrow keys move between them as everywhere else. */
export function Choice<T extends string>({ label, options, value, onChange, onAgain }: ChoiceProps<T>) {
  const name = useId();
  return (
    <div className="segment" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <label key={o.value}>
          <input
            type="radio"
            name={name}
            value={o.value}
            checked={o.value === value}
            disabled={o.disabled}
            onChange={() => onChange(o.value)}
            onClick={onAgain && o.value === value ? () => onAgain(o.value) : undefined}
          />
          <span>{o.text}</span>
        </label>
      ))}
    </div>
  );
}
