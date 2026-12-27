// The number a card and the main chart are about, with no DOM: large, with what it is under it, the change against the
// period before, and how the goal did in the range (stats.ts). Both say it from here, so they always agree.
import { judgedOf, today } from '../data';
import { t } from '../i18n';
import type { Day } from '../model/types';
import { goalText, goalSummary, isAverage, statOf, type GoalSummary, type Shown } from '../stats';
import { daysInclusive, plural, uncapital } from '../util';
import { cardRing, type CardRing } from './cardRing';
import { deltaOf, splitMain, type Delta } from './cards';
import { isPicked, rangeLabel, type Previous, type RangeShown } from './range';
import type { Mark } from './read';

/** How a goal did, for GoalHow: the goal in words, its numbers, and its colour, sign and word. */
export interface GoalSaid {
  text: string;
  how: string;
  /** `how` says the word itself ("Goal met in 3 of 3 weeks", "2 slips"), so only the sign goes before it. */
  said: boolean;
  mark: Mark | null;
}

export interface Headline {
  /** "7 h 20", "12", with what comes after it smaller: "of 24 days". */
  figure: string;
  rest: string;
  /** What the number is: "a day on average, over 23 days"; '' with nothing to add. */
  sub: string;
  /** The same with the range's own words before it: "December 2026 · a day on average, over 23 days". */
  about: string;
  change: Delta | null;
  /** How it went in the range; null without a goal. */
  goal: GoalSaid | null;
  /** The goal's ring, for the card. */
  ring: CardRing | null;
}

/** How a goal went over some days, as every place of Stats says it. */
export const goalSaid = (s: Shown, goal: GoalSummary, to: Day): GoalSaid => ({
  text: goalText(s, goal.goal, goal.version, to),
  how: goal.text,
  said: goal.status === 'ok' && !goal.open && goal.text.startsWith(t('status.ok')),
  mark: goal.open || goal.status !== 'neutral' ? { status: goal.status, open: goal.open, side: goal.side } : null,
});

export function headlineOf(s: Shown, range: RangeShown, prev: Previous | null): Headline {
  const { from, to } = range;
  const when = rangeLabel(range, today());
  const goal = goalSummary(s, from, to, isPicked(range));
  const said = goal && goalSaid(s, goal, to);
  const ring = goal && cardRing(s, goal, to);
  if (goal?.goal.direction === 'none') {
    // Slips that broke it are the goal's own words, with its sign: "! 2 slips". Any others are under the number.
    const told = goal.status === 'low' && to >= today();
    const at = withoutSlips(s, range, !told);
    const how = told ? { how: goal.brief, said: true } : { how: '' };
    return { ...at, about: withWhen(when, at.sub), change: null, goal: said && { ...said, ...how }, ring };
  }
  // Two picked dates say a day's average, as their goal is worked out by days too.
  const long = !isPicked(range) && daysInclusive(range.first, range.last) >= 14;
  const stat = statOf(s, from, to, long);
  const [figure, rest] = splitMain(s, stat.main);
  const sub =
    isAverage(s) && stat.value !== null
      ? t('headline.average', { days: plural(stat.counted, 'day') })
      : s.summary === 'total' && stat.value !== null
        ? t('headline.total', { v: stat.sub })
        : uncapital(stat.sub);
  // A yes or no has its streak here: a card leaves it to its other side.
  const about = withWhen(when, sub);
  return { figure, rest, sub: s.summary === 'yes' ? '' : sub, about, change: deltaOf(s, stat, prev), goal: said, ring };
}

const withWhen = (when: string, sub: string): string => (sub ? when + ' · ' + sub : when);

/**
 * "None at all": up to today, the days since the last slip, or since it began; in the past, the slips of those days.
 * The best is the longest streak by its own rule, where one slip alone doesn't break it (metrics/slips.ts).
 */
function withoutSlips(
  s: Shown,
  { from, to }: RangeShown,
  withCount: boolean,
): Pick<Headline, 'figure' | 'rest' | 'sub'> {
  const slips = judgedOf(s.def).slips;
  const count = slips?.slips.filter((d) => d >= from && d <= to).length ?? 0;
  const inRange = count ? t('goal.slips', { count }) : t('goal.noSlips');
  if (to < today()) {
    const [figure, rest] = count ? splitMain(s, inRange) : [inRange, ''];
    return { figure, rest, sub: '' };
  }
  const since = slips?.daysSinceSlip ?? slips?.current?.count ?? 0;
  const best = slips?.best ? [t('headline.best', { days: plural(slips.best.count, 'day') })] : [];
  return {
    figure: plural(since, 'day'),
    rest: t(slips?.lastSlip ? 'headline.sinceSlip' : 'headline.without'),
    sub: [...(withCount ? [inRange] : []), ...best].join(' · '),
  };
}
