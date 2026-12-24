// The Log tab: one day's values, edited in place and saved automatically. The day and its draft live in session.ts;
// the rules in model.ts, line.ts and lists.ts; this draws them: the missing-data reminder, the day bar (any past day,
// up to today), the lists' chips (once there is a list), the category jump bar, one card per category with a row per
// metric as measured that day (MetricRow.tsx), one row open at a time, "New metric", and the save status. A metric, a
// category and the whole Log can be paused or resumed (step 5.11a, editor/pause.ts); the day, or one metric's day, can
// be skipped and asked for again (step 5.11b, skipping.ts). An answered row offers "Next: Journal" for what comes after
// it (step 5.12, next.ts).
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { CardBoundary } from '../components/CardBoundary';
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
  readingsOf,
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
import { addDays, longDate, shortDate } from '../util';
import { Menu, type MenuItem } from '../parts/Menu';
import { MetricRow } from './MetricRow';
import {
  cardOf,
  dayEyebrow,
  doneCount,
  howAnswered,
  isTapped,
  opensInRow,
  saveOutcome,
  shownOf,
  tappingOf,
  type Card,
  type Shown,
} from './model';
import { rowLine } from './line';
import { Words } from '../editor/History';
import { named } from '../shell/notice';
import { ALL_LISTS } from '../repository/rules';
import { Reminder } from './Reminder';
import { chooseList, filterGroups, loggedNotShown, stillToAnswer } from './lists';
import { askDayAgain, askMetricAgain, skipDayNow, skipMetricNow } from './skipping';
import { cues, nextAfter } from './next';
import { quickValues } from './quick';
import { rowControl } from './showCard';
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
import { openInStats } from './toStats';

export function LogView() {
  useStore();
  const s = useSyncExternalStore(subscribeDay, getDayState);
  // One row is open at a time; a day that loads starts with none.
  const [opened, setOpened] = useState<{ id: string; loads: number } | null>(null);
  const openRow = opened?.loads === s.loads ? opened.id : null;
  const setOpenRow: OpenRow = (id) => setOpened(id === null ? null : { id, loads: getDayState().loads });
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

      {/* Every load starts the controls fresh, as a new day should (a box half typed in is not carried over). */}
      <div className="cats" id="metrics" key={s.loads}>
        {day
          ? groups.map((g) => {
              const count = doneCount(g.all, s.draft);
              return (
                <section key={g.cat.key} className="cat" id={'log-' + g.cat.key} style={catVars(g.cat)}>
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
                  <div className="surface rows">
                    {g.cards.map((card) => (
                      <CardBoundary key={card.def.metric.id} name="log">
                        <LogRow
                          card={card}
                          day={day}
                          s={s}
                          open={openRow === card.def.metric.id}
                          setOpenRow={setOpenRow}
                        />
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

/** Open a metric's row, closing the one that was open; null closes it. */
type OpenRow = (id: string | null) => void;

interface LogRowProps {
  card: Card;
  day: string;
  s: DayState;
  open: boolean;
  setOpenRow: OpenRow;
}

/**
 * A metric's row on the open day, as the store and the draft have it (a +1 metric: the store and its writes not written
 * yet): what MetricRow draws, worked out inside its boundary.
 */
function LogRow({ card, day, s, open, setOpenRow }: LogRowProps) {
  const { def } = card;
  const id = def.metric.id;
  const common = {
    id: 'card-' + id,
    card,
    open,
    onOpen: (to: boolean) => setOpenRow(to ? id : null),
    onStats: () => void openInStats(def),
    menu: (name: ReactNode, head: ReactNode, title: string) => (
      <RowMenu card={card} day={day} head={head} title={title}>
        {name}
      </RowMenu>
    ),
    paused: pausedOf(def, day),
  };
  if (isTapped(card)) {
    const { shown, touched, answer, tapping } = tappingOf(card, s.writes, s.typing);
    return (
      <MetricRow
        {...common}
        shown={shown}
        touched={touched}
        line={rowLine(def, day, answer)}
        onChange={(total) => setTotal(id, total)}
        tapping={{ ...tapping, onTap: () => tapMetric(id), onUndo: () => undoTapMetric(id) }}
        skipped={touched ? undefined : skippedOf(card, day)}
        next={nextOf(card, shown, day, s, setOpenRow)}
      />
    );
  }
  const touched = id in s.draft;
  const shown = shownOf(card, s.draft);
  return (
    <MetricRow
      {...common}
      shown={shown}
      touched={touched}
      line={rowLine(def, day, touched ? (s.draft[id] ?? null) : undefined)}
      quick={open ? quickValues(def, readingsOf(def), day, today()) : undefined}
      onChange={(answer) => setValue(id, answer)}
      skipped={touched ? undefined : skippedOf(card, day)}
      next={nextOf(card, shown, day, s, setOpenRow)}
    />
  );
}

/** "Next: Journal" for each metric that comes after an answered card and is still to answer. */
function nextOf(card: Card, shown: Shown, day: string, s: DayState, setOpenRow: OpenRow) {
  if (!cues(card, shown)) return undefined;
  return nextAfter(card.def, day, s.draft).map((d) => ({
    id: d.metric.id,
    name: d.metric.name,
    go: () => goToRow(cardOf(d, day), setOpenRow),
  }));
}

/**
 * Go to a metric's row, open it if it is answered inside it, and put the focus there, as "Next" does when pressed. A
 * list that hides it gives way to "All" first.
 */
function goToRow(card: Card | null, setOpenRow: OpenRow) {
  if (!card) return;
  const id = card.def.metric.id;
  const list = shownList();
  if (list && !list.metrics.includes(id)) chooseList(ALL_LISTS);
  requestAnimationFrame(() => {
    const row = document.getElementById('card-' + id);
    if (!row) return;
    rowControl(row)?.focus(); // opened with a mouse or a keyboard, its control takes it from there
    // Opened too, since answering it is what "Next" was pressed for.
    if (opensInRow(howAnswered(card))) setOpenRow(id);
  });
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
 * A metric's menu, opened by its name: above its choices, its description and its whole line, which a narrow row may
 * have no room for. Edit opens the editor, History the metric's history with its Undo; Skip (or Ask again) for the open
 * day, while nothing is logged on it; Pause… its questions (Resume, at once, while it is paused today); Archive and
 * Delete happen at once, with no question first, and the message that says so offers Undo (the row is gone, so the
 * focus goes there; Undo brings it back to this menu).
 */
function RowMenu(p: { card: Card; day: string; head: ReactNode; title: string; children: ReactNode }) {
  const { card, day } = p;
  const def = card.def;
  const { id, name } = def.metric;
  const back = () => focusMenu(id);
  // A logged value wins over a skip, and a paused day isn't asked for: Skip is offered only on a day still asked for.
  const skip: MenuItem[] = isSkippedAlone(day, id)
    ? [{ icon: 'undo-2', text: t('log.askAgain'), onPick: () => void askMetricAgain(day, id, name).then(back) }]
    : ASKED.has(card.reading.kind)
      ? [
          {
            icon: 'skip-forward',
            text: t('log.skip'),
            hint: t('log.skipHint'),
            onPick: () => void skipMetricNow(day, id, name).then(back),
          },
        ]
      : [];
  const items: MenuItem[] = [
    { icon: 'square-pen', text: t('log.edit'), onPick: () => void openEditor(id) },
    { icon: 'rotate-ccw-clock', text: t('history.open'), onPick: () => void openHistory(id) },
    ...skip,
    pausedToday(def)
      ? {
          icon: 'circle-play',
          text: t('pause.resume'),
          onPick: () => void resumeNow(forMetric(def), { focusAfterUndo: back }),
        }
      : {
          icon: 'circle-pause',
          text: t('pause.menu'),
          onPick: () => openPause({ for: forMetric(def), options: { focusAfterUndo: back } }),
        },
    {
      icon: 'archive',
      text: t('lifecycle.archive'),
      onPick: () => void changeNow(def, 'archive', { focus: true, focusAfterUndo: back }),
    },
    {
      icon: 'trash',
      text: t('common.delete'),
      danger: true,
      onPick: () => void askDelete({ metric: id }, { focusAfterUndo: back }),
    },
  ];
  return (
    <Menu label={t('log.menu', { name })} title={p.title || undefined} head={p.head} items={items}>
      <span className="namebtn">{p.children}</span>
    </Menu>
  );
}

/** The focus back on a metric's menu, once Undo has brought its row back. */
const focusMenu = (id: string) =>
  document.querySelector<HTMLElement>('#card-' + CSS.escape(id) + ' .menu summary')?.focus();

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
