// A date in a form (design.md, "The calendar"): a box to type it in, read by readDate.ts, and in it the button that opens
// the calendar. What it understood shows as the box is left, and what it didn't, it says in words. It holds one text: a
// day ('2026-12-22'), nothing, or what was typed and couldn't be read or chosen, so the form around it can neither
// lose it nor save it (`isDay`, `dateProblem`).
import { useId, useRef, useState } from 'react';
import { t } from '../i18n';
import { UiIcon } from '../icons/UiIcon';
import type { Day } from '../model/types';
import { Calendar } from './Calendar';
import type { Limits } from './month';
import { Popup } from './Popup';
import { dateProblem, isDay, readDate, writeDate } from './readDate';

export interface DateBoxProps extends Limits {
  id?: string;
  /** What the date is for, read out when nothing else beside the box says it. */
  label?: string;
  /** The id of the words that say what it is for. */
  labelledBy?: string;
  /** What is said of it beside it. */
  describedBy?: string | undefined;
  value: string;
  onChange: (value: string) => void;
  today: Day;
  /** A date to come: with no year it is the next such day. */
  toCome?: boolean;
  /** What the form around it finds wrong with it, as a sentence; what was typed comes first. */
  problem?: string | null;
  placeholder?: string;
  /** With no button of its own: the calendar is already in view beside it. */
  alone?: boolean;
  onFocus?: () => void;
}

export function DateBox(props: DateBoxProps) {
  const { value, onChange, today, min, max, toCome, label, labelledBy, describedBy, placeholder } = props;
  const own = useId();
  const id = props.id ?? own;
  const options = { today, min, max, ...(toCome === undefined ? {} : { toCome }) };
  /** What is being typed; null once it is left. */
  const [typed, setTyped] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const wrong = dateProblem(value, options);
  const problem = typed === null ? (wrong ?? props.problem) : null;

  /** Reads what was typed; true when nothing is wrong with it. */
  const read = (): boolean => {
    if (typed === null) return wrong === null;
    const text = typed.trim();
    const { day } = text ? readDate(text, options) : { day: '' };
    setTyped(null);
    if ((day ?? text) !== value) onChange(day ?? text);
    return day !== undefined;
  };

  return (
    <>
      <div className={'datebox' + (props.alone ? ' is-alone' : '')}>
        <input
          id={id}
          type="text"
          autoComplete="off"
          placeholder={placeholder}
          aria-label={label}
          aria-invalid={problem ? true : undefined}
          aria-describedby={[describedBy, problem ? id + '-date' : ''].filter(Boolean).join(' ') || undefined}
          value={typed ?? (isDay(value) ? writeDate(value) : value)}
          onChange={(e) => setTyped(e.currentTarget.value)}
          onFocus={props.onFocus}
          onBlur={read}
          onKeyDown={(e) => {
            // Enter would send the form: not with a date it can't use. Escape closes what holds it, which has to know.
            if (e.key === 'Enter' && !read()) e.preventDefault();
            else if (e.key === 'Escape') read();
          }}
        />
        {props.alone ? null : (
          <button
            ref={button}
            type="button"
            className="datebox-open"
            aria-label={label ? t('calendar.openFor', { label }) : t('calendar.open')}
            aria-describedby={labelledBy}
            aria-expanded={open}
            title={t('calendar.open')}
            onClick={() => setOpen(!open)}
          >
            <UiIcon name="calendar-days" />
          </button>
        )}
        {open ? (
          <Popup opener={button} label={label ?? t('calendar.open')} onClose={() => setOpen(false)}>
            <Calendar
              value={isDay(value) ? value : null}
              today={today}
              min={min}
              max={max}
              onPick={(day) => {
                setTyped(null);
                setOpen(false);
                onChange(day);
              }}
            />
          </Popup>
        ) : null}
      </div>
      {problem ? (
        <p className="field-problem" id={id + '-date'}>
          <UiIcon name="triangle-exclamation-point" lead />
          {problem}
        </p>
      ) : null}
    </>
  );
}

export interface DateFieldProps extends Omit<DateBoxProps, 'label' | 'labelledBy' | 'describedBy'> {
  label: string;
  /** What to know about it; without one, how it can be typed. */
  hint?: string;
}

export function DateField({ label, hint = t('date.hint'), ...box }: DateFieldProps) {
  const own = useId();
  const id = box.id ?? own;
  return (
    <div className="field">
      <label htmlFor={id} id={id + '-label'}>
        {label}
      </label>
      <DateBox {...box} id={id} labelledBy={id + '-label'} describedBy={id + '-hint'} />
      <p className="field-hint" id={id + '-hint'}>
        {hint}
      </p>
    </div>
  );
}
