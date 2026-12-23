// The Log tab: one day's values, edited in place and saved automatically. The day and its draft live in session.ts;
// the rules in model.ts and week.ts; this draws them: the missing-data reminder, the day bar (any past day, up to
// today), the category jump bar, a card per metric as measured that day with its control and its "This week" line
// (MetricCard.tsx), "+ New metric", and the save status.
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { CardBoundary } from '../components/CardBoundary';
import { CatDot } from '../components/CatDot';
import { CatHead } from '../components/CatHead';
import { activeGroups, catVars, DEFS, loggedDay, today } from '../data';
import { t } from '../i18n';
import { useStore } from '../useStore';
import { askDelete, changeNow } from '../editor/lifecycle';
import { openCreator, openEditor, openHistory } from '../editor/open';
import type { MetricDef } from '../metrics/defs';
import { addDays, longDate, scrollToView } from '../util';
import { MetricCard } from './MetricCard';
import { cardOf, dayEyebrow, doneCount, isTapped, saveStateText, shownOf, tappingOf, type Card } from './model';
import { weekLine } from './week';
import { Reminder } from './Reminder';
import {
  deleteDay,
  flushSave,
  getDayState,
  goDay,
  setTotal,
  setValue,
  subscribeDay,
  tapMetric,
  undoTapMetric,
  type DayState,
} from './session';

export function LogView() {
  useStore();
  const s = useSyncExternalStore(subscribeDay, getDayState);
  const sections = useRef(new Map<string, HTMLElement>());
  const day = DEFS ? s.day : null;
  const now = day ? today() : null;
  const groups = day
    ? activeGroups().map((g) => ({ cat: g.cat, cards: g.metrics.map((m) => cardOf(m, day)).filter((c) => c !== null) }))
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
              <span data-user-text={g.cat.own || undefined}>{g.cat.label}</span>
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
                        <LogCard card={card} day={day} s={s} />
                      </CardBoundary>
                    ))}
                  </div>
                </section>
              );
            })
          : null}
      </div>

      {day ? (
        <button className="textbtn newmetric" type="button" onClick={() => void openCreator()}>
          {t('editor.newMetric')}
        </button>
      ) : null}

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
          hidden={!day || !shownLogged(day)}
          onClick={() => void deleteDay()}
        >
          {t('log.deleteDay')}
        </button>
      </div>
    </>
  );
}

/** True when a metric the Log shows has something logged on `day`: what "Delete this day" would delete. */
function shownLogged(day: string): boolean {
  const logged = loggedDay(day);
  return (
    !!logged &&
    activeGroups().some((g) => g.metrics.some((m) => m.metric.id in logged.values || m.metric.id in logged.taps))
  );
}

/**
 * A card of the open day, as the store and the draft have it (a +1 metric: the store and its writes not written yet):
 * what MetricCard draws, worked out inside its boundary.
 */
function LogCard({ card, day, s }: { card: Card; day: string; s: DayState }) {
  const id = card.def.metric.id;
  if (isTapped(card)) {
    const { shown, touched, answer, tapping } = tappingOf(card, s.writes, s.typing);
    return (
      <MetricCard
        id={'card-' + id}
        card={card}
        shown={shown}
        touched={touched}
        week={weekLine(card.def, day, answer)}
        onChange={(total) => setTotal(id, total)}
        tapping={{ ...tapping, onTap: () => tapMetric(id), onUndo: () => undoTapMetric(id) }}
        menu={<CardMenu def={card.def} />}
      />
    );
  }
  const draft = s.draft;
  const touched = id in draft;
  return (
    <MetricCard
      id={'card-' + id}
      card={card}
      shown={shownOf(card, draft)}
      touched={touched}
      week={weekLine(card.def, day, touched ? (draft[id] ?? null) : undefined)}
      onChange={(answer) => setValue(id, answer)}
      menu={<CardMenu def={card.def} />}
    />
  );
}

/**
 * A card's menu, as a disclosure: Edit opens the editor, History the metric's history with its Undo; Archive and
 * Delete happen at once, with no question first, and the message that says so offers Undo (the card is gone, so the
 * focus goes there; Undo brings it back to this menu). It closes once a choice is made, and with Escape.
 */
function CardMenu({ def }: { def: MetricDef }) {
  const name = def.metric.name;
  const close = (e: { currentTarget: HTMLElement }) => e.currentTarget.closest('details')?.removeAttribute('open');
  return (
    <details
      className="cardmenu"
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || !e.currentTarget.open) return;
        e.preventDefault();
        e.currentTarget.open = false;
        e.currentTarget.querySelector('summary')?.focus();
      }}
    >
      <summary aria-label={t('log.menu', { name })} title={t('log.menu', { name })}>
        ⋯
      </summary>
      <div className="cardmenu-items">
        <button
          type="button"
          onClick={(e) => {
            close(e);
            void openEditor(def.metric.id);
          }}
        >
          {t('log.edit')}
        </button>
        <button
          type="button"
          onClick={(e) => {
            close(e);
            void openHistory(def.metric.id);
          }}
        >
          {t('history.open')}
        </button>
        <button
          type="button"
          onClick={(e) => {
            close(e);
            void changeNow(def, 'archive', { focus: true, focusAfterUndo: () => focusMenu(def.metric.id) });
          }}
        >
          {t('lifecycle.archive')}
        </button>
        <button
          type="button"
          className="danger"
          onClick={(e) => {
            close(e);
            void askDelete({ metric: def.metric.id }, { focusAfterUndo: () => focusMenu(def.metric.id) });
          }}
        >
          {t('common.delete')}
        </button>
      </div>
    </details>
  );
}

/** The focus back on a card's menu, once Undo has brought the card back. */
const focusMenu = (id: string) =>
  document.querySelector<HTMLElement>('#card-' + CSS.escape(id) + ' .cardmenu summary')?.focus();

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
