// The button at the end of a metric's row on the Log: one part for every metric, soft grey with its plus in the main
// colour. Its words come from how the metric is answered (rowAsk), and once there is an answer it shows it, with a pen.
import type { ComponentProps } from 'react';
import { t } from '../i18n';
import { UiIcon } from '../icons/UiIcon';
import type { MetricVersionRow } from '../model/types';
import { numText } from '../util';

/** What a row's button asks for, by how the metric is measured. A yes or no has its own: the tick, or its two words. */
export function rowAsk(v: MetricVersionRow): string {
  // One tap adds one step, so the button says how much that is, in the user's own step and unit: "250 ml", "1".
  if (v.input === 'increment') return numText(v, v.increment ?? 1);
  if (v.type === 'scale') return t('row.rate');
  if (v.type === 'level') return t('row.pick');
  return t('row.add');
}

interface RowButtonProps extends Omit<ComponentProps<'button'>, 'children'> {
  /** The metric's name, which the user wrote: the button's own name says what it is for. */
  metric: string;
  version: MetricVersionRow;
  /** The answer in words ("7 h 45", "OK"); null while there is none. A +1 metric keeps its plus whatever its total. */
  answer: string | null;
}

export function RowButton({ metric, version, answer, className, ...rest }: RowButtonProps) {
  const adds = version.input === 'increment';
  const words = answer === null || adds ? rowAsk(version) : answer;
  const name =
    answer !== null && !adds
      ? t('row.change', { answer, metric })
      : adds
        ? t('row.addStep', { step: words, metric })
        : t('row.named', { word: words, metric });
  return (
    <button
      type="button"
      className={'btn btn-soft btn-row' + (className ? ' ' + className : '')}
      aria-label={name}
      data-user-text
      {...rest}
    >
      {answer === null || adds ? <UiIcon name="plus" className="plus" /> : null}
      <span>{words}</span>
      {answer !== null && !adds ? <UiIcon name="square-pen" className="pen" /> : null}
    </button>
  );
}
