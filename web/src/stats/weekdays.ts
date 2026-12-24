// By weekday, with no DOM: each metric's average on each day of the week, from its first day on, and the weekdays
// that stand out. Yes/no habits and levels show the share of days done (a level counts as a day with any above
// "none"); a default counts once its day is over, as everywhere in Stats.
import { groupedDefs, type CategoryWithSlot } from '../data';
import { t } from '../i18n';
import { dayValues, shownOf, startIn, type Shown } from '../stats';
import { fmt, mean, numText, plural, weekdayIndex } from '../util';

/** An average of a weekday needs that weekday logged this many times. */
export const MIN_WEEKS = 2;

const yesNoLike = (s: Shown) => s.summary === 'yes' || s.summary === 'level';

/** A weekday average in the metric's own words: "70%" for yes/no, "7.5 h", "3 h 45 min", "6.8". */
const weekdayText = (s: Shown, v: number) =>
  yesNoLike(s) ? Math.round(v * 100) + '%' : s.version.unit ? numText(s.version, v) : fmt(v);

interface WeekdayCell {
  /** null with fewer than MIN_WEEKS days logged on that weekday. */
  v: number | null;
  text: string;
  title: string;
  /** How far towards the row's highest weekday, 0 to 1: the cell's shade. */
  shade: number;
}

interface WeekdayRow {
  s: Shown;
  /** By weekday index, 0 = Monday (util.ts, WEEKDAYS). */
  cells: WeekdayCell[];
}

interface WeekdayNote {
  s: Shown;
  cat: CategoryWithSlot;
  /** "has been highest on Mondays so far: 7.5 h against 7 h overall (5 Mondays)." (after the metric's name) */
  text: string;
}

export interface Weekdays {
  groups: { cat: CategoryWithSlot; rows: WeekdayRow[] }[];
  notes: WeekdayNote[];
  hint: string;
  /** The most any metric has of one weekday: under MIN_WEEKS there is no average to show yet. */
  weeks: number;
}

interface Standout {
  z: number;
  i: number;
  n: number;
  v: number;
}

/** null when nothing was logged in the range. */
export function weekdays(from: string, to: string): Weekdays | null {
  const groups: Weekdays['groups'] = [];
  const found: (Standout & { s: Shown; avg: number; cat: CategoryWithSlot })[] = [];
  let most = 0;
  for (const g of groupedDefs()) {
    const rows: WeekdayRow[] = [];
    for (const def of g.metrics) {
      const s = shownOf(def, to);
      const start = s && startIn(def, from, to);
      if (!s || !start) continue;
      const byDay: number[][] = Array.from({ length: 7 }, () => []);
      const dv = dayValues(s, start, to);
      const values = yesNoLike(s) ? dv.yes : dv.v;
      dv.days.forEach((d, i) => {
        const v = values[i];
        if (v !== null && v !== undefined) byDay[weekdayIndex(d)]!.push(v);
      });
      const all = byDay.flat();
      if (!all.length) continue;
      most = Math.max(most, ...byDay.map((a) => a.length));
      const means = byDay.map((a) => (a.length >= MIN_WEEKS ? mean(a) : null));
      const shown = means.filter((v): v is number => v !== null);
      const lo = Math.min(...shown),
        hi = Math.max(...shown);
      rows.push({
        s,
        cells: means.map((v, i) => ({
          v,
          text: v === null ? '·' : weekdayText(s, v),
          title:
            v === null
              ? t('weekdays.cellFew', { name: s.name, on: t('weekday.on.' + i) })
              : t('weekdays.cell', {
                  name: s.name,
                  on: t('weekday.on.' + i),
                  v: weekdayText(s, v),
                  days: plural(byDay[i]!.length, 'day'),
                }),
          // One hue, light to dark within the row: the darkest cell is that metric's highest weekday.
          shade: v === null || hi - lo < 1e-9 ? 0 : (v - lo) / (hi - lo),
        })),
      });

      // A weekday stands out when it sits well away from the metric's overall average.
      const avg = mean(all) ?? 0,
        sd = Math.sqrt(mean(all.map((v) => (v - avg) * (v - avg))) ?? 0);
      if (all.length < 14 || sd < 1e-9) continue;
      let best: Standout | null = null;
      byDay.forEach((a, i) => {
        if (a.length < 3) return;
        const v = mean(a) ?? 0;
        const z = (v - avg) / sd;
        if (Math.abs(z) >= 0.75 && (!best || Math.abs(z) > Math.abs(best.z))) best = { z, i, n: a.length, v };
      });
      if (best) found.push({ s, avg, cat: g.cat, ...(best as Standout) });
    }
    if (rows.length) groups.push({ cat: g.cat, rows });
  }
  if (!groups.length) return null;
  found.sort((a, b) => Math.abs(b.z) - Math.abs(a.z));
  const notes = found.slice(0, 4).map((f) => {
    const word = yesNoLike(f.s) ? (f.z > 0 ? 'mostCommon' : 'leastCommon') : f.z > 0 ? 'highest' : 'lowest';
    return {
      s: f.s,
      cat: f.cat,
      text: t('weekdays.' + word, {
        on: t('weekday.on.' + f.i),
        v: weekdayText(f.s, f.v),
        avg: weekdayText(f.s, f.avg),
        days: t('weekday.count.' + f.i, { count: f.n }),
      }),
    };
  });
  const hint = (most < 6 ? t('weekdays.early', { weeks: plural(most, 'week') }) + ' ' : '') + t('weekdays.read');
  return { groups, notes, hint, weeks: most };
}
