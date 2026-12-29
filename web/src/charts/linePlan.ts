// The main chart's line, planned with no DOM (docs/specs/design/stats.md, "The main chart"): a soft shape for each day,
// and over it a curve that is pale below the goal, full once it is met, and in the ideal's colour above the ideal; the
// goal as a line of dots and the ideal as one of long dashes, both stepping where they changed; "stay between" as a
// band; the months of a goal by month; the Timeline's events. Two metrics are two curves, each on its own scale, and no
// goal. LineChart.tsx turns the plan into SVG. Colours are names here, tokens there.
import type { GoalLine } from '../stats';
import { scaleOf, smooth, ticksOf, type Point, type Scale } from './scale';

export interface LineInput {
  /** What the curve goes through, per place. */
  line: readonly (number | null)[];
  /** Each day's own value, for the soft shape behind a curve that isn't the days themselves; null for the curve's. */
  days: readonly (number | null)[] | null;
  /** The lowest and highest day of each week or month of an average: a band in place of the shape. */
  spread: readonly ({ lo: number; hi: number } | null)[] | null;
  /** Two values with none between them are one curve; false: a thin dashed one, so what is missing shows. */
  joined: boolean;
  goals: readonly (GoalLine | null)[];
  /** False for a curve that isn't what the goal is judged by: it has one colour. */
  zoned: boolean;
  /** A value kept from another day, dotted on from the last one measured. */
  kept: { from: number; to: number; v: number } | null;
  /** It adds up, so its axis starts at 0. */
  zero: boolean;
  min: number | null;
  max: number | null;
  tick: (v: number) => string;
  /** The words at the lines' right end: "goal 7 h 15", "ideal 7 h 30", "up to 75 kg", "from 70 kg". */
  labels: { goal: string; high: string; ideal: string };
}

export interface PlanInput {
  width: number;
  height: number;
  /** The text size setting: what words take grows with it. */
  text: number;
  /** One metric, or two. */
  list: readonly LineInput[];
  /** Places across: one per day, week or month, and the days to come of a week or month still running. */
  slots: number;
  /** How many of them come before the line's first one: the weeks of a year before the metric began. */
  lead?: number;
  /** The word under each place, by its number. */
  label: (i: number) => string;
  /** The months of a year in place of them, each under its middle: all by name, or by letter where one doesn't fit. */
  names?: readonly { start: number; end: number; text: string; short: string }[] | null;
  weekends: (i: number) => boolean;
  events: readonly number[];
  changes: readonly { i: number; label: string }[];
  /** The months of a goal by month, in places from the first one, and where what they came to is written under them. */
  months: readonly { start: number; end: number; v: number | null; under: { start: number; end: number } }[];
}

/** 'low': the solid pale tone of the main colour, below the goal. */
export type Tone = 'main' | 'low' | 'ideal' | 'compared';

export interface Zone {
  x0: number;
  x1: number;
  stops: { at: number; tone: Tone }[];
}

interface Guide {
  kind: 'goal' | 'ideal';
  d: string;
  label: { x: number; y: number; text: string } | null;
}

export interface LinePlan {
  width: number;
  height: number;
  x0: number;
  x1: number;
  top: number;
  base: number;
  slot: number;
  /** Where the line's first place begins. */
  start: number;
  weekends: { x: number; w: number }[];
  ticks: { y: number; text: string }[];
  /** The second metric's own numbers, on the right. */
  ticks2: { y: number; text: string }[];
  shape: string;
  spread: string;
  /** The band of "stay between". */
  between: { x: number; w: number; y: number; h: number }[];
  curves: { d: string; thin: string; alone: Point[]; tone: Tone; zones: Zone[] }[];
  kept: string;
  guides: Guide[];
  months: { x: number; w: number; y: number | null; under: { x: number; w: number } }[];
  events: number[];
  changes: { x: number; label: string; end: boolean }[];
  labels: { x: number; text: string }[];
  /** The middle of a place, and the height of a metric's value. */
  x: (i: number) => number;
  y: (k: number, v: number) => number;
}

/** Below this width the lines' words lie on the chart, not beside it, as on a phone. */
export const NARROW = 480;

const some = (v: number | null | undefined): v is number => v !== null && v !== undefined;

/** The width a text takes, near enough to leave it room. */
export const widthOf = (text: string, scale: number) => text.length * 6.7 * scale;

export function linePlan(o: PlanInput): LinePlan {
  const { width: W, height: H, text, list, slots, lead = 0 } = o;
  const alone = list.length === 1;
  const first = list[0]!;
  const top = 14 + 14 * text;
  const base = H - 12 - 22 * text;

  // Each metric's numbers on the height, with everything drawn for it inside.
  const scales = list.map((s): Scale => {
    const values = [...s.line, ...(alone ? (s.days ?? []) : [])].filter(some);
    if (alone) {
      for (const r of s.spread ?? []) if (r) values.push(r.lo, r.hi);
      for (const g of s.goals) if (g) values.push(...[g.goal, g.high, g.ideal].filter(some));
      for (const m of o.months) if (m.v !== null) values.push(m.v);
      if (s.kept) values.push(s.kept.v);
    }
    return scaleOf(values.length ? values : [0, 1], s);
  });
  const y = (k: number, v: number) => {
    const s = scales[k]!;
    return base - ((v - s.lo) / (s.hi - s.lo)) * (base - top);
  };
  const ticks = scales.map((s, k) => ticksOf(s).map((v) => ({ y: y(k, v), text: list[k]!.tick(v) })));
  const room = (k: number) => Math.max(26, ...(ticks[k] ?? []).map((q) => widthOf(q.text, text) + 10));

  const last = [...first.goals].reverse().find((g) => g !== null) ?? null;
  const words = !alone || !last ? [] : guideWords(last, first.labels);
  const beside = Math.max(0, ...words.map((w) => widthOf(w.text, text) + 14));
  const inside = W < NARROW || beside > W * 0.3;
  const x0 = Math.round(room(0));
  const x1 = Math.round(W - (alone ? (words.length && !inside ? beside : 6) : room(1)));
  const slot = (x1 - x0) / Math.max(1, slots);
  const edge = (i: number) => x0 + slot * (lead + i);
  // The places after the first one: a level goes on to the last of them.
  const after = slots - lead;
  const x = (i: number) => edge(i + 0.5);

  const pointsOf = (values: readonly (number | null)[], k: number): (Point | null)[] =>
    values.map((v, i) => (v === null ? null : [x(i), y(k, v)]));
  const closed = (run: readonly Point[]): string => {
    const [a, z] = [run[0]!, run.at(-1)!];
    // One day alone is a small peak, so it is still seen.
    if (run.length === 1) return smooth([[a[0] - slot * 0.45, base], a, [a[0] + slot * 0.45, base]]) + 'Z';
    return `${smooth(run)}L${Math.round(z[0])} ${base}L${Math.round(a[0])} ${base}Z`;
  };

  const curves = list.map((s, k) => {
    const points = pointsOf(s.line, k);
    const runs = s.joined ? [points.filter(some2)] : runsOf(points);
    const long = runs.filter((r) => r.length > 1);
    const thin = s.joined
      ? ''
      : runs
          .slice(1)
          .map((r, i) => smooth([runs[i]!.at(-1)!, r[0]!]))
          .join('');
    const tone: Tone = k ? 'compared' : 'main';
    const zones = alone && s.zoned ? zonesOf(s.goals, (v) => y(k, v), edge, H) : [];
    return {
      d: long.map(smooth).join(''),
      thin,
      alone: runs.filter((r) => r.length === 1).map((r) => r[0]!),
      tone,
      zones,
    };
  });

  let shape = '';
  let spread = '';
  if (alone && first.spread) {
    const at = first.line.map((v, i) => (v === null ? null : (first.spread![i] ?? null)));
    for (const run of runsOf(at.map((r, i): Point | null => (r ? [i, 0] : null)))) {
      const places = run.map(([i]) => i);
      const high = places.map((i): Point => [x(i), y(0, at[i]!.hi)]);
      const low = places.map((i): Point => [x(i), y(0, at[i]!.lo)]).reverse();
      if (places.length > 1) spread += smooth(high) + smooth(low).replace('M', 'L') + 'Z';
    }
  } else if (alone && (last?.high ?? null) === null) {
    // None inside "stay between", whose own band is behind the line.
    const points = pointsOf(first.days ?? first.line, 0);
    const runs = first.joined ? [points.filter(some2)] : runsOf(points);
    shape = runs
      .filter((r) => r.length)
      .map(closed)
      .join('');
  }

  const guides: Guide[] = [];
  const between: LinePlan['between'] = [];
  if (alone && last) {
    const ends = placeWords(
      words.map((w) => ({ ...w, y: y(0, w.v) })),
      inside,
      text,
    );
    const label = (key: string) => {
      const e = ends.find((q) => q.key === key);
      return e ? { x: inside ? x1 : x1 + 8, y: e.at, text: e.text } : null;
    };
    const goal = (pick: (g: GoalLine) => number | null) => stepsOf(first.goals, pick, (v) => y(0, v), edge, after);
    guides.push({ kind: 'goal', d: goal((g) => g.goal), label: label('goal') });
    guides.push({ kind: 'goal', d: goal((g) => g.high), label: label('high') });
    guides.push({ kind: 'ideal', d: goal((g) => g.ideal), label: label('ideal') });
    for (const r of sameGoals(first.goals)) {
      if (r.goal?.high == null) continue;
      const [a, z] = [y(0, r.goal.high), y(0, r.goal.goal)];
      const end = r.to === first.goals.length - 1 ? x1 : edge(r.to + 1);
      between.push({ x: edge(r.from), w: end - edge(r.from), y: a, h: z - a });
    }
  }

  const every = Math.max(1, Math.ceil(slots / Math.max(3, Math.floor((x1 - x0) / (74 * text)))));
  const labels: LinePlan['labels'] = [];
  if (o.names) {
    const fits = o.names.every((n) => widthOf(n.text, text) + 6 <= (n.end - n.start) * slot);
    for (const n of o.names) labels.push({ x: edge((n.start + n.end) / 2), text: fits ? n.text : n.short });
  } else if (!o.months.length) {
    for (let i = 0; i < slots; i += every) {
      const said = o.label(i);
      const half = widthOf(said, text) / 2;
      labels.push({ x: Math.max(half, Math.min(W - half, x(i))), text: said });
    }
  }
  const weekends: LinePlan['weekends'] = [];
  if (slot >= 3) for (let i = -lead; i < after; i++) if (o.weekends(i)) weekends.push({ x: edge(i), w: slot });

  return {
    width: W,
    height: H,
    x0,
    x1,
    top,
    base,
    slot,
    start: edge(0),
    weekends,
    ticks: ticks[0]!,
    ticks2: ticks[1] ?? [],
    shape,
    spread,
    between,
    curves,
    kept: alone && first.kept ? `M${x(first.kept.from)} ${y(0, first.kept.v)}H${x(first.kept.to)}` : '',
    guides: guides.filter((g) => g.d),
    months: o.months.map((m) => ({
      x: edge(m.start),
      w: slot * (m.end - m.start),
      y: m.v === null ? null : y(0, m.v),
      under: { x: edge(m.under.start), w: slot * (m.under.end - m.under.start) },
    })),
    events: [...new Set(o.events)].map(x),
    changes: o.changes.map((c) => ({ x: edge(c.i), label: c.label, end: edge(c.i) > x0 + (x1 - x0) * 0.6 })),
    labels,
    x,
    y,
  };
}

const some2 = (p: Point | null): p is Point => p !== null;

/** The points in runs, cut where a place has none. */
function runsOf(points: readonly (Point | null)[]): Point[][] {
  const runs: Point[][] = [];
  let open = false;
  for (const p of points) {
    if (!p) open = false;
    else if (open) runs.at(-1)!.push(p);
    else {
      runs.push([p]);
      open = true;
    }
  }
  return runs;
}

/** The places in a row whose goal and ideal are the same. */
function sameGoals(goals: readonly (GoalLine | null)[]): { from: number; to: number; goal: GoalLine | null }[] {
  const out: { from: number; to: number; goal: GoalLine | null }[] = [];
  const same = (a: GoalLine | null, b: GoalLine | null) =>
    a === b || (!!a && !!b && a.goal === b.goal && a.high === b.high && a.ideal === b.ideal && a.lower === b.lower);
  goals.forEach((goal, i) => {
    const open = out.at(-1);
    if (open && same(open.goal, goal)) open.to = i;
    else out.push({ from: i, to: i, goal });
  });
  return out;
}

/** What tone the curve has at each height, from the goal in force there: one zone per goal the range had. */
function zonesOf(
  goals: readonly (GoalLine | null)[],
  y: (v: number) => number,
  edge: (i: number) => number,
  height: number,
): Zone[] {
  const runs = sameGoals(goals);
  if (!runs.some((r) => r.goal)) return [];
  return runs.map(({ from, to, goal }, k) => {
    const stops: Zone['stops'] = [];
    const band = (a: number, b: number, tone: Tone) => {
      const at = (v: number) => Math.min(1, Math.max(0, v / height));
      if (at(b) > at(a)) stops.push({ at: at(a), tone }, { at: at(b), tone });
    };
    if (!goal) band(0, height, 'main');
    else {
      // Two pixels of grace: a value right at the goal is met, and half the line lies on each side of it.
      const g = y(goal.goal) + (goal.lower ? -2 : 2);
      const i = goal.ideal === null ? null : y(goal.ideal) + (goal.lower ? -1 : 1);
      if (goal.high !== null) {
        const h = y(goal.high) - 2;
        band(0, h, 'low');
        band(h, g, 'main');
        band(g, height, 'low');
      } else if (goal.lower) {
        band(0, g, 'low');
        band(g, i ?? height, 'main');
        if (i !== null) band(i, height, 'ideal');
      } else {
        if (i !== null) band(0, i, 'ideal');
        band(i ?? 0, g, 'main');
        band(g, height, 'low');
      }
    }
    const [a, z] = [k ? edge(from) : 0, k === runs.length - 1 ? Number.MAX_SAFE_INTEGER : edge(to + 1)];
    return { x0: a, x1: z, stops };
  });
}

/** A line that is level while the goal is, and steps where it changed; the last one goes on to the end. */
function stepsOf(
  goals: readonly (GoalLine | null)[],
  pick: (g: GoalLine) => number | null,
  y: (v: number) => number,
  edge: (i: number) => number,
  slots: number,
): string {
  let d = '';
  let before: number | null = null;
  goals.forEach((g, i) => {
    const v = g && pick(g);
    if (!some(v)) {
      before = null;
      return;
    }
    const at = y(v);
    d += before === null ? `M${edge(i)} ${at}` : before !== at ? `V${at}` : '';
    if (goals[i + 1] !== g) d += `H${edge(i === goals.length - 1 ? slots : i + 1)}`;
    before = at;
  });
  return d;
}

interface Word {
  key: 'goal' | 'high' | 'ideal';
  v: number;
  text: string;
}

function guideWords(g: GoalLine, labels: LineInput['labels']): Word[] {
  const out: Word[] = [{ key: 'goal', v: g.goal, text: labels.goal }];
  if (g.high !== null) out.push({ key: 'high', v: g.high, text: labels.high });
  if (g.ideal !== null) out.push({ key: 'ideal', v: g.ideal, text: labels.ideal });
  return out;
}

/** Where the words of two lines go so neither covers the other: beside their line, or on it, one above and one below. */
export function placeWords<T extends { y: number }>(
  words: readonly T[],
  inside: boolean,
  text: number,
): (T & { at: number })[] {
  const sorted = [...words].sort((a, b) => a.y - b.y);
  const [up, down] = sorted;
  if (!up) return [];
  if (!down) return [{ ...up, at: inside ? up.y - 7 : up.y + 4 * text }];
  const near = down.y - up.y < 17 * text;
  return [
    { ...up, at: inside ? up.y - 7 : near ? up.y - 4 : up.y + 4 * text },
    { ...down, at: inside ? down.y + 16 * text : near ? down.y + 11 * text : down.y + 4 * text },
  ];
}
