// What a row of the Log and the card of a year goal end in: a button that opens what answers it, right there, and closes it
// again; or, for what is counted one by one, one pill with two numbers, the total and a raised piece with what one press
// adds. Both only draw the words they are given: a metric's are in RowButton.tsx, a goal's in timeline/goals/.
import type { ComponentProps } from 'react';
import { Steady } from '../components/Steady';
import { t } from '../i18n';
import { UiIcon } from '../icons/UiIcon';
import type { UiIconName } from '../icons/interface';

interface OpenButtonProps extends Omit<ComponentProps<'button'>, 'children'> {
  /** Its whole name, for a screen reader: the user's words are in it. */
  label: string;
  /** What it asks for, with a plus or another sign, while there is no answer. */
  ask: string;
  sign?: UiIconName;
  /** The answer in words, with a pen. */
  answer?: string | null;
  /** What shows with no answer, in quiet text. */
  shows?: string | null;
  /** What it opens is open: it closes it, and stores nothing. */
  open?: boolean;
}

export function OpenButton(props: OpenButtonProps) {
  const { label, ask, sign = 'plus', answer = null, shows = null, open = false, className, ...rest } = props;
  const words = open ? null : (answer ?? shows);
  const quiet = answer === null && !!shows && !open;
  return (
    <button
      type="button"
      className={'btn btn-soft btn-row' + (quiet ? ' is-default' : '') + (className ? ' ' + className : '')}
      aria-label={label}
      aria-expanded={open}
      data-user-text
      {...rest}
    >
      {words === null && !open ? <UiIcon name={sign} className="plus" /> : null}
      <span>{open ? t('row.close') : (words ?? ask)}</span>
      {open ? <UiIcon name="chevron-down" className="shut" /> : null}
      {answer !== null && !open ? <UiIcon name="square-pen" className="pen" /> : null}
    </button>
  );
}

/** The widest texts a number can come to, so nothing beside it moves (Steady). */
export type Widest = readonly [string] | readonly [string, string];

export interface PlusPillProps {
  /** The total in words, and whether it was written or is only a default. */
  total: string;
  logged: boolean;
  /** The widest the total can get, so "+1" never moves under a finger tapping quickly. */
  widest: Widest;
  /** The total opens what corrects it. */
  totalLabel: string;
  onTotal: () => void;
  /** What one press adds: "+1". */
  add: string;
  addLabel: string;
  onAdd: () => void;
  /** One more can't be added: what to say. Still focusable, so a run of taps keeps it. */
  full?: string | null;
  /** Taps still being saved: what to say, with a turning circle in place of the words once it lasts. */
  saving?: string | null;
}

export function PlusPill(p: PlusPillProps) {
  return (
    <span className="tapbtns">
      <button
        type="button"
        className={'btn tap-total' + (p.logged ? '' : ' is-default')}
        aria-label={p.totalLabel}
        aria-expanded={false}
        data-user-text
        onClick={p.onTotal}
      >
        <Steady widest={p.widest}>{p.total}</Steady>
      </button>
      <button
        type="button"
        className="btn tap-add"
        aria-label={p.addLabel}
        aria-disabled={!!p.full || undefined}
        title={p.full ?? p.saving ?? undefined}
        data-user-text
        onClick={p.onAdd}
      >
        {/* Another total starts the wait again, so pressing quickly never shows the circle, however long it all saves. */}
        <span key={p.total} className={'tap-face' + (p.saving ? ' is-saving' : '')}>
          <span className="tap-word">{p.add}</span>
          {p.saving ? <UiIcon name="loader-circle" className="turning" /> : null}
        </span>
      </button>
    </span>
  );
}
