// Where the Stats tab is: the range, the chart's grouping and the charted metrics. A small store (like data.ts), so
// the view redraws when it changes and the correlation panel and the address can read it.
import { dataStartDay, DEFS, groupedDefs, isMetric, today } from '../data';
import { goalOn, type MetricDef } from '../metrics/defs';
import type { Day } from '../model/types';
import type { Gran } from '../stats';
import type { Place } from '../shell/hash';
import {
  isNamedRange,
  monthRange,
  rangeAround,
  shownRange,
  stepRange,
  yearOfTwelve,
  type NamedRange,
  type RangeAt,
  type RangeShown,
} from './range';

/** The range (two dates are kept between where the data starts and today once both are set) and what is charted. */
export interface StatsPlace extends RangeAt {
  /** Day, week or month picked for the chart; null: chosen from the range's length. */
  gran: Gran | null;
  /** The charted metric's id, and the one drawn beside it ('' for none). */
  metric: string;
  compare: string;
}

const FIRST: StatsPlace = { range: 'week', at: '', from: '', to: '', gran: null, metric: '', compare: '' };
let place: StatsPlace = FIRST;
let lastShown: RangeShown | null = null;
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
  const next: StatsPlace = { ...FIRST };
  if (at.range === '12m') Object.assign(next, yearOfTwelve(isDay(at.at) ? at.at! : '', today()));
  else if (isNamedRange(at.range)) Object.assign(next, { range: at.range, at: isDay(at.at) ? at.at : '' });
  else if (isDay(at.from) && isDay(at.to)) Object.assign(next, { range: 'custom', from: at.from, to: at.to });
  if (isGran(at.gran)) next.gran = at.gran;
  if (at.metric && isMetric(at.metric)) next.metric = at.metric;
  if (at.compare && isMetric(at.compare)) next.compare = at.compare;
  lastShown = null;
  update(next);
}

const rangeFor = (p: RangeAt): RangeShown | null => shownRange(p, today(), dataStartDay() ?? today());

/** Two dates being picked, one of them still empty. */
export const pickingDates = (p: StatsPlace): boolean => p.range === 'custom' && (!p.from || !p.to);

/** The days Stats shows. While a picked date is still empty, the range shown before stays. */
export function currentRange(): RangeShown {
  lastShown = rangeFor(place) ?? lastShown ?? rangeFor(FIRST)!;
  return lastShown;
}

/** A range by name, the one still running, with the chart's grouping chosen again from its length. */
export const chooseRange = (range: NamedRange) => update({ range, at: '', from: '', to: '', gran: null });

/** Two dates. Once both are set they are kept the way they are shown: in order, within the log. */
export function chooseDates(from: string, to: string) {
  const r = rangeFor({ range: 'custom', at: '', from, to });
  update({ range: 'custom', at: '', from: r ? r.from : from, to: r ? r.to : to, gran: null });
}

/** Where an arrow goes from what is shown, or null when it is off. */
export const stepFrom = (r: RangeShown, by: -1 | 1): RangeAt | null =>
  stepRange(r, by, today(), dataStartDay() ?? today());

/** Moves the range, and nothing else: the grouping picked stays. */
export const goToRange = (at: RangeAt) => update(at);

/** A metric opened from its ring on the Log, on the days around `day` that its goal is read in, and alone. */
export function openAround(def: MetricDef, day: Day) {
  update({ ...rangeAround(goalOn(def, day), day, today()), gran: null, metric: def.metric.id, compare: '' });
}

/** One month of one metric, from Months at a glance. */
export const chooseMonth = (def: MetricDef, day: Day) =>
  update({ ...monthRange(day, today()), gran: null, metric: def.metric.id });

export const chooseGran = (gran: Gran) => update({ gran });
export const chooseMetric = (key: string) => update({ metric: key });
export const chooseCompare = (key: string) => update({ compare: key });
/** Two metrics at once, from How your metrics move together; the range stays. */
export const choosePair = (metric: string, compare: string) => update({ metric, compare });

/** A metric deleted while the page is open: no longer charted or compared, nor in the address. */
export function forgetChartMetric(id: string) {
  if (place.metric === id || place.compare === id)
    update({ metric: place.metric === id ? '' : place.metric, compare: place.compare === id ? '' : place.compare });
}

/** The metric with that id, or undefined once it was deleted. */
export const metricById = (id: string) => DEFS?.metrics.find((d) => d.metric.id === id);

/** The charted metric: the one picked, or the first in the list; undefined with no metric at all. */
export function chartedMetric(): MetricDef | undefined {
  return metricById(place.metric) ?? groupedDefs()[0]?.metrics[0];
}

/** The metric drawn beside it, unless it is the same one. */
export function comparedMetric(): MetricDef | null {
  const m = chartedMetric();
  const x = metricById(place.compare);
  return x && x !== m ? x : null;
}

/** The range, grouping and charted metrics for the address: "range=month&at=2026-11-01&metric=sleep&gran=week". */
export function statsHashParts(): string[] {
  const parts: string[] = [];
  if (place.range !== 'custom') parts.push('range=' + place.range);
  else if (lastShown) parts.push('from=' + lastShown.from, 'to=' + lastShown.to);
  if (place.at) parts.push('at=' + place.at);
  const m = chartedMetric();
  if (m) parts.push('metric=' + m.metric.id);
  const x = comparedMetric();
  if (x) parts.push('compare=' + x.metric.id);
  if (place.gran) parts.push('gran=' + place.gran);
  return parts;
}
