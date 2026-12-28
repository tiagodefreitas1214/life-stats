// A box to type in, with its name above it. What is wrong is said under it in words, with a sign, and the box is
// outlined in red: never the colour alone.
import { useId, type ComponentProps, type ReactNode } from 'react';
import { UiIcon } from '../icons/UiIcon';

export interface FieldProps extends ComponentProps<'input'> {
  label: ReactNode;
  hint?: string;
  /** What is wrong with what is typed, as a sentence. */
  problem?: string | null;
}

export function Field({ label, hint, problem, className, id, ...input }: FieldProps) {
  const own = useId();
  const field = id ?? own;
  const said = [hint ? field + '-hint' : '', problem ? field + '-problem' : ''].filter(Boolean).join(' ');
  return (
    <div className={'field' + (className ? ' ' + className : '')}>
      <label htmlFor={field}>{label}</label>
      <input
        id={field}
        type="text"
        aria-invalid={problem ? true : undefined}
        aria-describedby={said || undefined}
        {...input}
      />
      {hint ? (
        <p className="field-hint" id={field + '-hint'}>
          {hint}
        </p>
      ) : null}
      {problem ? (
        <p className="field-problem" id={field + '-problem'}>
          <UiIcon name="triangle-exclamation-point" lead />
          {problem}
        </p>
      ) : null}
    </div>
  );
}
