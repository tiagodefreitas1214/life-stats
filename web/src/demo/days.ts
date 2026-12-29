// One made-up day of the demo. The numbers follow a few simple habits (weekends, a cold, a new job, a running club),
// so the charts, records and correlations have something to show. `ago` is how many days before today it is, so the
// events in metrics.ts leave a trace. A level is its place in the metric's levels (from the lowest score), and null
// is "not logged that day".
import type { Day, Instant } from '../model/types';
import type { DemoKey } from './metrics';
import type { Random } from './random';

/** When the demo's rows of `day` were written: that evening (UTC, as every stored time). */
export const evening = (day: Day): Instant => day + 'T20:30:00.000Z';

export type DemoValues = Record<DemoKey, number | boolean | null>;

/** `v` to the nearest step, kept between lo and hi. */
const clamp = (v: number, lo: number, hi: number, step: number) =>
  Math.max(lo, Math.min(hi, Math.round(v / step) * step));

/** 0 for Monday … 6 for Sunday. */
const weekday = (day: string) => (new Date(day + 'T00:00:00Z').getUTCDay() + 6) % 7;

export function dayValues(rnd: Random, day: string, ago: number): DemoValues {
  const wd = weekday(day);
  const weekend = wd >= 5;
  const runDay = wd === 1 || wd === 5; // the club runs on Tuesdays and Saturdays
  const newJob = ago >= 126 && ago <= 140;
  const flu = ago >= 90 && ago <= 97;
  const trip = ago === 117 || ago === 118;
  const running = ago <= 52;
  const on = (yes: boolean, n: number) => (yes ? n : 0);

  const screen = clamp(rnd.gauss(3.6 + on(weekend, 0.6) + on(flu, 0.8) - on(running, 0.3), 0.7), 0.5, 9, 0.25);
  const sleep = clamp(rnd.gauss(7.4 - 0.25 * (screen - 3.6) - on(trip, 1.2) + on(weekend, 0.5), 0.6), 4.5, 10, 0.5);
  const stress = clamp(
    rnd.gauss(4.2 + on(newJob, 1.8) + on(flu, 1.0) - on(weekend, 0.6) - on(running, 0.4), 1.0),
    1,
    10,
    0.25,
  );
  const exercise = !flu && rnd.next() < (running && runDay ? 0.75 : 0.38 + on(running, 0.15));
  const happy = clamp(
    rnd.gauss(
      6.6 + 0.3 * (sleep - 7.4) - 0.35 * (stress - 4.2) + on(exercise, 0.6) + on(trip, 1.2) - on(flu, 1.5),
      0.8,
    ),
    1,
    10,
    0.25,
  );
  const sad = clamp(rnd.gauss(2.4 + 0.35 * (stress - 4.2) - 0.3 * (happy - 6.6) + on(flu, 1.2), 0.8), 0, 10, 0.25);
  // Anger is mostly "None"; stressful days make the other levels likelier.
  const angry = rnd.next() < 0.06 + 0.05 * Math.max(0, stress - 4.2) ? rnd.pick([1, 1, 1, 2, 2, 3]) : 0;

  return {
    study: clamp(flu ? 0 : rnd.gauss(weekend ? 0.6 : 1.4, 0.8), 0, 16, 0.5),
    reading: rnd.next() < (weekend ? 0.55 : 0.4),
    journal: rnd.next() < 0.45,
    screenTime: screen,
    exercise,
    sleep,
    water: clamp(rnd.gauss(2.2 + on(exercise, 0.4), 0.4), 0, 6, 0.25),
    diet: clamp(rnd.gauss(6.8 - on(trip, 1.2) + on(running, 0.4), 0.8), 1, 10, 0.25),
    coffee: clamp(rnd.gauss(2.3 + on(newJob, 1) - on(weekend, 0.8), 0.9), 0, 20, 1),
    steps: clamp(rnd.gauss(5200 + on(running && runDay, 2500) + on(trip, 6000) - on(flu, 3500), 1800), 300, 30000, 1),
    alcohol: trip ? 3 : rnd.next() < (weekend ? 0.3 : 0.06) ? rnd.pick([1, 1, 2, 2, 3]) : 0,
    tidy: rnd.next() < (weekend ? 0.45 : 0.12),
    satisfaction: clamp(happy + rnd.gauss(0.2, 0.5), 1, 10, 0.25),
    happiness: happy,
    stress,
    energy: clamp(rnd.gauss(6.5 + 0.4 * (sleep - 7.4) - on(flu, 2.5), 1.1), 1, 10, 1),
    anger: angry,
    sadness: sad,
    // Drawn last, so the older metrics' numbers stay as they were.
    sleepQuality: rnd.next() < 0.15 ? null : sleep < 6.5 ? 0 : sleep < 7.5 ? 1 : 2,
    outdoors: flu ? 0 : clamp(rnd.gauss(0.9 + on(weekend, 0.8) + on(running && runDay, 1), 0.6), 0, 8, 0.25),
    // Weighed on Mondays and Thursdays, most weeks; slowly down since the running club started.
    weight:
      (wd === 0 || wd === 3) && rnd.next() < 0.8
        ? Math.round(rnd.gauss(73.4 - on(running, (52 - ago) * 0.02), 0.3) * 10) / 10
        : null,
    sugaryDrinks: rnd.next() < (trip ? 0.6 : 0.05),
    // Every 13 days, so always on time for "every 14 days", except during the flu.
    sheets: ago % 13 === 5 && !flu,
  };
}
