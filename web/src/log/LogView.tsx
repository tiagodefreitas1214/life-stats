// The Log tab: one day's answers. The day, what is being written and the open row live in session.ts;
// the rules in model.ts, line.ts, lists.ts and folds.ts; this draws them, from the top: the day (DayHead.tsx: any past
// day, up to today), the days to fill in, the streak and, on a laptop, the week's goals by state, the lists' chips (once
// there is a list), then one card per category (Category.tsx) with a row per metric as measured that day (MetricRow.tsx),
// one row open at a time, which a press anywhere else closes (pressOutside.ts), in two columns on a laptop. At the foot, how the save went (on a laptop it is in the top bar),
// and pausing everything or skipping the day (skipping.ts). An answered row offers "Next: Journal" for what comes after
// it (step 5.12, next.ts).
import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { CardBoundary } from '../components/CardBoundary';
import { useWide } from '../components/useWide';
import {
  activeGroups,
  DEFS,
  isDaySkipped,
  isSkippedAlone,
  listsOf,
  loggedYet,
  readingsOf,
  shownList,
  today,
} from '../data';
import { t } from '../i18n';
import { showView } from '../nav';
import { useStore } from '../useStore';
import { askDelete, changeNow } from '../editor/lifecycle';
import { openCreator, openEditor, openHistory, openPause } from '../editor/open';
import { pauseOn, pausedToday, resumeNow, type PauseFor } from '../editor/pause';
import { PauseEverything } from '../editor/PauseButtons';
import type { MetricDef } from '../metrics/defs';
import type { ReadingKind } from '../metrics/reading';
import { DaysToFill } from '../missing/DaysToFill';
import { Button } from '../parts/Button';
import { Chip } from '../parts/choices';
import { Empty } from '../parts/surfaces';
import { scrollToView, shortDate } from '../util';
import { Menu, type MenuItem } from '../parts/Menu';
import { Category } from './Category';
import { DayHead } from './DayHead';
import { explainsYesNo, hasFew, noRows, type NoRows } from './first';
import { countOf, isFinished } from './folds';
import { MetricRow } from './MetricRow';
import { cardOf, howAnswered, isAnswered, isTapped, opensInRow, pendingTaps, shownOf, type Card } from './model';
import { keptLine, rowLine } from './line';
import { Words } from '../editor/History';
import { named } from '../shell/notice';
import { ALL_LISTS } from '../repository/rules';
import { chooseList, filterGroups, stillToAnswer, type LogGroup } from './lists';
import { SaveFailed, SaveStatus } from './SaveStatus';
import { askDayAgain, askMetricAgain, skipDayNow, skipMetricNow } from './skipping';
import { StreakCard, WeekCard } from './StreakCard';
import type { RowActs } from './answers';
import { cues, nextAfter } from './next';
import { onPressOutside } from './pressOutside';
import { quickValues } from './quick';
import { showCard } from './showCard';
import {
  changeRow,
  clearRow,
  closeRow,
  getDayState,
  keepRow,
  openRow,
  setValue,
  subscribeDay,
  tapMetric,
  type DayState,
} from './session';
import { openInStats } from './toStats';

export function LogView() {
  useStore();
  const wide = useWide();
  // With one or two metrics, the first days, one column in the middle of a laptop and not two half empty ones.
  const few = !!DEFS && hasFew();
  const two = wide && !few;
  const s = useSyncExternalStore(subscribeDay, getDayState);
  const opened = s.row?.metric ?? null;
  useEffect(
    () => (opened === null ? undefined : onPressOutside(() => document.getElementById('card-' + opened), closeRow)),
    [opened],
  );
  // The categories folded or opened by hand on this day, by key; the rest are as `folded` says.
  const [byHand, setByHand] = useState<{ loads: number; folds: Record<string, boolean> }>({ loads: -1, folds: {} });
  const folds = byHand.loads === s.loads ? byHand.folds : {};
  const fold = (key: string, to: boolean) =>
    setByHand((was) => ({ loads: s.loads, folds: { ...(was.loads === s.loads ? was.folds : {}), [key]: to } }));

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

  /**
   * A finished category folds by itself on today's Log, never on a past day opened to correct, and never under a finger:
   * once its open row is closed and what was answered is saved, and not while the metric answered last says what comes
   * after it. With one or two metrics nothing folds by itself: the Log would look empty. An open row is always in view.
   */
  const folded = (g: LogGroup): boolean => {
    const holds = (metric: string | null) => g.cards.find((c) => c.def.metric.id === metric);
    if (holds(opened)) return false;
    const byHandTo = folds[g.cat.key];
    if (byHandTo !== undefined) return byHandTo;
    if (few || day !== now || s.writes.length || !isFinished(g.all, s.draft)) return false;
    const last = holds(s.last);
    return !last || !nextOf(last, day!, s).length;
  };

  /** Go to a metric's row, as "Next" does when pressed: a list or a folded category that hides it gives way to it. */
  const goTo = (metric: string) => {
    const card =
      DEFS && day
        ? cardOf(
            DEFS.metrics.find((d) => d.metric.id === metric)!,
            day,
          )
        : null;
    if (!card) return;
    if (list && !list.metrics.includes(metric)) chooseList(ALL_LISTS);
    const cat = activeGroups().find((g) => g.metrics.includes(card.def))?.cat;
    if (cat && folds[cat.key]) fold(cat.key, false);
    // Opened too, when it is answered inside, since answering it is what "Next" was pressed for.
    if (opensInRow(howAnswered(card))) openRow(metric);
    showCard(metric);
  };

  const drawn = (g: LogGroup) => (
    <Category
      key={g.cat.key}
      cat={g.cat}
      count={countOf(g.all, s.draft)}
      folded={folded(g)}
      onFold={(to) => fold(g.cat.key, to)}
    >
      {g.cards.map((card) => (
        <CardBoundary key={card.def.metric.id} name="log">
          <LogRow card={card} day={day!} s={s} goTo={goTo} />
        </CardBoundary>
      ))}
    </Category>
  );
  const columns = two && groups.length > 1 ? twoColumns(groups) : [groups];
  const none = day && !groups.length ? noRows(!!list) : null;
  // With no metric to log, only what says so and how to get one.
  const empty = !!none && none !== 'list';

  return (
    <div className={'logview' + (few ? ' is-few' : '')}>
      <DayHead day={day} now={now} list={list} wide={two} />
      <DaysToFill />
      {day && day === now && !empty ? (
        <div className="log-top">
          <StreakCard />
          {two && loggedYet() ? <WeekCard /> : null}
        </div>
      ) : null}

      <ListChips />
      {list && hides ? (
        <p className="listhides" id="list-hides">
          <span>
            <Words pieces={named('log.listHides', list.list.name, { count: hides })} />
          </span>
          <Button kind="text" onClick={() => chooseList(ALL_LISTS)}>
            {t('log.showAll')}
          </Button>
        </p>
      ) : null}

      {/* Every load starts the controls fresh, as a new day should (a box half typed in is not carried over). */}
      <div className="cats" id="metrics" key={s.loads}>
        {day
          ? columns.map((side, i) => (
              <div key={i} className="cats-column">
                {side.map(drawn)}
              </div>
            ))
          : null}
      </div>
      {none ? <Nothing none={none} /> : null}

      {day && !two && !empty ? (
        <Button icon="plus" className="newmetric" onClick={() => void openCreator()}>
          {t('editor.newMetric')}
        </Button>
      ) : null}

      <div className="logfoot">
        {wide ? null : <SaveStatus />}
        <span className="spacer" />
        {day && !empty ? <PauseEverything /> : null}
        {day && !empty ? <SkipDay day={day} whole={!!list} /> : null}
      </div>
      <SaveFailed />
    </div>
  );
}

/** In place of the rows, why there are none; with no metric to log, how to make one or bring one back. */
function Nothing({ none }: { none: NoRows }) {
  if (none === 'list')
    return (
      <p className="hint" id="log-nothing">
        {t('log.nothing.list')}
      </p>
    );
  const restore = async (part: 'archived' | 'deleted') => {
    await showView('settings');
    const list = document.getElementById('setting-' + part);
    if (list) scrollToView(list);
    list?.querySelector<HTMLElement>('[data-state]')?.focus({ preventScroll: true });
  };
  return (
    <div id="log-nothing">
      <Empty
        icon="notebook-pen"
        actions={
          <>
            {none !== 'none' ? (
              <Button icon={none === 'archived' ? 'archive' : 'rotate-ccw'} onClick={() => void restore(none)}>
                {t('log.nothing.' + none)}
              </Button>
            ) : null}
            <Button kind="main" icon="plus" onClick={() => void openCreator()}>
              {t('editor.newMetric')}
            </Button>
          </>
        }
      >
        {t(none === 'none' ? 'log.nothing.none' : 'log.nothing.gone')}
      </Empty>
    </div>
  );
}

/**
 * The categories in two columns as even as their order allows: each goes to the shorter one so far, by its rows. Folding
 * one never moves another to the other column, since what it holds is counted, not how tall it is.
 */
function twoColumns(groups: LogGroup[]): LogGroup[][] {
  const sides: { groups: LogGroup[]; rows: number }[] = [
    { groups: [], rows: 0 },
    { groups: [], rows: 0 },
  ];
  for (const g of groups) {
    const side = sides[1]!.rows < sides[0]!.rows ? sides[1]! : sides[0]!;
    side.groups.push(g);
    side.rows += g.cards.length + 1; // its name takes a line too
  }
  return sides.map((s) => s.groups);
}

/**
 * "All", then each list: which metrics the Log shows. Not there while there is no list. Pressed, a chip shows its
 * list at once and is kept as this device's choice.
 */
function ListChips() {
  const lists = listsOf();
  const open = shownList()?.list.id ?? ALL_LISTS;
  if (!lists.length) return null;
  return (
    <div className="listchips" id="listchips" role="group" aria-label={t('log.lists')}>
      <Chip on={open === ALL_LISTS} onClick={() => chooseList(ALL_LISTS)}>
        {t('log.allLists')}
      </Chip>
      {lists.map(({ list }) => (
        <Chip key={list.id} on={open === list.id} onClick={() => chooseList(list.id)}>
          <span data-user-text>{list.name}</span>
        </Chip>
      ))}
    </div>
  );
}

interface LogRowProps {
  card: Card;
  day: string;
  s: DayState;
  goTo: (metric: string) => void;
}

/**
 * A metric's row on the open day: as the store and the writes have it, or, open, with what it holds and isn't stored. It
 * is worked out here, inside its boundary.
 */
function LogRow({ card, day, s, goTo }: LogRowProps) {
  const { def } = card;
  const id = def.metric.id;
  const open = s.row?.metric === id;
  const change = open ? s.row!.change : undefined;
  const answer = change !== undefined ? change : id in s.draft ? s.draft[id] : undefined;
  const touched = answer !== undefined;
  const acts: RowActs = {
    open: () => openRow(id),
    close: closeRow,
    change: changeRow,
    done: keepRow,
    pick: (picked) => {
      setValue(id, picked);
      if (open) closeRow();
    },
    clear: clearRow,
  };
  return (
    <MetricRow
      id={'card-' + id}
      card={card}
      shown={shownOf(card, answer === undefined ? {} : { [id]: answer })}
      touched={touched}
      line={answer === undefined ? keptLine(def, day) : rowLine(def, day, answer)}
      open={open}
      clearable={isAnswered(shownOf(card, s.draft))}
      acts={acts}
      tapping={isTapped(card) ? { pending: pendingTaps(s.writes, day, id), onTap: () => tapMetric(id) } : undefined}
      quick={open ? quickValues(def, readingsOf(def), day, today()) : undefined}
      onStats={() => void openInStats(def)}
      menu={(name: ReactNode, head: ReactNode, title: string) => (
        <RowMenu card={card} day={day} head={head} title={title}>
          {name}
        </RowMenu>
      )}
      paused={pausedOf(def, day)}
      help={explainsYesNo(card, day) ? t('log.yesNoHelp') : undefined}
      skipped={touched ? undefined : skippedOf(card, day)}
      next={nextOf(card, day, s).map(({ metric }) => ({ id: metric.id, name: metric.name, go: () => goTo(metric.id) }))}
    />
  );
}

/** What comes after a card once it is answered, and is still to answer: as stored, never as an open row shows. */
const nextOf = (card: Card, day: string, s: DayState): MetricDef[] =>
  cues(card, shownOf(card, s.draft)) ? nextAfter(card.def, day, s.draft) : [];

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
    <Button
      kind="text"
      id="skip-day"
      icon={skipped ? 'undo-2' : 'skip-forward'}
      title={skipped ? undefined : t('log.skipHint')}
      onClick={() => void (skipped ? askDayAgain(day) : skipDayNow(day))}
    >
      {t(skipped ? 'log.unskipDay' : whole ? 'log.skipWholeDay' : 'log.skipDay')}
    </Button>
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
