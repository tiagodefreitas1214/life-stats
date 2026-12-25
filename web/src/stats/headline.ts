// The number a card and the main chart are about, with no DOM: large, with what it is under it, the change against the
// period before, and how the goal did in the range (stats.ts). Both say it from here, so they always agree.
import { judgedOf, today } from '../data';
import { t } from '../i18n';
import { goalText, goalSummary, isAverage, statOf, type Shown } from '../stats';
import { plural, uncapital } from '../util';
import { cardRing, type CardRing } from './cardRing';
import { deltaOf, splitMain, type Delta } from './cards';
import { rangeLabel, type Previous, type RangeShown } from './range';
import type { Mark } from './read';

export interface Headline {
  /** "7 h 20", "12", with what comes after it smaller: "of 24 days". */
  figure: string;
  rest: string;
  /** What the number is: "a day on average, over 23 days"; '' with nothing to add. */
  sub: string;
  /** The same with the range's own words before it: "December 2026 · a day on average, over 23 days". */
  about: string;
  change: Delta | null;
  /**
   * The goal in words, how it went in the range, and its colour, sign and word; null without one. `said`: `how`
   * starts with the word itself ("Goal met in 3 of 3 weeks"), so only the sign goes before it.
   */
  goal: { text: string; how: string; said: boolean; mark: Mark | null } | null;
  /** The goal's ring, for the card. */
  ring: CardRing | null;
}

export function headlineOf(s: Shown, range: RangeShown, prev: Previous | null): Headline {
  const { from, to } = range;
  const when = rangeLabel(range, today());
  const goal = goalSummary(s, from, to);
  const said = goal && {
    text: goalText(s, goal.goal, goal.version, to),
    how: goal.text,
    said: goal.status === 'ok' && !goal.open && goal.text.startsWith(t('status.ok')),
    mark: goal.open || goal.status !== 'neutral' ? { status: goal.status, open: goal.open, side: goal.side } : null,
  };
  const ring = goal && cardRing(s, goal, to);
  if (goal?.goal.direction === 'none') {
    // Its slips are already under the number.
    const at = withoutSlips(s, range);
    return { ...at, about: withWhen(when, at.sub), change: null, goal: said && { ...said, how: '' }, ring };
  }
  const stat = statOf(s, from, to);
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
function withoutSlips(s: Shown, { from, to }: RangeShown): Pick<Headline, 'figure' | 'rest' | 'sub'> {
  const slips = judgedOf(s.def).slips;
  const count = slips?.slips.filter((d) => d >= from && d <= to).length ?? 0;
  const inRange = count ? t('goal.slips', { count }) : t('goal.noSlips');
  if (to < today()) {
    const [figure, rest] = count ? splitMain(s, inRange) : [inRange, ''];
    return { figure, rest, sub: '' };
  }
  const since = slips?.daysSinceSlip ?? slips?.current?.count ?? 0;
  const best = slips?.best ? ' · ' + t('headline.best', { days: plural(slips.best.count, 'day') }) : '';
  return {
    figure: plural(since, 'day'),
    rest: t(slips?.lastSlip ? 'headline.sinceSlip' : 'headline.without'),
    sub: inRange + best,
  };
}
