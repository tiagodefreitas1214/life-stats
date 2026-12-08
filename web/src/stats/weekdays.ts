// By weekday, with no DOM: each metric's average on each day of the week, from its first entry on, and the weekdays
// that stand out. Yes/no habits and levels show the share of days done (a level counts as a day with any).
import { dataStart, groupedMetrics, numOf, weekStart, type CategoryWithSlot } from '../data';
import { t } from '../i18n';
import type { Metric } from '../types';
import { fmt, listDays, mean, numText, plural, weekdayIndex, weekdayOrder } from '../util';

const yesNoLike = (m: Metric) => m.type === 'bool' || m.type === 'level';

/** A weekday average in the metric's own words: "70%" for yes/no, "7.5 h", "3 h 45 min", "6.8". */
export const weekdayText = (m: Metric, v: number) =>
  yesNoLike(m) ? Math.round(v * 100) + '%' : m.unit ? numText(m, v) : fmt(v);

export interface WeekdayCell {
  /** null with fewer than 2 days logged on that weekday. */
  v: number | null;
  text: string;
  title: string;
  /** How far towards the row's highest weekday, 0 to 1: the cell's shade. */
  shade: number;
}

export interface WeekdayRow {
  m: Metric;
  /** By weekday index, 0 = Monday; shown in `Weekdays.order`. */
  cells: WeekdayCell[];
}

export interface WeekdayNote {
  m: Metric;
  cat: CategoryWithSlot;
  /** "has been highest on Mondays so far: 7.5 h against 7 h overall (5 Mondays)." (after the metric's name) */
  text: string;
}

export interface Weekdays {
  /** The weekday indices in the order the columns go: the week as the weekStart setting starts it. */
  order: number[];
  groups: { cat: CategoryWithSlot; rows: WeekdayRow[] }[];
  notes: WeekdayNote[];
  hint: string;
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
  const found: (Standout & { m: Metric; avg: number; cat: CategoryWithSlot })[] = [];
  let most = 0;
  for (const g of groupedMetrics()) {
    const rows: WeekdayRow[] = [];
    for (const m of g.metrics) {
      const start = dataStart([m], from);
      const byDay: number[][] = Array.from({ length: 7 }, () => []);
      if (start !== null && start <= to) {
        for (const d of listDays(start, to)) {
          const n = numOf(d, m);
          const v = m.type === 'level' ? (n === undefined ? undefined : n > 0 ? 1 : 0) : n;
          if (v !== undefined) byDay[weekdayIndex(d)]!.push(v);
        }
      }
      const all = byDay.flat();
      if (!all.length) continue;
      most = Math.max(most, ...byDay.map((a) => a.length));
      const means = byDay.map((a) => (a.length >= 2 ? mean(a) : null));
      const shown = means.filter((v): v is number => v !== null);
      const lo = Math.min(...shown),
        hi = Math.max(...shown);
      rows.push({
        m,
        cells: means.map((v, i) => ({
          v,
          text: v === null ? '·' : weekdayText(m, v),
          title:
            v === null
              ? t('weekdays.cellFew', { name: m.label, on: t('weekday.on.' + i) })
              : t('weekdays.cell', {
                  name: m.label,
                  on: t('weekday.on.' + i),
                  v: weekdayText(m, v),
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
      if (best) found.push({ m, avg, cat: g.cat, ...(best as Standout) });
    }
    if (rows.length) groups.push({ cat: g.cat, rows });
  }
  if (!groups.length) return null;
  found.sort((a, b) => Math.abs(b.z) - Math.abs(a.z));
  const notes = found.slice(0, 4).map((f) => {
    const word = yesNoLike(f.m) ? (f.z > 0 ? 'mostCommon' : 'leastCommon') : f.z > 0 ? 'highest' : 'lowest';
    return {
      m: f.m,
      cat: f.cat,
      text: t('weekdays.' + word, {
        on: t('weekday.on.' + f.i),
        v: weekdayText(f.m, f.v),
        avg: weekdayText(f.m, f.avg),
        days: t('weekday.count.' + f.i, { count: f.n }),
      }),
    };
  });
  const hint = (most < 6 ? t('weekdays.early', { weeks: plural(most, 'week') }) + ' ' : '') + t('weekdays.read');
  return { order: weekdayOrder(weekStart()), groups, notes, hint };
}
