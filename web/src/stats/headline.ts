// The number the main chart is about, with no DOM: large, with what it is under it, the change against the period
// before, and how the goal did in the range. Its numbers are the cards' own (stats.ts).
import { judgedOf, today } from '../data';
import { t } from '../i18n';
import { goalText, goalSummary, isAverage, statOf, type Shown } from '../stats';
import { plural, uncapital } from '../util';
import { deltaOf, splitMain, type Delta } from './cards';
import { rangeLabel, type Previous, type RangeShown } from './range';
import type { Mark } from './read';

export interface Headline {
  /** "7 h 20", "12", with what comes after it smaller: "of 24 days". */
  figure: string;
  rest: string;
  /** "December 2026 · a day on average, over 23 days". */
  about: string;
  change: Delta | null;
  /**
   * The goal in words, how it went in the range, and its colour, sign and word; null without one. `said`: `how`
   * starts with the word itself ("Goal met in 3 of 3 weeks"), so only the sign goes before it.
   */
  goal: { text: string; how: string; said: boolean; mark: Mark | null } | null;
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
  if (goal?.goal.direction === 'none') {
    // Its slips are already under the number.
    return { ...withoutSlips(s, range, when), change: null, goal: said && { ...said, how: '' } };
  }
  const stat = statOf(s, from, to);
  const [figure, rest] = splitMain(s, stat.main);
  const sub =
    isAverage(s) && stat.value !== null
      ? t('headline.average', { days: plural(stat.counted, 'day') })
      : s.summary === 'total' && stat.value !== null
        ? t('headline.total', { v: stat.sub })
        : uncapital(stat.sub);
  const about = sub ? when + ' · ' + sub : when;
  return { figure, rest, about, change: deltaOf(s, stat, prev), goal: said };
}

/**
 * "None at all": up to today, the days since the last slip, or since it began; in the past, the slips of those days.
 * The best is the longest streak by its own rule, where one slip alone doesn't break it (metrics/slips.ts).
 */
function withoutSlips(s: Shown, { from, to }: RangeShown, when: string): Pick<Headline, 'figure' | 'rest' | 'about'> {
  const slips = judgedOf(s.def).slips;
  const count = slips?.slips.filter((d) => d >= from && d <= to).length ?? 0;
  const inRange = count ? t('goal.slips', { count }) : t('goal.noSlips');
  if (to < today()) {
    const [figure, rest] = count ? splitMain(s, inRange) : [inRange, ''];
    return { figure, rest, about: when };
  }
  const since = slips?.daysSinceSlip ?? slips?.current?.count ?? 0;
  const best = slips?.best ? ' · ' + t('headline.best', { days: plural(slips.best.count, 'day') }) : '';
  return {
    figure: plural(since, 'day'),
    rest: t(slips?.lastSlip ? 'headline.sinceSlip' : 'headline.without'),
    about: when + ' · ' + inRange + best,
  };
}
