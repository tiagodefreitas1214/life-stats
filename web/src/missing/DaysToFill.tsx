// The days to fill in, on the Log (design/log.md, "Days to fill in"; it was the Missing data page): one quiet
// line that says how many there are, and opens on two parts, as days.ts tells them apart: the days with a required
// answer missing, each to fill in or skip, and the days with nothing logged at all, in runs, skipped whole with
// "Nothing to add". At its end, what was skipped on purpose, to ask for it again. With nothing to fill in it isn't
// there, unless it was opened from the day's menu.
//
// The year goals that wait to be checked are on it too, before the days and counted apart (design/goals.md, "On the Log").
import { useMemo, useRef } from 'react';
import { ImportantMark } from '../components/ImportantMark';
import { Summary } from '../components/Summary';
import { today, yearGoals } from '../data';
import { waitingGoals } from '../goals/reminders';
import { t } from '../i18n';
import { UiIcon } from '../icons/UiIcon';
import { goDay } from '../log/session';
import { askDayAgain, askMetricAgain, skipDaysNow, skipMetricsNow } from '../log/skipping';
import { Button } from '../parts/Button';
import { Card } from '../parts/surfaces';
import { useStore } from '../useStore';
import { dayDate, listDays, longDate, plural, shortDate } from '../util';
import { skippedDays, skippedWhole, toFill, type BlankDay, type BlankMetric, type DayRun } from './days';
import { GoalsToCheck, type ToCheck } from './GoalsToCheck';
import { setFillOpen, useFillOpen } from './panel';

/** What the list holds, and what was skipped, to ask for it again. */
function listed() {
  const { some, runs } = toFill();
  const count = some.length + runs.reduce((n, r) => n + r.days, 0);
  return { some, runs, count, skipped: skippedDays(), whole: skippedWhole(), goals: goalsToCheck() };
}

function goalsToCheck(): ToCheck[] {
  const goals = yearGoals();
  return waitingGoals(goals, today()).map(({ goalId, why }) => ({
    goal: goals.find((g) => g.goal.id === goalId)!,
    why,
  }));
}

/** "2 days to fill in and 2 goals", or the only ones there are. */
function headSaid(days: number, goals: number): string {
  if (!days) return goals ? t('missing.toCheck', { count: goals }) : t('missing.caughtUp');
  const toFill = t('missing.toFill', { count: days });
  return goals ? t('missing.andGoals', { count: goals, days: toFill }) : toFill;
}

export function DaysToFill() {
  const version = useStore();
  const now = today();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the store's version stands for what it holds
  const { some, runs, count, skipped, whole, goals } = useMemo(() => listed(), [version, now]);
  const open = useFillOpen();
  const head = useRef<HTMLButtonElement>(null);
  const waits = count > 0 || goals.length > 0;
  if (!waits && !open) return null;

  /** What was pressed goes with its day, and the focus with it: back to the line. */
  const after = (done: Promise<unknown>) => void done.then(() => head.current?.focus({ preventScroll: true }));
  const fillIn = async (day: string) => {
    if (!(await goDay(day))) return;
    setFillOpen(false);
    window.scrollTo(0, 0);
    document.getElementById('day-eyebrow')?.focus({ preventScroll: true });
  };

  return (
    <section className="fill" aria-labelledby="fill-head">
      <button
        ref={head}
        type="button"
        id="fill-head"
        className={'message ' + (waits ? 'message-notice' : 'message-done')}
        aria-expanded={open}
        onClick={() => setFillOpen(!open)}
      >
        <UiIcon name={count ? 'calendar-days' : waits ? 'flag' : 'check'} />
        <span className="message-words">{headSaid(count, goals.length)}</span>
        <UiIcon name="chevron-down" className="fill-chevron" />
      </button>
      {open ? (
        <div className="fill-list">
          {count ? <p className="hint">{t('missing.intro')}</p> : null}
          {goals.length ? <GoalsToCheck goals={goals} today={now} /> : null}
          {some.length ? (
            <div className="fill-cards" id="missing-some">
              {some.map((x) => (
                <BlankAnswers key={x.day} blank={x} fillIn={fillIn} after={after} />
              ))}
            </div>
          ) : null}
          {runs.length ? (
            <div className="fill-cards" id="missing-nothing">
              {runs.map((run) => (
                <Nothing key={run.from} run={run} fillIn={fillIn} after={after} />
              ))}
            </div>
          ) : null}
          {skipped.length || whole.length ? <Skipped skipped={skipped} whole={whole} after={after} /> : null}
        </div>
      ) : null}
    </section>
  );
}

interface Doing {
  fillIn: (day: string) => Promise<void>;
  after: (done: Promise<unknown>) => void;
}

/** "Friday 18 December. 2 answers left: Sleep, Gym": each can be skipped alone, or all of them at once. */
function BlankAnswers({ blank: { day, metrics }, fillIn, after }: { blank: BlankDay } & Doing) {
  const skip = (some: readonly BlankMetric[]) => after(skipMetricsNow(day, some));
  const only = metrics.length === 1 ? metrics[0]! : null;
  return (
    <Card className="fill-day">
      <h3>{dayDate(day, today())}</h3>
      <p className="hint">{t('missing.left', { count: metrics.length })}</p>
      <ul className="fill-metrics">
        {metrics.map((m) => (
          <li key={m.key}>
            <span data-user-text>{m.label}</span>
            <ImportantMark on={m.important} />
            {only ? null : (
              <Button
                kind="text"
                aria-label={t('missing.skipLabel', { name: m.label, date: longDate(day) })}
                onClick={() => skip([m])}
              >
                {t('missing.skip')}
              </Button>
            )}
          </li>
        ))}
      </ul>
      <div className="fill-do">
        <Button
          kind="main"
          aria-label={t('missing.fillInLabel', { date: longDate(day) })}
          onClick={() => void fillIn(day)}
        >
          {t('missing.fillIn')}
        </Button>
        <Button
          aria-label={
            only
              ? t('missing.skipLabel', { name: only.label, date: longDate(day) })
              : t('missing.skipAllLabel', { date: longDate(day) })
          }
          onClick={() => skip(metrics)}
        >
          {t(only ? 'missing.skip' : metrics.length === 2 ? 'missing.skipBoth' : 'missing.skipAll')}
        </Button>
      </div>
    </Card>
  );
}

/** "4 Dec to 6 Dec, 3 days. You logged nothing.": filled in from its last day, or skipped whole. */
function Nothing({ run, fillIn, after }: { run: DayRun } & Doing) {
  const span = spanOf(run);
  return (
    <Card className="fill-day">
      <h3>{span}</h3>
      <p className="hint">{t('missing.nothing')}</p>
      <div className="fill-do">
        <Button kind="main" aria-label={t('missing.fillInLabel', { date: span })} onClick={() => void fillIn(run.to)}>
          {t('missing.fillIn')}
        </Button>
        <Button
          aria-label={t('missing.nothingToAddLabel', { span })}
          onClick={() => after(skipDaysNow(listDays(run.from, run.to), span))}
        >
          {t('missing.nothingToAdd')}
        </Button>
      </div>
    </Card>
  );
}

/** What was skipped on purpose, whole days first: it stays blank, and can be asked for again. */
function Skipped(p: { skipped: BlankDay[]; whole: string[]; after: Doing['after'] }) {
  return (
    <details id="missing-skipped">
      <Summary>{t('missing.skipped')}</Summary>
      <ul className="surface rows fill-skipped">
        {p.whole.map((day) => (
          <li key={'whole-' + day}>
            <span>
              {dayDate(day, today())} <span className="hint">{t('missing.wholeDay')}</span>
            </span>
            <Button
              kind="text"
              aria-label={t('missing.askAgainLabel', { date: longDate(day) })}
              onClick={() => p.after(askDayAgain(day))}
            >
              {t('missing.askAgain')}
            </Button>
          </li>
        ))}
        {p.skipped.flatMap(({ day, metrics }) =>
          metrics.map((m) => (
            <li key={day + m.key}>
              <span>
                {dayDate(day, today())}{' '}
                <span className="hint" data-user-text>
                  {m.label}
                </span>
              </span>
              <Button
                kind="text"
                aria-label={t('missing.askOneAgainLabel', { name: m.label, date: longDate(day) })}
                onClick={() => p.after(askMetricAgain(day, m.key, m.label))}
              >
                {t('missing.askAgain')}
              </Button>
            </li>
          )),
        )}
      </ul>
    </details>
  );
}

/** A run's days in words: "Monday 1 December" for one, "1 Dec to 14 Dec, 14 days" for more. */
function spanOf(run: DayRun): string {
  if (run.days === 1) return dayDate(run.from, today());
  return t('missing.run', { from: shortDate(run.from), to: shortDate(run.to), days: plural(run.days, 'day') });
}
