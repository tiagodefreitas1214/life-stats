// At the top of today's Log: the streak of days with something logged, with the days of this week, and, on a laptop,
// how the goals are going, counted by state. They never warn and never blame (design/log.md, "The streak").
import { useEffect, useMemo, useRef } from 'react';
import { RING_SIGNS } from '../components/Ring';
import { activeGroups, sameDayLogs, today } from '../data';
import { t } from '../i18n';
import { UiIcon } from '../icons/UiIcon';
import { pausedOn } from '../metrics/defs';
import type { RingState } from '../metrics/ring';
import { allPausedOn } from '../missing/days';
import { lightUp } from '../motion';
import { Card } from '../parts/surfaces';
import { useStore } from '../useStore';
import { fmtDate, weekdayAbbr, weekdayIndex } from '../util';
import { keptLine } from './line';
import { loggingStreak, type Streak } from './streak';

export function StreakCard() {
  const version = useStore();
  const now = today();
  // Read again only when something was logged, paused or changed: five years of days, not on every key pressed.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the store's version stands for what it holds
  const streak = useMemo(() => loggingStreak(sameDayLogs(), now, allPausedOn), [version, now]);
  const [title, about] = wordsOf(streak);
  const head = useRef<HTMLDivElement>(null);
  const week = useRef<HTMLOListElement>(null);
  const lit = streak.week.some(({ day, is }) => day === now && is === 'logged');
  const was = useRef({ now, lit });
  useEffect(() => {
    if (lit && was.current.now === now && !was.current.lit)
      lightUp(
        week.current?.querySelector('[aria-current] .streak-dot') ?? null,
        head.current?.firstElementChild ?? null,
      );
    was.current = { now, lit };
  }, [now, lit]);
  return (
    <Card className="streak" aria-labelledby="streak-title">
      <div className="streak-head" ref={head}>
        <UiIcon name="flame" className={streak.now ? 'is-lit' : undefined} />
        <div>
          <h2 id="streak-title">{title}</h2>
          <p className="hint">{about}</p>
        </div>
      </div>
      <ol className="streak-week" ref={week}>
        {streak.week.map(({ day, is }) => (
          <li key={day} data-day={is} aria-current={day === now ? 'date' : undefined}>
            <span className="streak-dot" aria-hidden="true">
              {is === 'logged' ? <UiIcon name="check" /> : is === 'away' ? <UiIcon name="circle-pause" /> : null}
            </span>
            <span className="streak-letter" aria-hidden="true">
              {weekdayAbbr(weekdayIndex(day))}
            </span>
            <span className="vh">
              {t('log.streak.day.' + is, { date: fmtDate(day, { weekday: 'long', day: 'numeric' }) })}
            </span>
          </li>
        ))}
      </ol>
    </Card>
  );
}

/** Its title and its line. After a day away it says the best one, and that it is good to be back. */
function wordsOf({ now, best }: Streak): [string, string] {
  const about = t('log.streak.about');
  if (!best) return [t('log.streak.start'), about];
  const longest = t('log.streak.best', { count: best });
  if (!now) return [t('log.streak.again'), longest];
  const title = t('log.streak.days', { count: now });
  if (now === best) return [title, about];
  return [title, now === 1 ? t('log.streak.back') + ' ' + longest : about + ' · ' + longest];
}

/** From the best to the one that asks for the most. */
const STATES: readonly RingState[] = ['ideal', 'met', 'going', 'behind', 'far', 'missed'];

/** How many goals are in each state today, as their rings say; a paused metric's isn't counted. */
function statesNow(): Map<RingState, number> {
  const now = today();
  const count = new Map<RingState, number>();
  for (const def of activeGroups().flatMap((g) => g.metrics)) {
    if (pausedOn(def, now)) continue;
    const { state } = keptLine(def, now);
    if (state) count.set(state, (count.get(state) ?? 0) + 1);
  }
  return count;
}

/** "This week": 2 met, 8 going well, 1 behind. Nothing while no goal can be judged yet. */
export function WeekCard() {
  const version = useStore();
  const now = today();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- as in StreakCard
  const count = useMemo(() => statesNow(), [version, now]);
  if (!count.size) return null;
  return (
    <Card className="weekcard" aria-labelledby="week-title">
      <h2 id="week-title">{t('log.week.title')}</h2>
      <ul>
        {STATES.filter((s) => count.has(s)).map((s) => (
          <li key={s} className="ring-status" data-state={s}>
            <span className="state-mark">
              <UiIcon name={RING_SIGNS[s]} />
            </span>
            {t('log.week.state.' + s, { count: count.get(s) })}
          </li>
        ))}
      </ul>
    </Card>
  );
}
