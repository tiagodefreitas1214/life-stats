// Months at a glance and Everything logged, with no DOM: what each cell says.
import { firstLogged, isYes, levelName, valueOf } from '../data';
import { bucketValue, refStatus, refsFor, statusLabel, valueText, type Bucket, type Status } from '../stats';
import { t } from '../i18n';
import type { Metric } from '../types';
import { fmt1, fmtClock, inputNumber, isHM, isSet, monthName } from '../util';

export type MonthCell =
  { kind: 'notyet'; title: string } | { kind: 'value'; status: Status; text: string; title: string };

/** One metric in one month: not tracked yet, or its monthly value with its goal status. */
export function monthCell(m: Metric, b: Bucket): MonthCell {
  const first = firstLogged[m.key];
  if (!first || b.days[b.days.length - 1]! < first) {
    return { kind: 'notyet', title: t('months.notYet', { name: m.label, month: monthName(b.key) }) };
  }
  const refs = refsFor(m, 'month');
  const r = bucketValue(m, b.days, 'month');
  const st = refStatus(r.v, refs);
  const icon = st === 'good' ? '★ ' : st === 'ok' ? '✓ ' : st === 'low' ? '! ' : '';
  const title =
    m.label +
    ', ' +
    monthName(b.key) +
    ': ' +
    (r.v === null
      ? t('months.nothing')
      : valueText(m, r.v, 'month') +
        (st !== 'neutral' ? ' · ' + statusLabel(st, refs) : '') +
        ' · ' +
        t('series.loggedOf', { logged: r.logged, count: r.n }));
  return { kind: 'value', status: st, text: r.v === null ? '·' : icon + fmt1(r.v), title };
}

/** A day's value in the Everything logged table: ✓ for yes, the level's name, the number; – no, · blank. */
export function loggedCell(m: Metric, day: string): { text: string; cls: string } {
  const v = valueOf(day, m.key);
  if (m.type === 'bool') return { cls: v ? 'yes' : 'none', text: v ? '✓' : '–' };
  if (m.type === 'level') {
    if (!isSet(v)) return { cls: 'none', text: '·' };
    return isYes(m, v) ? { cls: 'yes', text: levelName(m, v) } : { cls: 'none', text: '–' };
  }
  if (!isSet(v)) return { cls: 'none', text: '·' };
  return {
    cls: '',
    text: isHM(m) && typeof v === 'number' ? fmtClock(v) : typeof v === 'number' ? inputNumber(v) : String(v),
  };
}
