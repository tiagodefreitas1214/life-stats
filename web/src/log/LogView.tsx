// The Log tab: one day's values, edited in place and saved automatically. The day and its draft live in session.ts;
// the rules in model.ts, week.ts and lists.ts; this draws them: the missing-data reminder, the day bar (any past day,
// up to today), the lists' chips (once there is a list), the category jump bar, a card per metric as measured that
// day with its control and its "This week" line (MetricCard.tsx), "New metric", and the save status. A card, a
// category and the whole Log can be paused or resumed (step 5.11a, editor/pause.ts); the day, or one card's day, can be
// skipped and asked for again (step 5.11b, skipping.ts). An answered card offers "Next: Journal" for what comes after
// it (step 5.12, next.ts).
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { CardBoundary } from '../components/CardBoundary';
import { CatDot } from '../components/CatDot';
import { CatHead } from '../components/CatHead';
import { StatusLine, said } from '../components/StatusLine';
import { Steady } from '../components/Steady';
import {
  activeGroups,
  catVars,
  DEFS,
  isDaySkipped,
  isSkippedAlone,
  listsOf,
  loggedDay,
  shownList,
  today,
} from '../data';
import { t } from '../i18n';
import { UiIcon } from '../icons/UiIcon';
import { useStore } from '../useStore';
import { askDelete, changeNow } from '../editor/lifecycle';
import { openCreator, openEditor, openHistory, openPause } from '../editor/open';
import { pauseOn, pausedToday, resumeNow, type PauseFor } from '../editor/pause';
import { CategoryPause, PauseEverything } from '../editor/PauseButtons';
import type { MetricDef } from '../metrics/defs';
import type { ReadingKind } from '../metrics/reading';
import { addDays, longDate, scrollToView, shortDate } from '../util';
import { MetricCard } from './MetricCard';
import {
  cardOf,
  dayEyebrow,
  doneCount,
  isTapped,
  saveOutcome,
  shownOf,
  tappingOf,
  type Card,
  type Shown,
} from './model';
import { weekLine } from './week';
import { Words } from '../editor/History';
import { named } from '../shell/notice';
import { ALL_LISTS } from '../repository/rules';
import { Reminder } from './Reminder';
import { chooseList, filterGroups, loggedNotShown, stillToAnswer } from './lists';
import { askDayAgain, askMetricAgain, skipDayNow, skipMetricNow } from './skipping';
import { cues, nextAfter } from './next';
import { CARD_CONTROL } from './showCard';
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
  const list = shownList();
  const { shown: groups, hidden } = filterGroups(
    day
      ? activeGroups().map((g) => ({
          cat: g.cat,
          cards: g.metrics.map((m) => cardOf(m, day)).filter((c) => c !== null),
        }))
      : [],
    list,
  );
  const hides = list ? stillToAnswer(hidden, s.draft) : 0;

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
          <UiIcon name="chevron-left" />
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
          <UiIcon name="chevron-right" />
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

      <ListChips />
      {list && hides ? (
        <p className="listhides" id="list-hides">
          <span>
            <Words pieces={named('log.listHides', list.list.name, { count: hides })} />
          </span>
          <button className="textbtn" type="button" onClick={() => chooseList(ALL_LISTS)}>
            {t('log.showAll')}
          </button>
        </p>
      ) : null}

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
              const count = doneCount(g.all, s.draft);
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
                    {/* Nothing to answer (the day skipped whole, everything paused): no "0 / 0 done". */}
                    {count.total > 0 && (
                      // As wide as when all are done, so it doesn't grow by a digit as the user answers.
                      <Steady
                        className={'catcount' + (count.done === count.total ? ' full' : '')}
                        id={'count-' + g.cat.key}
                        widest={[t('log.doneCount', { done: count.total, total: count.total })]}
                      >
                        {t('log.doneCount', count)}
                      </Steady>
                    )}
                    <CategoryPause cat={g.cat} />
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
          <UiIcon name="plus" lead />
          {t('editor.newMetric')}
        </button>
      ) : null}

      <div className="actions">
        <button className="primary" id="save" type="button" hidden={!s.retry} onClick={() => void flushSave()}>
          {t('log.retry')}
        </button>
        <StatusLine id="savestate" outcome={day ? saveOutcome(s.status) : said('')} />
        <span className="spacer" />
        {day ? <PauseEverything /> : null}
        {day ? <SkipDay day={day} whole={!!list} /> : null}
        <button
          className="textbtn danger"
          id="clear"
          type="button"
          hidden={!day || !shownLogged(day)}
          onClick={() =>
            void deleteDay(day && list ? { count: loggedNotShown(day, list), list: list.list.name } : undefined)
          }
        >
          {t(list ? 'log.deleteWholeDay' : 'log.deleteDay')}
        </button>
      </div>
    </>
  );
}

/**
 * "All", then each list: which metrics the Log shows. Not there while there is no list. Pressed, a chip shows its
 * list at once and is kept as this device's choice.
 */
function ListChips() {
  const lists = listsOf();
  const open = shownList()?.list.id ?? ALL_LISTS;
  if (!lists.length) return null;
  const chip = (id: string, label: string, own: boolean) => (
    <button
      key={id}
      type="button"
      className="chip"
      aria-pressed={open === id}
      data-list={id}
      onClick={() => chooseList(id)}
    >
      <span data-user-text={own || undefined}>{label}</span>
    </button>
  );
  return (
    <div className="listchips" id="listchips" role="group" aria-label={t('log.lists')}>
      {chip(ALL_LISTS, t('log.allLists'), false)}
      {lists.map((l) => chip(l.list.id, l.list.name, true))}
    </div>
  );
}

/** True when a metric the Log asks for has something logged on `day`: what "Delete this day" would delete. */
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
        menu={<CardMenu card={card} day={day} />}
        paused={pausedOf(card.def, day)}
        skipped={touched ? undefined : skippedOf(card, day)}
        next={nextOf(card, shown, day, s)}
      />
    );
  }
  const draft = s.draft;
  const touched = id in draft;
  const shown = shownOf(card, draft);
  return (
    <MetricCard
      id={'card-' + id}
      card={card}
      shown={shown}
      touched={touched}
      week={weekLine(card.def, day, touched ? (draft[id] ?? null) : undefined)}
      onChange={(answer) => setValue(id, answer)}
      menu={<CardMenu card={card} day={day} />}
      paused={pausedOf(card.def, day)}
      skipped={touched ? undefined : skippedOf(card, day)}
      next={nextOf(card, shown, day, s)}
    />
  );
}

/** "Next: Journal" for each metric that comes after an answered card and is still to answer. */
function nextOf(card: Card, shown: Shown, day: string, s: DayState) {
  if (!cues(card, shown)) return undefined;
  return nextAfter(card.def, day, s.draft).map((d) => ({
    id: d.metric.id,
    name: d.metric.name,
    go: () => goToCard(d.metric.id),
  }));
}

/**
 * Go to a metric's card and put the focus on its control, as "Next" does when pressed. A list that hides it gives way
 * to "All" first.
 */
function goToCard(id: string) {
  const list = shownList();
  if (list && !list.metrics.includes(id)) chooseList(ALL_LISTS);
  requestAnimationFrame(() =>
    document.querySelector<HTMLElement>('#card-' + CSS.escape(id) + ' ' + CARD_CONTROL)?.focus(),
  );
}

/** A metric's pause: one metric, named. */
const forMetric = (def: MetricDef): PauseFor => ({ scope: { metric: def.metric.id }, name: def.metric.name });

/**
 * What a card says on a paused day: "Paused until 5 Jan", or "Paused" for a pause until resumed; with Resume while the
 * pause covers today. Undefined on a day not paused.
 */
function pausedOf(def: MetricDef, day: string): { text: string; resume?: () => void } | undefined {
  const pause = pauseOn(def, day);
  if (!pause) return undefined;
  return {
    text: pause.to_day ? t('pause.pausedUntil', { date: shortDate(pause.to_day) }) : t('pause.paused'),
    resume: pausedToday(def)
      ? () => void resumeNow(forMetric(def), { focusAfterUndo: () => focusMenu(def.metric.id) })
      : undefined,
  };
}

/** What a day reads as when nothing is logged on it and it is still asked for: what Skip can be offered on. */
const ASKED: ReadonlySet<ReadingKind> = new Set(['default', 'last', 'blank', 'unanswered']);

/**
 * What a card says on a skipped day with nothing logged: "Skipped" with Ask again for its own skip, or that it went
 * with the whole day (taken back with the day, from the actions row). Undefined otherwise: a logged value wins.
 */
function skippedOf(card: Card, day: string): { text: string; askAgain?: () => void } | undefined {
  if (card.reading.kind !== 'skipped') return undefined;
  const { id, name } = card.def.metric;
  if (!isSkippedAlone(day, id)) return { text: t('log.skippedWhole') };
  return { text: t('log.skipped'), askAgain: () => void askMetricAgain(day, id, name).then(() => focusMenu(id)) };
}

/**
 * The whole day skipped, or asked for again: one mark for the day, done at once and said with Undo. With a list open
 * its words say it is the whole day, not only the list's metrics.
 */
function SkipDay({ day, whole }: { day: string; whole: boolean }) {
  const skipped = isDaySkipped(day);
  return (
    <button
      className="textbtn"
      id="skip-day"
      type="button"
      title={skipped ? undefined : t('log.skipHint')}
      onClick={() => void (skipped ? askDayAgain(day) : skipDayNow(day))}
    >
      {t(skipped ? 'log.unskipDay' : whole ? 'log.skipWholeDay' : 'log.skipDay')}
    </button>
  );
}

/**
 * A card's menu, as a disclosure: Edit opens the editor, History the metric's history with its Undo; Skip (or Ask
 * again) for the open day, while nothing is logged on it; Pause… its questions (Resume, at once, while it is paused
 * today); Archive and Delete happen at once, with no question first, and the message that says so offers Undo (the
 * card is gone, so the focus goes there; Undo brings it back to this menu). It closes once a choice is made, and with
 * Escape.
 */
function CardMenu({ card, day }: { card: Card; day: string }) {
  const def = card.def;
  const name = def.metric.name;
  const id = def.metric.id;
  const skippedAlone = isSkippedAlone(day, id);
  // A logged value wins over a skip, and a paused day isn't asked for: Skip is offered only on a day still asked for.
  const canSkip = !skippedAlone && ASKED.has(card.reading.kind);
  // Closed for a choice, the menu gives the focus to its ⋯ first: a dialog the choice opens (Edit, History, Pause…,
  // Delete) gives it back to what had it when it closes, and a button the closed menu hides can't take it, so the
  // focus would fall to the page's top. A choice that moves it elsewhere (a message's Undo) does so after this.
  const close = (e: { currentTarget: HTMLElement }) => {
    const menu = e.currentTarget.closest('details');
    menu?.removeAttribute('open');
    menu?.querySelector('summary')?.focus();
  };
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
        <UiIcon name="ellipsis" />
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
        {skippedAlone ? (
          <button
            type="button"
            onClick={(e) => {
              close(e);
              void askMetricAgain(day, id, name).then(() => focusMenu(id));
            }}
          >
            {t('log.askAgain')}
          </button>
        ) : canSkip ? (
          <button
            type="button"
            title={t('log.skipHint')}
            onClick={(e) => {
              close(e);
              void skipMetricNow(day, id, name).then(() => focusMenu(id));
            }}
          >
            {t('log.skip')}
          </button>
        ) : null}
        {pausedToday(def) ? (
          <button
            type="button"
            onClick={(e) => {
              close(e);
              void resumeNow(forMetric(def), { focusAfterUndo: () => focusMenu(def.metric.id) });
            }}
          >
            {t('pause.resume')}
          </button>
        ) : (
          <button
            type="button"
            onClick={(e) => {
              close(e);
              openPause({ for: forMetric(def), options: { focusAfterUndo: () => focusMenu(def.metric.id) } });
            }}
          >
            {t('pause.menu')}
          </button>
        )}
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
