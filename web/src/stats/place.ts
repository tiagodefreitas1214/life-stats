// Where the Stats tab is: the range, the chart's grouping and the charted metrics. A small store (like data.ts), so
// the view redraws when it changes and the correlation panel and the address can read it.
import { dataStartDay, DEFS, groupedDefs, isMetric, today } from '../data';
import { goalOn, type MetricDef } from '../metrics/defs';
import type { Day } from '../model/types';
import type { Gran } from '../stats';
import type { Place } from '../shell/hash';
import { isPreset, rangeAround, shownRange, type RangeChoice } from './range';

export interface StatsPlace {
  range: RangeChoice;
  /** The dates picked by hand ('custom'), kept between where the data starts and today once both are set. */
  from: string;
  to: string;
  /** Day, week or month picked for the chart; null: chosen from the range's length. */
  gran: Gran | null;
  /** The charted metric's id, and the one drawn under it ('' for none). */
  metric: string;
  compare: string;
}

let place: StatsPlace = { range: 'week', from: '', to: '', gran: null, metric: '', compare: '' };
let lastShown: [string, string] | null = null;
const listeners = new Set<() => void>();

export function subscribePlace(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
export const getPlace = () => place;

function update(changes: Partial<StatsPlace>) {
  place = { ...place, ...changes };
  for (const listener of listeners) listener();
}

const isDay = (v: string | undefined) => /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(v || '');
const isGran = (v: string | undefined): v is Gran => v === 'day' || v === 'week' || v === 'month';

/** Pick up the range, grouping and charted metrics from the address, once the definitions are loaded. */
export function startStatsPlace(at: Place) {
  const next: StatsPlace = { range: 'week', from: '', to: '', gran: null, metric: '', compare: '' };
  if (isPreset(at.range)) next.range = at.range;
  else if (isDay(at.from) && isDay(at.to)) Object.assign(next, { range: 'custom', from: at.from, to: at.to });
  if (isGran(at.gran)) next.gran = at.gran;
  if (at.metric && isMetric(at.metric)) next.metric = at.metric;
  if (at.compare && isMetric(at.compare)) next.compare = at.compare;
  lastShown = null;
  update(next);
}

function rangeFor(p: StatsPlace): [string, string] | null {
  const now = today();
  const start = dataStartDay() ?? now;
  return shownRange({ choice: p.range, from: p.from, to: p.to, today: now, start });
}

/** The days Stats shows. While a picked date is still empty, the range shown before stays. */
export function currentRange(): [string, string] {
  const r = rangeFor(place) ?? lastShown ?? rangeFor({ ...place, range: 'week' })!;
  lastShown = r;
  return r;
}

/** A preset button: its range, with the chart's grouping chosen again from the range's length. */
export const choosePreset = (range: RangeChoice) => update({ range, gran: null });

/** Dates picked by hand. Once both are set they are kept the way they are shown: in order, within the log. */
export function chooseDates(from: string, to: string) {
  const r = rangeFor({ ...place, range: 'custom', from, to });
  update({ range: 'custom', from: r ? r[0] : from, to: r ? r[1] : to, gran: null });
}

/** A metric opened from its ring on the Log, on the days around `day` that its goal is read in, and alone. */
export function openAround(def: MetricDef, day: Day) {
  const { range, from, to } = rangeAround(goalOn(def, day), day, today());
  update({ metric: def.metric.id, compare: '' });
  if (range === 'custom') chooseDates(from, to);
  else choosePreset(range);
}

/** One month of one metric, from Months at a glance. */
export const chooseMonth = (def: MetricDef, from: string, to: string) =>
  update({ range: 'custom', from, to, gran: null, metric: def.metric.id });

export const chooseGran = (gran: Gran) => update({ gran });
export const chooseMetric = (key: string) => update({ metric: key });
export const chooseCompare = (key: string) => update({ compare: key });

/** A metric deleted while the page is open: no longer charted or compared, nor in the address. */
export function forgetChartMetric(id: string) {
  if (place.metric === id || place.compare === id)
    update({ metric: place.metric === id ? '' : place.metric, compare: place.compare === id ? '' : place.compare });
}

const byId = (id: string) => DEFS?.metrics.find((d) => d.metric.id === id);

/** The charted metric: the one picked, or the first in the list; undefined with no metric at all. */
export function chartedMetric(): MetricDef | undefined {
  return byId(place.metric) ?? groupedDefs()[0]?.metrics[0];
}

/** The metric drawn under it, unless it is the same one. */
export function comparedMetric(): MetricDef | null {
  const m = chartedMetric();
  const x = byId(place.compare);
  return x && x !== m ? x : null;
}

/** The range, grouping and charted metrics for the address: "range=3m&metric=sleep&compare=mood&gran=week". */
export function statsHashParts(): string[] {
  const parts: string[] = [];
  if (place.range !== 'custom') parts.push('range=' + place.range);
  else if (lastShown) parts.push('from=' + lastShown[0], 'to=' + lastShown[1]);
  const m = chartedMetric();
  if (m) parts.push('metric=' + m.metric.id);
  const x = comparedMetric();
  if (x) parts.push('compare=' + x.metric.id);
  if (place.gran) parts.push('gran=' + place.gran);
  return parts;
}
