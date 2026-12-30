// The button at the end of a metric's row on the Log: one part for every metric, soft grey with its plus in the main
// colour. Its words come from how the metric is answered (rowAsk). Once there is an answer it shows it, with a pen; a
// default or a kept last value shows in quiet text, alone; and while the row is open it only closes it. A metric
// counted with +1 has one pill with two numbers (design/log.md): the day's total, which opens the row to correct it,
// and a raised piece with what one press adds. How both are drawn is in AnswerButtons.tsx.
import type { ComponentProps } from 'react';
import { t } from '../i18n';
import type { MetricVersionRow } from '../model/types';
import { fmt, isHM, numShort, numText } from '../util';
import { OpenButton, PlusPill, type PlusPillProps } from './AnswerButtons';

/** What one press of a +1 metric adds, as its pill says it: "+1", "+0.25", "+30 min". Its unit is said aloud only. */
export function stepShown(v: MetricVersionRow): string {
  const n = v.increment ?? 1;
  return '+' + (isHM(v) ? numShort(v, n) : fmt(n, v.decimals === 3 ? 3 : 2));
}

/** What a row's button asks for, by how the metric is measured. A yes or no has its own: the tick, or its two words. */
export function rowAsk(v: MetricVersionRow): string {
  // One tap adds one step, said aloud in the user's own step and unit: "Add 250 ml: Water".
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
  /** Its row is open: the button closes it, and stores nothing. */
  open?: boolean;
}

/** What the button is for, in a sentence for a screen reader. */
function nameOf({ metric, version, answer, shows, spoken, open }: RowButtonProps): string {
  const words = spoken ?? answer ?? shows;
  if (open) return t('row.closeNamed', { metric });
  if (answer !== null) return t('row.change', { answer: words, metric });
  if (shows) return t('row.byDefault', { answer: words, metric });
  return t('row.named', { word: rowAsk(version), metric });
}

export function RowButton({ metric, version, spoken, ...rest }: RowButtonProps) {
  return <OpenButton {...rest} label={nameOf({ metric, version, spoken, ...rest })} ask={rowAsk(version)} />;
}

interface TapButtonsProps extends Omit<PlusPillProps, 'totalLabel' | 'add' | 'addLabel'> {
  metric: string;
  version: MetricVersionRow;
}

export function TapButtons({ metric, version, ...pill }: TapButtonsProps) {
  return (
    <PlusPill
      {...pill}
      totalLabel={t('row.change', { answer: pill.total, metric })}
      add={stepShown(version)}
      addLabel={t('row.addStep', { step: rowAsk(version), metric })}
    />
  );
}
