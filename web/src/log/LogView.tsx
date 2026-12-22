// The Log tab: one day's values, edited in place and saved automatically. The day and its draft live in session.ts;
// the rules in model.ts and week.ts; this draws them: the missing-data reminder, the day bar (any past day, up to
// today), the category jump bar, a card per metric as measured that day with its control and its "This week" line,
// and the save status.
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { CardBoundary } from '../components/CardBoundary';
import { CatDot } from '../components/CatDot';
import { CatHead } from '../components/CatHead';
import { ProgressBar } from '../components/ProgressBar';
import { catVars, DEFS, groupedDefs, loggedDay, today } from '../data';
import { t } from '../i18n';
import { useStore } from '../useStore';
import { addDays, longDate, scrollToView, shortDate } from '../util';
import type { ReadingMark } from '../metrics/reading';
import { Control } from './controls';
import { cardOf, dayEyebrow, doneCount, saveStateText, shownOf, type Card, type Draft } from './model';
import { weekLine } from './week';
import { Reminder } from './Reminder';
import { deleteDay, flushSave, getDayState, goDay, setValue, subscribeDay } from './session';

export function LogView() {
  useStore();
  const s = useSyncExternalStore(subscribeDay, getDayState);
  const sections = useRef(new Map<string, HTMLElement>());
  const day = DEFS ? s.day : null;
  const now = day ? today() : null;
  const groups = day
    ? groupedDefs().map((g) => ({ cat: g.cat, cards: g.metrics.map((m) => cardOf(m, day)).filter((c) => c !== null) }))
    : [];

  return (
    <>
      <Reminder />

      <div className="bar-card daybar">
        <button
          className="iconbtn"
          id="day-prev"
          type="button"
          aria-label={t('log.previousDay')}
          disabled={!day}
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
          disabled={!day || !now || day >= now}
          onClick={() => day && void goDay(addDays(day, 1))}
        >
          ›
        </button>
        <DayPicker day={day} max={now ?? undefined} />
        <button
          className="textbtn"
          id="day-today"
          type="button"
          disabled={!day || day === now}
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
              const count = doneCount(g.cards, s.draft);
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
                    {g.cards.map((card) => (
                      <CardBoundary key={card.def.metric.id} name="log">
                        <MetricCard card={card} day={day} draft={s.draft} />
                      </CardBoundary>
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
          hidden={!day || !loggedDay(day)}
          onClick={() => void deleteDay()}
        >
          {t('log.deleteDay')}
        </button>
      </div>
    </>
  );
}

/**
 * One metric: its name and hint, its control, a mark on a value logged another way or on a value kept from an earlier
 * day, and how the week stands.
 */
function MetricCard({ card, day, draft }: { card: Card; day: string; draft: Draft }) {
  const m = card.def.metric;
  const week = weekLine(card.def, day, m.id in draft ? (draft[m.id] ?? null) : undefined);
  const mark = markKey(m.id in draft ? [] : card.reading.marks);
  const keptFrom = !(m.id in draft) && card.reading.kind === 'last' ? card.reading.from : null;
  return (
    <div className="metric" id={'card-' + m.id}>
      <div className="top">
        <div>
          <div className="name" data-user-text>
            {m.name}
          </div>
          {m.hint ? (
            <div className="hint" data-user-text>
              {m.hint}
            </div>
          ) : null}
        </div>
      </div>
      {/* The control and what is said about its value stay together: one cell in compact rows. */}
      <div className="answer">
        <Control card={card} shown={shownOf(card, draft)} onChange={(answer) => setValue(m.id, answer)} />
        {mark ? <div className="hint mark">{t(mark)}</div> : null}
        {keptFrom ? <div className="hint mark">{t('log.keptFrom', { date: shortDate(keptFrom) })}</div> : null}
      </div>
      <div className="weekline" id={'week-' + m.id}>
        <span>{week.text}</span>
        {week.meter ? <ProgressBar meter={week.meter} /> : null}
      </div>
    </div>
  );
}

/** What a card says about its logged value: unreadable first, since nothing else about it can be known. */
function markKey(marks: readonly ReadingMark[]): string | null {
  if (marks.includes('unreadable')) return 'log.unreadable';
  if (marks.includes('other_version')) return 'log.otherVersion';
  if (marks.includes('out_of_range')) return 'log.outOfRange';
  return null;
}

/**
 * The date picker. It listens to the native change event, not React's onChange (which follows every input event); if
 * the day can't change (its changes failed to save and the person keeps them), it shows the open day again. Like the
 * rest of the day bar, it waits until a day is open: before the data has loaded there is no today to move from.
 */
function DayPicker({ day, max }: { day: string | null; max?: string }) {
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
  return <input type="date" id="day-pick" aria-label={t('log.pickDay')} ref={input} max={max} disabled={!day} />;
}
