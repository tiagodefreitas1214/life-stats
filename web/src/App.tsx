// The page: the header with the bar, and the views its sections open. It loads the data through the repository, starts the
// views, and keeps the open tab in the address. Data that can't be read is said in a notice under the header.
import { useCallback, useEffect, useRef, useState, type ComponentType } from 'react';
import { flushSync } from 'react-dom';
import { corrHashParts, startCorr } from './correlations/selection';
import {
  DEFS,
  origin,
  setDefinitions,
  setDrawMoving,
  setEvents,
  setLog,
  setSameDayLogs,
  setSkipped,
  setYearGoals,
  today,
} from './data';
import { EditorHost } from './editor/EditorHost';
import { editorUnsaved, getEditorState } from './editor/open';
import { t, useLanguage } from './i18n';
import { LogView } from './log/LogView';
import { sayCleared, sayUnsaved } from './log/messages';
import {
  closeRow,
  flushSave,
  getDayState,
  goDay,
  isDirty,
  isRowChanged,
  isSaving,
  keepRow,
  loadDay,
  newDayStarted,
  setDayUi,
  subscribeDay,
} from './log/session';
import { focusRing } from './log/showCard';
import { SaveStatus } from './log/SaveStatus';
import { setFillOpen } from './missing/panel';
import { focusWaiting } from './missing/toGoal';
import { useWide } from './components/useWide';
import { comeIn, drawMoving } from './motion';
import { isGoingBack, registerNav, wentBack, type Showing, type ShowView } from './nav';
import { ask } from './parts/ask';
import { isAsking, onceAnswered, stayedUnder } from './parts/over';
import { Questions } from './parts/QuestionSheet';
import { keepPresses } from './press';
import { beginDay } from './repository/newDay';
import type { Repository } from './repository/types';
import { closeScreen, settingsHashParts, startSettings } from './settings/screens';
import { SettingsView } from './settings/SettingsView';
import { DemoLine } from './shell/DemoLine';
import { Header } from './shell/Header';
import { NoticeBar } from './shell/NoticeBar';
import { asksToFill, hashFor, readHash } from './shell/hash';
import { placeIn, stateOf } from './shell/logPlace';
import { Panel } from './shell/Panel';
import { panelId, Tabs } from './shell/Tabs';
import { TimelineView } from './timeline/TimelineView';
import { pageGoals } from './timeline/goals/desk';
import { GoalReached } from './timeline/goals/GoalReached';
import { timelineUnsaved } from './timeline/unsaved';
import { VIEWS, isView, type View } from './shell/views';
import { startStatsPlace, statsHashParts } from './stats/place';
import { goalHashParts, startGoal } from './timeline/goals/open';
import { sideHashParts, startTimeline } from './timeline/side';
import { StatsView } from './stats/StatsView';
import { useStore } from './useStore';
import { Welcome } from './shell/Welcome';

/** What each tab draws, told whether its tab is open. */
const VIEW_OF: Record<View, ComponentType<{ open: boolean }>> = {
  today: LogView,
  stats: StatsView,
  timeline: TimelineView,
  settings: SettingsView,
};

// The page starts once, even when React runs an effect twice (StrictMode, in development).
let started = false;

export function App({ repo }: { repo: Repository }) {
  useLanguage(); // a new language draws the whole page again
  useStore(); // the first metric saved on the welcome screen brings the tabs
  const [open, setOpen] = useState<View>('today');
  const [problem, setProblem] = useState('');
  const wide = useWide();
  const openNow = useRef<View>('today'); // for saveHash, which views call between renders
  const pressed = useRef<View | null>(null); // the section pressed while the data still loads

  /** Keep the open tab, and where it is, in the address, so a reload comes back to the same place. */
  const saveHash = useCallback(() => {
    if (!DEFS || isGoingBack()) return;
    const view = openNow.current;
    const hash = hashFor(view, partsOf(view));
    if (location.hash !== hash) history.replaceState(null, '', hash);
  }, []);

  /**
   * Switch tabs. What the new tab reads is saved and loaded first, so it fades in complete. A tab takes the place of the
   * last one in the browser's history; only a ring or a goal on the Log makes a step of its own (`from`), and Back undoes it
   * (`back`). While a question is open, nothing behind it changes: a tab pressed just before it opened stays closed.
   */
  const showView = useCallback(
    async (to: string, { animate = true, from, back }: Showing = {}) => {
      const v = isView(to) ? to : 'today';
      if (isAsking()) return;
      if (v !== 'today') {
        closeRow();
        await flushSave(); // these views read saved data; each save is in the store already
      } else if (back) {
        if ('goal' in back) setFillOpen(true); // the goal was on its list
        await goDay(back.day);
      }
      if (isAsking()) return;
      const show = () => {
        if (from) {
          history.scrollRestoration = 'manual'; // the page goes back to its place itself, once the Log is drawn
          history.replaceState(stateOf(from), '');
          history.pushState(null, '');
        }
        openNow.current = v;
        flushSync(() => setOpen(v));
        if (back) {
          window.scrollTo(0, back.y);
          if ('goal' in back) focusWaiting(back.goal);
          else focusRing(back.metric);
        } else if (window.scrollY > 0) window.scrollTo(0, 0); // a new tab starts at its top
        saveHash();
      };
      show();
      if (animate && openNow.current === v) comeIn(document.getElementById(panelId(v)), 'below');
    },
    [saveHash],
  );

  useEffect(() => {
    registerNav({ showView, saveHash, openView: () => openNow.current });
    if (started) return;
    started = true;
    void (async () => {
      try {
        const [defs, log, list, skips, sameDay, goals] = await Promise.all([
          repo.getDefinitions(),
          repo.getLog(),
          repo.listEvents(),
          repo.listSkipped(),
          repo.getSameDayLogs(),
          repo.getYearGoals(),
        ]);
        setDefinitions(defs);
        setSkipped(skips);
        setSameDayLogs(sameDay);
        setLog(log);
        setEvents(list);
        setYearGoals(goals);
        setDrawMoving(drawMoving); // from now on: until all of it is here nothing is drawn, so nothing can move
      } catch (e) {
        setProblem(t('app.cantRead', { message: e instanceof Error ? e.message : String(e) }));
        return;
      }
      // Come back to where the address says we were (tab, range, charted metrics, selected pair).
      const at = readHash(location.hash);
      if (asksToFill(location.hash)) setFillOpen(true);
      startStatsPlace(at);
      startCorr(at);
      if (pressed.current === null) startSettings(at);
      if (at.view === 'timeline') startTimeline(at);
      startGoal(at);
      setDayUi({
        ask,
        present: (apply, way) => {
          flushSync(apply);
          comeIn(document.getElementById('metrics'), way === 'back' ? 'left' : 'right');
        },
        unsaved: sayUnsaved,
        cleared: sayCleared,
      });
      keepPresses();
      keepUnsavedWork(() => openNow.current);
      followTheDay(repo);
      followTheHistory(() => openNow.current, showView, saveHash);
      loadDay(today());
      // A section pressed while the data loaded wins over the address, which takes it now, as it couldn't before.
      const view = pressed.current ?? at.view;
      if (view !== openNow.current) void showView(view, { animate: false });
      else saveHash();
    })();
  }, [repo, showView, saveHash]);

  /** A section's button; Settings' own, pressed on one of its screens, goes back to its first page. */
  const openSection = (view: View) => {
    if (!DEFS) pressed.current = view;
    if (view === 'settings' && open === view && !isAsking() && closeScreen()) return;
    void showView(view);
  };

  // A new database (step 5.13b): the welcome screen in place of the tabs, until the first metric is saved.
  const welcome = origin() === 'new';
  return (
    <>
      <Header note={open === 'today' && wide && !welcome ? <SaveStatus /> : null}>
        {welcome ? null : <Tabs open={open} onOpen={openSection} />}
      </Header>
      <main className="wrap">
        {origin() === 'demo' ? <DemoLine /> : null}
        {welcome ? <Welcome /> : null}

        <div className="notice error" role="alert" hidden={!problem}>
          {problem}
        </div>

        {VIEWS.map((view) => {
          const Drawn = VIEW_OF[view];
          return (
            <Panel key={view} view={view} hidden={welcome || view !== open} aria-busy={DEFS ? undefined : true}>
              <Drawn open={view === open} />
            </Panel>
          );
        })}
      </main>
      <EditorHost />
      <GoalReached />
      <NoticeBar />
      <Questions />
    </>
  );
}

/** What a view adds to the address: where Stats is, the open side of Timeline and its open goal, or the open screen of Settings. */
function partsOf(view: View): string[] {
  if (view === 'stats') return [...statsHashParts(), ...corrHashParts()];
  if (view === 'timeline') return [...sideHashParts(), ...goalHashParts()];
  return view === 'settings' ? settingsHashParts() : [];
}

/**
 * Ctrl+S is the open row's Done, and tries again what couldn't be saved. Leaving asks first while something is still
 * being saved, or while an open row, a goal's box, the creator or an event holds something not saved.
 */
function keepUnsavedWork(openView: () => View) {
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      if (openView() !== 'today' || getEditorState().open || isAsking()) return;
      keepRow();
      void flushSave();
    }
  });
  window.addEventListener('beforeunload', (e) => {
    if (isDirty()) void flushSave();
    if (isDirty() || isSaving() || isRowChanged() || editorUnsaved() || timelineUnsaved() || pageGoals.isUnsaved()) {
      e.preventDefault();
      e.returnValue = ''; // what older browsers look for
    }
  });
}

/**
 * Back and Forward, also the phone's: the view of the address they go to, with its range and metrics, and the Log at the
 * day and the place it was left; and in Settings, its screens and its first page. The day kept with the Log follows the
 * one open, so going forward and back again is right too. With a sheet or a question open they only close it, as Escape
 * does; a year goal's sheet is a step of its own, and they go to it or leave it.
 */
function followTheHistory(openView: () => View, showView: ShowView, saveHash: () => void) {
  window.addEventListener('popstate', (e) => {
    // What the page asked for itself is on screen already, or something pressed since is.
    if (wentBack()) return saveHash();
    if (stayedUnder()) return;
    const at = readHash(location.hash);
    if (asksToFill(location.hash)) setFillOpen(true);
    if (at.view === 'stats') {
      startStatsPlace(at);
      startCorr(at);
    }
    startGoal(at);
    if (at.view === 'timeline') {
      startTimeline(at);
      if (openView() === 'timeline') return; // a goal that opened or closed over it
    }
    if (at.view === 'settings') {
      startSettings(at);
      if (openView() === 'settings') return; // it is there already, and goes to its own place (SettingsView.tsx)
    }
    void showView(at.view, { back: at.view === 'today' ? placeIn(e.state) : null });
  });
  subscribeDay(() => {
    const kept = openView() === 'today' ? placeIn(history.state) : null;
    const { day } = getDayState();
    if (kept && day && day !== kept.day) history.replaceState(stateOf({ ...kept, day, y: 0 }), '');
  });
}

/**
 * What a new day changes in the data (newDay.ts), and the page read again where it did. The log isn't: an answer may be on its
 * way to it, and the values of an erased metric have nothing left that shows them. The goals always are: what they say is
 * another thing each day, and one can have been erased.
 */
async function beginDayHere(repo: Repository) {
  const { erased, settled } = await beginDay(repo);
  if (erased.length) setDefinitions(await repo.getDefinitions());
  if (erased.length || settled.length) setEvents(await repo.listEvents());
  setYearGoals(await repo.getYearGoals());
}

/** If the page stays open past midnight (well, past 4 am), move on to the new day: once an open question is answered. */
function followTheDay(repo: Repository) {
  let lastToday = today();
  const follow = () => {
    const now = today();
    if (now === lastToday) return;
    newDayStarted(lastToday, now);
    lastToday = now;
    void beginDayHere(repo);
  };
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') onceAnswered(follow);
  });
}
