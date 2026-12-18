// The page: the header with the tab bar, the offline banner and the six sections. It loads the data through the
// repository, starts the views, and keeps the open tab in the address.
import { useCallback, useEffect, useRef, useState, type ComponentType } from 'react';
import { flushSync } from 'react-dom';
import { Trans } from 'react-i18next';
import { TipLayer } from './charts/tip';
import { corrHashParts, startCorr } from './correlations/selection';
import { CONFIG, reloadEntries, setConfig, setEvents, setSkipped, today } from './data';
import { t, useLanguage } from './i18n';
import { LogView } from './log/LogView';
import { flushSave, isDirty, isSaving, loadDay, newDayStarted, setDayUi } from './log/session';
import { MissingView } from './missing/MissingView';
import { registerNav } from './nav';
import type { Repository } from './repository/types';
import { RecordsView } from './records/RecordsView';
import { SettingsView } from './settings/SettingsView';
import { BrandLogo } from './shell/BrandLogo';
import { hashFor, readHash } from './shell/hash';
import { Panel } from './shell/Panel';
import { Tabs } from './shell/Tabs';
import { TimelineView } from './timeline/TimelineView';
import { VIEWS, isView, type View } from './shell/views';
import { startStatsPlace, statsHashParts } from './stats/place';
import { StatsView } from './stats/StatsView';
import { transition } from './util';

/** Something that can tell whether the server answers (HttpRepository); a local repository has nothing to tell. */
export interface Connection {
  onConnectionChange(listener: (online: boolean) => void): () => void;
}

/** What each tab draws, told whether its tab is open. */
const VIEW_OF: Record<View, ComponentType<{ open: boolean }>> = {
  today: LogView,
  stats: StatsView,
  records: RecordsView,
  timeline: TimelineView,
  missing: MissingView,
  settings: SettingsView,
};

// The page starts once, even when React runs an effect twice (StrictMode, in development).
let started = false;

export function App({ repo, connection }: { repo: Repository; connection?: Connection }) {
  useLanguage(); // a new language draws the whole page again
  const [open, setOpen] = useState<View>('today');
  const [offline, setOffline] = useState(false);
  const openNow = useRef<View>('today'); // for saveHash, which views call between renders

  /** Keep the open tab, range and charted metrics in the address, so a reload comes back to the same place. */
  const saveHash = useCallback(() => {
    if (!CONFIG) return;
    const view = openNow.current;
    const hash = hashFor(view, view === 'stats' ? [...statsHashParts(), ...corrHashParts()] : []);
    if (location.hash !== hash) history.replaceState(null, '', hash);
  }, []);

  /** Switch tabs. What the new tab reads is saved and loaded first, so it fades in complete. */
  const showView = useCallback(
    async (to: string, animate = true) => {
      const v = isView(to) ? to : 'today';
      if (v !== 'today') await flushSave(); // these views read saved data
      if (v === 'stats' || v === 'records') {
        try {
          await reloadEntries();
        } catch {
          /* keep what we have; the banner explains */
        }
      }
      const show = () => {
        flushSync(() => setOpen(v));
        openNow.current = v;
        if (window.scrollY > 0) window.scrollTo(0, 0); // a new tab starts at its top
        saveHash();
      };
      return animate ? transition(show, ['tab']) : show();
    },
    [saveHash],
  );

  useEffect(() => connection?.onConnectionChange((online) => setOffline(!online)), [connection]);

  useEffect(() => {
    registerNav({ showView, saveHash });
    if (started) return;
    started = true;
    void (async () => {
      try {
        setConfig(await repo.getConfig());
        const [, list, skips] = await Promise.all([reloadEntries(), repo.listEvents(), repo.listSkipped()]);
        setEvents(list);
        setSkipped(skips);
      } catch {
        setOffline(true);
        return;
      }
      // Come back to where the address says we were (tab, range, charted metrics, selected pair).
      const at = readHash(location.hash);
      startStatsPlace(at);
      startCorr(at);
      setDayUi({
        confirm: (question) => window.confirm(question),
        present: (apply, direction) => transition(() => flushSync(apply), [direction]),
      });
      keepUnsavedWork(() => openNow.current);
      followTheDay();
      loadDay(today());
      if (at.view !== 'today') void showView(at.view, false);
    })();
  }, [repo, showView, saveHash]);

  return (
    <>
      <header className="top">
        <div className="brand">
          <BrandLogo />
          <span>{t('app.title')}</span>
        </div>
        <Tabs open={open} onOpen={(v) => void showView(v)} />
      </header>

      <div className="notice error" id="offline" hidden={!offline}>
        <Trans i18nKey="app.offline" components={{ b: <b />, code: <code /> }} />
      </div>

      {VIEWS.map(({ view }) => {
        const Drawn = VIEW_OF[view];
        return (
          <Panel key={view} view={view} hidden={view !== open}>
            <Drawn open={view === open} />
          </Panel>
        );
      })}
      <TipLayer />
    </>
  );
}

/** Ctrl+S saves the open day; leaving with unsaved changes saves them, and asks first while they are still saving. */
function keepUnsavedWork(openView: () => View) {
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      if (openView() === 'today') void flushSave();
    }
  });
  window.addEventListener('beforeunload', (e) => {
    if (isDirty()) void flushSave();
    const draft = (id: string) =>
      document.querySelector<HTMLInputElement | HTMLTextAreaElement>('#' + id)?.value.trim();
    if (isDirty() || isSaving() || draft('ev-text') || draft('ev-title')) {
      e.preventDefault();
      e.returnValue = ''; // what older browsers look for
    }
  });
}

/** If the page stays open past midnight (well, past 4 am), move on to the new day. */
function followTheDay() {
  let lastToday = today();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    const now = today();
    if (now === lastToday) return;
    newDayStarted(lastToday, now);
    lastToday = now;
  });
}
