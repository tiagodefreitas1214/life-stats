// The Log tab: one day's values, edited in place and saved automatically. The day and its draft live in session.ts;
// the rules in model.ts; this draws them: the missing-data reminder, the day bar, the category jump bar, a card per
// metric with its control and its "This week" line, and the save status.
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { CatDot } from '../components/CatDot';
import { CatHead } from '../components/CatHead';
import { ProgressBar } from '../components/ProgressBar';
import { CONFIG, catVars, entries, groupedMetrics, today } from '../data';
import { t } from '../i18n';
import type { Metric } from '../types';
import { useStore } from '../useStore';
import { addDays, longDate, scrollToView } from '../util';
import { Control } from './controls';
import { dayEyebrow, doneCount, saveStateText, weekLine, type Draft } from './model';
import { Reminder } from './Reminder';
import { deleteDay, flushSave, getDayState, goDay, setValue, subscribeDay } from './session';

export function LogView() {
  useStore();
  const s = useSyncExternalStore(subscribeDay, getDayState);
  const sections = useRef(new Map<string, HTMLElement>());
  const day = CONFIG ? s.day : null;
  const now = day ? today() : null;
  const start = CONFIG?.startDate;
  const groups = day ? groupedMetrics() : [];

  return (
    <>
      <Reminder />

      <div className="bar-card daybar">
        <button
          className="iconbtn"
          id="day-prev"
          type="button"
          aria-label={t('log.previousDay')}
          disabled={!!day && !!start && day <= start}
          onClick={() => day && void goDay(addDays(day, -1))}
        >
          ‹
        </button>
        <div className="label">
          <div className="eyebrow" id="day-eyebrow">
            {day && now ? dayEyebrow(day, now) : t('log.today')}
          </div>
          <div className="daylabel" id="day-label">
            {day ? longDate(day) : '—'}
          </div>
        </div>
        <button
          className="iconbtn"
          id="day-next"
          type="button"
          aria-label={t('log.nextDay')}
          disabled={!!day && !!now && day >= now}
          onClick={() => day && void goDay(addDays(day, 1))}
        >
          ›
        </button>
        <DayPicker day={day} min={start} max={now ?? undefined} />
        <button
          className="textbtn"
          id="day-today"
          type="button"
          disabled={!!day && day === now}
          onClick={() => void goDay(today())}
        >
          {t('log.today')}
        </button>
      </div>

      {/* The nav sticks; the box inside gets a background only while it is stuck (style.css). */}
      <nav className="catnav" id="catnav" aria-label={t('log.jump')}>
        <div className="catnav-chips">
          {groups.map((g) => (
            <button
              key={g.cat.key}
              type="button"
              className="chip"
              style={catVars(g.cat)}
              onClick={() => {
                const section = sections.current.get(g.cat.key);
                if (section) scrollToView(section);
              }}
            >
              <CatDot />
              <span data-user-text>{g.cat.label}</span>
            </button>
          ))}
        </div>
      </nav>
      {/* Every load starts the controls fresh, as a new day should (a box half typed in is not carried over). */}
      <div className="cats" id="metrics" key={s.loads}>
        {day
          ? groups.map((g) => {
              const count = doneCount(g.metrics, s.draft);
              return (
                <section
                  key={g.cat.key}
                  className="cat"
                  id={'log-' + g.cat.key}
                  style={catVars(g.cat)}
                  ref={(node) => {
                    if (node) sections.current.set(g.cat.key, node);
                    return () => void sections.current.delete(g.cat.key);
                  }}
                >
                  <CatHead cat={g.cat}>
                    <span
                      className={'catcount' + (count.done === count.total ? ' full' : '')}
                      id={'count-' + g.cat.key}
                    >
                      {t('log.doneCount', count)}
                    </span>
                  </CatHead>
                  <div className="grid">
                    {g.metrics.map((m) => (
                      <MetricCard key={m.key} m={m} day={day} draft={s.draft} />
                    ))}
                  </div>
                </section>
              );
            })
          : null}
      </div>

      <div className="actions">
        <button className="primary" id="save" type="button" hidden={!s.retry} onClick={() => void flushSave()}>
          {t('log.retry')}
        </button>
        <span className="savestate" id="savestate" role="status">
          {day ? saveStateText(s.status) : ''}
        </span>
        <span className="spacer" />
        <button
          className="textbtn danger"
          id="clear"
          type="button"
          hidden={!day || !entries[day]}
          onClick={() => void deleteDay()}
        >
          {t('log.deleteDay')}
        </button>
      </div>
    </>
  );
}

/** One metric: its name and hint, its control, and how the week stands. */
function MetricCard({ m, day, draft }: { m: Metric; day: string; draft: Draft }) {
  const week = weekLine(m, day, draft);
  return (
    <div className="metric" id={'card-' + m.key}>
      <div className="top">
        <div>
          <div className="name" data-user-text>
            {m.label}
          </div>
          {m.hint ? (
            <div className="hint" data-user-text>
              {m.hint}
            </div>
          ) : null}
        </div>
      </div>
      <Control m={m} value={draft[m.key] ?? null} onChange={(v) => setValue(m.key, v)} />
      <div className="weekline" id={'week-' + m.key}>
        <span>{week.text}</span>
        <ProgressBar stat={week.stat} />
      </div>
    </div>
  );
}

/**
 * The date picker. It listens to the native change event, not React's onChange (which follows every input event); if
 * the day can't change (its changes failed to save and the person keeps them), it shows the open day again.
 */
function DayPicker({ day, min, max }: { day: string | null; min?: string; max?: string }) {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (input.current) input.current.value = day ?? '';
  }, [day]);
  useEffect(() => {
    const node = input.current;
    if (!node) return;
    const onPick = () => {
      if (!node.value) return;
      void goDay(node.value).then((moved) => {
        if (!moved) node.value = getDayState().day ?? '';
      });
    };
    node.addEventListener('change', onPick);
    return () => node.removeEventListener('change', onPick);
  }, []);
  return <input type="date" id="day-pick" aria-label={t('log.pickDay')} ref={input} min={min} max={max} />;
}
