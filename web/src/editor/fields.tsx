// The creator's form controls: a labelled field with its problems under it, a text or number box, a choice of a few
// values, and a switch. Native inputs, so the keyboard and screen readers work as everywhere; a field with a problem
// is marked invalid and points at the words that say why. Editing, what the edit will do shows under the field that
// causes it too (NotesContext), so every field says its own without each screen passing it on.
import { createContext, useContext, type ReactNode } from 'react';

/** The problems shown at each field of the form, in words. */
export type Problems = ReadonlyMap<string, readonly string[]>;

const NONE: Problems = new Map();

/** What an edit will do, in words, at each field (effects.ts). Empty for a new metric. */
export const NotesContext = createContext<Problems>(NONE);

/** The id of a field's input, from its name on the form. */
export const inputId = (field: string) => 'ed-' + field.replace(/[^a-zA-Z0-9-]/g, '-');

/** What marks an input invalid and ties it to its problems. */
export function invalid(field: string, problems: Problems) {
  const said = problems.get(field);
  return said?.length ? { 'aria-invalid': true, 'aria-describedby': inputId(field) + '-problem' } : {};
}

/** A field's problems, under it, then what the edit will do there. */
export function FieldProblems({ field, problems = NONE }: { field: string; problems?: Problems }) {
  const said = problems.get(field);
  const notes = useContext(NotesContext).get(field);
  return (
    <>
      {said?.length ? (
        <div className="ed-problem" id={inputId(field) + '-problem'}>
          {said.map((p) => (
            <div key={p}>{p}</div>
          ))}
        </div>
      ) : null}
      {notes?.length ? (
        <div className="ed-note">
          {notes.map((n) => (
            <div key={n}>{n}</div>
          ))}
        </div>
      ) : null}
    </>
  );
}

interface FieldProps {
  field: string;
  label: ReactNode;
  problems: Problems;
  hint?: ReactNode;
  children: ReactNode;
  className?: string;
}

/** A label, its input (children, with the field's id), a hint, and the field's problems. */
export function Field({ field, label, problems, hint, children, className }: FieldProps) {
  return (
    <div className={'ed-field' + (className ? ' ' + className : '')}>
      <label htmlFor={inputId(field)}>{label}</label>
      {children}
      {hint ? <div className="hint">{hint}</div> : null}
      <FieldProblems field={field} problems={problems} />
    </div>
  );
}

interface TextProps {
  field: string;
  value: string;
  onChange: (value: string) => void;
  problems: Problems;
  maxLength?: number;
  placeholder?: string;
  /** Numbers: a narrow box with the decimal keyboard. */
  number?: boolean;
  /** What the user writes is theirs: never translated. */
  userText?: boolean;
  autoFocus?: boolean;
  onEnter?: () => void;
  /** When the focus leaves it: what follows from the value as typed (a step raises the decimals). */
  onLeave?: () => void;
  /** The keyboard a phone offers: decimal for a number, text for a time ("0:15"). */
  time?: boolean;
  label?: string;
}

/** A text box, or a number box that keeps what was typed ("7,"), for one field of the form. */
export function TextBox(p: TextProps) {
  return (
    <input
      className={'text' + (p.number ? ' ed-num' : '')}
      id={inputId(p.field)}
      type="text"
      inputMode={p.number && !p.time ? 'decimal' : undefined}
      value={p.value}
      maxLength={p.maxLength}
      placeholder={p.placeholder}
      aria-label={p.label}
      data-user-text={p.userText || undefined}
      autoFocus={p.autoFocus}
      autoComplete="off"
      onChange={(e) => p.onChange(e.currentTarget.value)}
      onBlur={p.onLeave}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && p.onEnter) {
          e.preventDefault();
          p.onEnter();
        }
      }}
      {...invalid(p.field, p.problems)}
    />
  );
}

/** A choice of a few values, as a select. */
export function Choice<V extends string>(p: {
  field: string;
  value: V;
  options: readonly { value: V; label: string }[];
  onChange: (value: V) => void;
  label?: string;
}) {
  return (
    <select
      id={inputId(p.field)}
      value={p.value}
      aria-label={p.label}
      onChange={(e) => p.onChange(e.currentTarget.value as V)}
    >
      {p.options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

/** An on/off switch with its label and an optional line under it. */
export function Switch(p: {
  field: string;
  on: boolean;
  label: string;
  hint?: ReactNode;
  onChange: (on: boolean) => void;
}) {
  return (
    <div className="ed-field ed-switch">
      <label>
        <input
          type="checkbox"
          role="switch"
          id={inputId(p.field)}
          checked={p.on}
          aria-describedby={p.hint ? inputId(p.field) + '-hint' : undefined}
          onChange={(e) => p.onChange(e.currentTarget.checked)}
        />
        <span>{p.label}</span>
      </label>
      {p.hint ? (
        <div className="hint" id={inputId(p.field) + '-hint'}>
          {p.hint}
        </div>
      ) : null}
      <FieldProblems field={p.field} />
    </div>
  );
}
