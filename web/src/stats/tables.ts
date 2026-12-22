// Months at a glance and Everything logged, with no DOM: what each cell says.
import { readingOn } from '../data';
import { t } from '../i18n';
import { noneLevelOn } from '../metrics/defs';
import {
  bucketValue,
  goalSummary,
  levelNameOf,
  startIn,
  valueText,
  type Bucket,
  type DayValues,
  type Shown,
  type Status,
} from '../stats';
import { fmt1, fmtClock, inputNumber, isHM, monthName } from '../util';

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
  const icon = st === 'good' ? '★ ' : st === 'ok' ? '✓ ' : st === 'low' ? '! ' : '';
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
  return { kind: 'value', status: st, text: r.v === null ? '·' : icon + fmt1(r.v), title };
}

/**
 * A day's value in the Everything logged table, as logged: ✓ for yes, the level's name, the number; – for no and for
 * a default (no, 0, the "none" level), · for nothing. `name` says the text is a level's name, which the user wrote.
 */
export function loggedCell(s: Shown, day: string): { text: string; cls: string; name?: true } {
  const r = readingOn(s.def, day);
  if (r.kind !== 'logged' || r.value === null || !r.version) {
    return r.kind === 'default' && r.counts ? { cls: 'none', text: '–' } : { cls: 'none', text: '·' };
  }
  const v = r.value;
  if (r.version.type === 'bool') return v === 1 ? { cls: 'yes', text: '✓' } : { cls: 'none', text: '–' };
  if (r.version.type === 'level') {
    const none = noneLevelOn(s.def, day)?.score ?? -Infinity;
    return v > none
      ? { cls: 'yes', text: r.level?.name ?? levelNameOf(s, v, day), name: true }
      : { cls: 'none', text: '–' };
  }
  return { cls: '', text: isHM(r.version) ? fmtClock(v) : inputNumber(v) };
}
