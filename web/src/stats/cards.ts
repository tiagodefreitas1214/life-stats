// A Stats card's pieces, with no DOM: the big number, the change against the period before, and the small trend.
import { dataStart, isYes, levelName, numOf, valueOf } from '../data';
import { bucketValue, bucketsOf, computeStat, isAverage, withUnit, type Gran, type Stat } from '../stats';
import { t } from '../i18n';
import type { Metric } from '../types';
import { isHM, listDays, shortDate } from '../util';
import type { Previous } from './range';

/** "12 of 31 days" → ["12", "of 31 days"], so the number can be set large. Times stay whole ("3 h 45 min"). */
export function splitMain(m: Metric, text: string): [string, string] {
  const t = !isHM(m) && text.match(/^(\S+)\s+(.+)$/);
  return t ? [t[1]!, t[2]!] : [text, ''];
}

/** "▲ +1.5 h" against the period before. The arrow stays neutral: up isn't good for every metric. */
export interface Delta {
  text: string;
  /** " vs same days last week" */
  against: string;
}

export function deltaOf(m: Metric, s: Stat, prev: Previous | null): Delta | null {
  if (!prev || !s.logged) return null;
  const p = computeStat(m, prev.from, prev.to, valueOf);
  if (!p.logged || p.value === null) return null;
  const d = (s.value ?? 0) - p.value;
  const word = (m.stat === 'sum' ? m.unit : s.unitWord) || '';
  const text = Math.abs(d) < 0.005 ? t('stats.noChange') : (d > 0 ? '▲ +' : '▼ −') + withUnit(Math.abs(d), word);
  return { text, against: ' ' + t('stats.vs', { label: prev.label }) };
}

/** The small trend: a line or columns per bucket, or for yes/no and levels over single days one square per day. */
export type Spark =
  | { kind: 'line' | 'cols'; points: { v: number | null }[] }
  | { kind: 'dots'; points: { v: 1 | 0 | undefined; tip: string }[] };

export function sparkOf(m: Metric, from: string, to: string, gran: Gran): Spark | null {
  const start = dataStart([m], from); // the trend starts where the metric does
  if (start === null || start > to) return null;
  if (m.type === 'level' && gran === 'day') {
    return {
      kind: 'dots',
      points: listDays(start, to).map((d) => {
        const v = valueOf(d, m.key);
        const none = v === undefined || v === null;
        return {
          v: none ? undefined : isYes(m, v) ? 1 : 0,
          tip: shortDate(d) + ': ' + (none ? t('stats.notLogged') : levelName(m, v)),
        };
      }),
    };
  }
  if (m.type === 'bool' && gran === 'day') {
    const yes = t(m.plainCount ? 'stats.yes' : 'stats.done'),
      no = t(m.plainCount ? 'stats.no' : 'stats.notDone');
    return {
      kind: 'dots',
      points: listDays(start, to).map((d) => {
        const v = numOf(d, m);
        return {
          v: v === 1 ? 1 : v === 0 ? 0 : undefined,
          tip: shortDate(d) + ': ' + (v === 1 ? yes : v === 0 ? no : t('stats.notLogged')),
        };
      }),
    };
  }
  return {
    kind: isAverage(m) ? 'line' : 'cols',
    points: bucketsOf(start, to, gran).map((b) => ({ v: bucketValue(m, b.days, gran).v })),
  };
}
