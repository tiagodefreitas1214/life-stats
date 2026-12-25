// Months at a glance, with no DOM: what each cell says.
import { t } from '../i18n';
import {
  bucketValue,
  goalSummary,
  startIn,
  valueText,
  type Bucket,
  type DayValues,
  type Shown,
  type Status,
} from '../stats';
import { fmt1, monthName } from '../util';

export type MonthCell =
  { kind: 'notyet'; title: string } | { kind: 'value'; status: Status; text: string; title: string };

/**
 * One metric in one month: not tracked yet, or its monthly value with how its goal did that month (judged by its own
 * days, weeks or months, as the cards are). `dv` holds its values over the whole range, read once for every month.
 */
export function monthCell(s: Shown, b: Bucket, dv: DayValues | null): MonthCell {
  const first = b.days[0]!;
  const last = b.days.at(-1)!;
  const start = startIn(s.def, first, last);
  if (start === null || !dv) {
    return { kind: 'notyet', title: t('months.notYet', { name: s.name, month: monthName(b.key) }) };
  }
  const r = bucketValue(s, dv, { key: b.key, days: b.days.filter((d) => d >= start) }, 'month');
  const goal = r.v === null ? null : goalSummary(s, first, last);
  const st: Status = r.v === null ? 'empty' : goal && !goal.open ? goal.status : 'neutral';
  const title =
    s.name +
    ', ' +
    monthName(b.key) +
    ': ' +
    (r.v === null
      ? t('months.nothing')
      : valueText(s, r.v, 'month') +
        (goal ? ' · ' + goal.text : '') +
        ' · ' +
        t('series.countedOf', { counted: r.counted, count: r.n }));
  return { kind: 'value', status: st, text: r.v === null ? '·' : fmt1(r.v), title };
}
