// A number that is typed or stepped, large, in the box that opens in a row of the Log and in the card of a year goal: the
// number with its unit, − and + at its sides, the user's own usual ones under it, and "Done". Each says what was typed or
// pressed and stores nothing: what a number means, and how it is written, is whose box it is.
import { useState, type CSSProperties, type ReactNode } from 'react';
import { t } from '../i18n';
import { Button, IconButton } from './Button';

interface NumberInputProps {
  /** What it is of, read out: the user's words. */
  label: string;
  value: number | null;
  /** What shows, quiet, with no value: a default, or the last one. */
  hint?: number | null;
  /** Shown with neither. */
  nothing?: string;
  /** How a number is written in it, and what was typed as a number: null for nothing, or what isn't one. */
  write: (n: number) => string;
  read: (typed: string) => number | null;
  onChange: (n: number | null) => void;
  /** A time is typed with letters too ("3h45"). */
  letters?: boolean;
  describedBy?: string | undefined;
}

/**
 * A number to type. While it has the focus it keeps what was typed ("7,5", "3h45"); leaving it, or changing the number by
 * another way, shows the value as it would be stored ("7.5", "3 h 45").
 */
export function NumberInput(p: NumberInputProps) {
  const [typed, setTyped] = useState<string | null>(null);
  const { hint = null, nothing = '' } = p;
  // A button that changed it may not take the focus (Safari's never do).
  const isTyped = typed !== null && p.read(typed) === p.value;
  return (
    <input
      className={hint === null && nothing ? 'is-open-ended' : undefined}
      type="text"
      inputMode={p.letters ? 'text' : 'decimal'}
      autoComplete="off"
      placeholder={hint === null ? nothing : p.write(hint)}
      aria-label={p.label}
      aria-describedby={p.describedBy}
      data-user-text
      value={isTyped ? typed : p.value === null ? '' : p.write(p.value)}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => {
        const raw = e.currentTarget.value;
        setTyped(raw);
        p.onChange(p.read(raw));
      }}
      onBlur={() => setTyped(null)}
    />
  );
}

interface AroundProps {
  /** The letters of the widest number it can hold. */
  room: number;
  /** What it is in, beside it. */
  unit: string | null;
  children: ReactNode;
}

const Around = ({ look, room, unit, children }: AroundProps & { look: string }) => (
  <span className={look + (unit ? ' has-unit' : '')} style={{ '--room': room } as CSSProperties}>
    {children}
    {unit ? (
      <span className="unit" data-user-text>
        {unit}
      </span>
    ) : null}
  </span>
);

/** A number on a line of its own, and what it is in beside it. */
export const LargeNumber = (p: AroundProps) => <Around look="bar-number" {...p} />;

/** The same in a frame, between − and +. */
export const Figure = (p: AroundProps) => <Around look="figure" {...p} />;

interface StepButtonProps {
  dir: 1 | -1;
  /** Whose number it moves. */
  name: string;
  onClick: () => void;
}

/** − or +, one step. */
export const StepButton = ({ dir, name, onClick }: StepButtonProps) => (
  <IconButton
    icon={dir < 0 ? 'minus' : 'plus'}
    label={t(dir < 0 ? 'log.decrease' : 'log.increase', { name })}
    onClick={onClick}
  />
);

interface QuickProps {
  values: readonly number[];
  chosen: number | null;
  write: (n: number) => string;
  onPick: (n: number) => void;
}

/** The user's own usual values, each shown with one press and stored with "Done". */
export function Quick({ values, chosen, write, onPick }: QuickProps) {
  if (!values.length) return null;
  return (
    <div className="quick" role="group" aria-label={t('row.quick')}>
      {values.map((n) => (
        <Button key={n} aria-pressed={chosen === n} data-user-text onClick={() => onPick(n)}>
          {write(n)}
        </Button>
      ))}
    </div>
  );
}

/** "Done", as wide as there is room. Its whole name says what it stores. */
export const Done = ({ label, onClick, saving }: { label: string; onClick: () => void; saving?: boolean }) => (
  <Button kind="calm" className="row-done" aria-label={label} onClick={onClick} saving={saving}>
    {t('row.finished')}
  </Button>
);
