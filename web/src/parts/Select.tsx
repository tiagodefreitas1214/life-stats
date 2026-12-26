// A list to choose one from, with the app's look: closed, a round field with an arrow; open, round corners, each option
// with its icon or its category's dot, and a check on the chosen one. A real <select>: its keys, its typing to find a
// name and what a screen reader says are the browser's. Where the browser can't give its list a look (parts.css,
// "base-select"), it opens its own.
import type { CSSProperties, ReactNode } from 'react';
import { UiIcon } from '../icons/UiIcon';

export interface SelectProps {
  id?: string;
  /** What is being chosen, read out, where no <label> says it. */
  label?: string;
  value: string;
  onChange: (value: string) => void;
  /** <Option>s, and <optgroup>s of them. */
  children: ReactNode;
  /** The icon of what is chosen, inside the closed list, and its colour. */
  mark?: ReactNode;
  style?: CSSProperties;
  /** Nothing is chosen, or it says so: in quiet. */
  quiet?: boolean;
  /** The names in it are the user's own. */
  userText?: boolean;
}

export function Select({ id, label, value, onChange, children, mark, style, quiet, userText }: SelectProps) {
  return (
    <span className="pick" style={style}>
      {mark}
      <select
        id={id}
        className={quiet ? 'is-empty' : undefined}
        aria-label={label}
        value={value}
        data-user-text={userText || undefined}
        onChange={(e) => onChange(e.currentTarget.value)}
      >
        {children}
      </select>
      <UiIcon name="chevron-down" />
    </span>
  );
}

/** One of them: its icon or dot, in the colour of `style`, and its words, the user's own or the page's. */
export function Option(p: {
  value: string;
  text: ReactNode;
  mark?: ReactNode;
  style?: CSSProperties;
  userText?: boolean;
}) {
  return (
    <option value={p.value} style={p.style} data-user-text={p.userText || undefined}>
      {p.mark}
      {p.text}
    </option>
  );
}
