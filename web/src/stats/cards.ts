// A Stats card's pieces, with no DOM: the big number, the change against the period before, and the small trend.
import { t } from '../i18n';
import {
  bucketValue,
  bucketsOf,
  dayValues,
  isAverage,
  levelNameOf,
  startIn,
  statOf,
  type Gran,
  type Shown,
  type Stat,
} from '../stats';
import { fmt, isHM, numText, plural, shortDate } from '../util';
import type { Previous } from './range';

/** "12 of 31 days" → ["12", "of 31 days"], so the number can be set large. Times stay whole ("3 h 45 min"). */
export function splitMain(s: Shown, text: string): [string, string] {
  const m = !isHM(s.version) && text.match(/^(\S+)\s+(.+)$/);
  return m ? [m[1]!, m[2]!] : [text, ''];
}

/** "+1.5 h" against the period before. The arrow stays neutral: up isn't good for every metric. */
export interface Delta {
  text: string;
  icon: 'trending-up' | 'trending-down' | null;
  /** " vs same days last week" */
  against: string;
}

/** A difference in the card's own words: "1.5 h", "3 days", "0.4". */
function differenceText(s: Shown, d: number): string {
  if (s.summary === 'yes' || s.summary === 'level') return plural(Math.round(d), 'day');
  return s.version.unit ? numText(s.version, d) : fmt(d);
}

export function deltaOf(s: Shown, stat: Stat, prev: Previous | null): Delta | null {
  if (!prev || stat.value === null) return null;
  const p = statOf(s, prev.from, prev.to);
  if (p.value === null) return null;
  const d = stat.value - p.value;
  const same = Math.abs(d) < 0.005;
  const text = same ? t('stats.noChange') : (d > 0 ? '+' : '−') + differenceText(s, Math.abs(d));
  const icon = same ? null : d > 0 ? 'trending-up' : 'trending-down';
  return { text, icon, against: ' ' + t('stats.vs', { label: prev.label }) };
}

/** The small trend: a line or columns per bucket, or for yes/no and levels over single days one square per day. */
export type Spark =
  | { kind: 'line' | 'cols'; points: { v: number | null }[] }
  | { kind: 'dots'; points: { v: 1 | 0 | undefined; tip: string }[] };

export function sparkOf(s: Shown, from: string, to: string, gran: Gran): Spark | null {
  const start = startIn(s.def, from, to); // the trend starts where the metric does
  if (start === null) return null;
  const dv = dayValues(s, start, to);
  if (!dv.v.some((v) => v !== null)) return null;
  if ((s.summary === 'level' || s.summary === 'yes') && gran === 'day') {
    const bool = s.summary === 'yes';
    const lower = s.def.metric.better === 'lower';
    const yes = t(lower ? 'stats.yes' : 'stats.done'),
      no = t(lower ? 'stats.no' : 'stats.notDone');
    return {
      kind: 'dots',
      points: dv.days.map((d, i) => {
        const v = dv.v[i];
        const answer = dv.yes[i];
        const said =
          v === null || v === undefined
            ? t('stats.notLogged')
            : bool
              ? answer === 1
                ? yes
                : no
              : levelNameOf(s, v, d);
        return { v: answer === null || answer === undefined ? undefined : answer, tip: shortDate(d) + ': ' + said };
      }),
    };
  }
  return {
    kind: isAverage(s) ? 'line' : 'cols',
    points: bucketsOf(start, to, gran).map((b) => ({ v: bucketValue(s, dv, b, gran).v })),
  };
}
