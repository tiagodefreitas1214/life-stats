// The button at the end of a metric's row on the Log: one part for every metric, soft grey with its plus in the main
// colour. Its words come from how the metric is answered (rowAsk). Once there is an answer it shows it, with a pen; a
// default or a kept last value shows in quiet text, alone; and while the row is open, a check closes it. A metric
// counted with +1 has its own pair: the day's total, which opens the row to type it, and the one tap that adds.
import type { ComponentProps } from 'react';
import { Steady } from '../components/Steady';
import { t } from '../i18n';
import { UiIcon } from '../icons/UiIcon';
import type { MetricVersionRow } from '../model/types';
import { numText } from '../util';

/** The widest texts a button can show while its row is open, so nothing beside it moves (Steady). */
export type Widest = readonly [string] | readonly [string, string];

/** What a row's button asks for, by how the metric is measured. A yes or no has its own: the tick, or its two words. */
export function rowAsk(v: MetricVersionRow): string {
  // One tap adds one step, so the button says how much that is, in the user's own step and unit: "+250 ml". Adding
  // one says only that: "+1".
  if (v.input === 'increment') return v.increment === null || v.increment === 1 ? '1' : numText(v, v.increment);
  if (v.type === 'scale') return t('row.rate');
  if (v.type === 'level') return t('row.pick');
  return t('row.add');
}

interface RowButtonProps extends Omit<ComponentProps<'button'>, 'children'> {
  /** The metric's name, which the user wrote: the button's own name says what it is for. */
  metric: string;
  version: MetricVersionRow;
  /** The answer in words ("7 h 45", "OK"); null while there is none. */
  answer: string | null;
  /** What a day with nothing logged shows, a default or the last value: said in quiet text, and stored only once kept. */
  shows?: string | null;
  /** What a screen reader says for either, when the words alone say nothing ("😠"). */
  spoken?: string;
  /** Its row is open: the button closes it, or keeps what is shown for the day. */
  open?: boolean;
  widest?: Widest;
}

/** What the button is for, in a sentence for a screen reader. */
function nameOf({ metric, version, answer, shows, spoken, open }: RowButtonProps): string {
  const words = spoken ?? answer ?? shows;
  if (answer !== null) return t(open ? 'row.done' : 'row.change', { answer: words, metric });
  if (shows) return t(open ? 'row.keep' : 'row.byDefault', { answer: words, metric });
  return open ? t('row.close', { metric }) : t('row.named', { word: rowAsk(version), metric });
}

export function RowButton(props: RowButtonProps) {
  const { metric, spoken, version, answer, shows, open = false, widest, className, ...rest } = props;
  const words = answer ?? shows ?? null;
  const said = words ?? (open ? null : rowAsk(version));
  const quiet = answer === null && !!shows && !open;
  return (
    <button
      type="button"
      className={'btn btn-soft btn-row' + (quiet ? ' is-default' : '') + (className ? ' ' + className : '')}
      aria-label={nameOf({ metric, version, answer, shows, spoken, open })}
      aria-expanded={open}
      data-user-text
      {...rest}
    >
      {words === null && !open ? <UiIcon name="plus" className="plus" /> : null}
      {said === null ? null : widest && open ? <Steady widest={widest}>{said}</Steady> : <span>{said}</span>}
      {open ? <UiIcon name={words === null ? 'x' : 'check'} className="plus" /> : null}
      {answer !== null && !open ? <UiIcon name="square-pen" className="pen" /> : null}
    </button>
  );
}

interface TapButtonsProps {
  metric: string;
  version: MetricVersionRow;
  /** The day's total in words, and whether it was logged or is only the default. */
  total: string;
  logged: boolean;
  /** The widest the total can get, so +1 never moves under a finger tapping quickly. */
  widest: Widest;
  open?: boolean;
  onTotal: () => void;
  onAdd: () => void;
  /** At the metric's highest value one more can't be added: what to say. Still focusable, so a run of taps keeps it. */
  full?: string | null;
  /** Taps still being saved: what to say, with a turning circle once it lasts. */
  saving?: string | null;
}

export function TapButtons(p: TapButtonsProps) {
  return (
    <span className="tapbtns">
      <button
        type="button"
        className={'btn tap-total' + (p.logged || p.open ? '' : ' is-default')}
        aria-label={t(p.open ? 'row.done' : 'row.change', { answer: p.total, metric: p.metric })}
        aria-expanded={p.open ?? false}
        data-user-text
        onClick={p.onTotal}
      >
        <Steady widest={p.widest}>{p.total}</Steady>
      </button>
      <button
        type="button"
        className="btn tap-add"
        aria-label={t('row.addStep', { step: rowAsk(p.version), metric: p.metric })}
        aria-disabled={!!p.full || undefined}
        title={p.full ?? p.saving ?? undefined}
        data-user-text
        onClick={p.onAdd}
      >
        <span className={'tap-sign' + (p.saving ? ' is-saving' : '')}>
          <UiIcon name="plus" className="plus" />
          {p.saving ? <UiIcon name="loader-circle" className="turning" /> : null}
        </span>
        {rowAsk(p.version)}
      </button>
    </span>
  );
}
