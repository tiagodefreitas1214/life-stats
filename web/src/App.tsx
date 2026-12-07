// The page: the header with the tab bar, the offline banner and the six sections. It loads the data through the
// repository, starts the views, and keeps the open tab in the address.
import { useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { initTips } from './charts.js';
import { corrHashParts } from './corrview.js';
import { CONFIG, reloadEntries, setConfig, setEvents, setSkipped, today } from './data';
import { dirty, flushSave, loadDay, saving, selDay } from './log.js';
import { renderReminder } from './missing.js';
import { registerNav } from './nav';
import type { ExportKind, Repository } from './repository/types';
import { hashFor, readHash } from './shell/hash';
import { LegacyView } from './shell/LegacyView';
import { MARKUP, RENDER, startLegacyViews } from './shell/legacy';
import { Tabs } from './shell/Tabs';
import { VIEWS, isView, type View } from './shell/views';
import { statsHashParts } from './statsview.js';
import { transition } from './util';

/** Something that can tell whether the server answers (HttpRepository); a local repository has nothing to tell. */
export interface Connection {
  onConnectionChange(listener: (online: boolean) => void): () => void;
}

const EXPORTS: readonly string[] = ['data.json', 'entries.csv', 'events.csv'] satisfies ExportKind[];
const isExport = (s: string | undefined): s is ExportKind => s !== undefined && EXPORTS.includes(s);

// The page starts once, even when React runs an effect twice (StrictMode, in development).
let started = false;

export function App({ repo, connection }: { repo: Repository; connection?: Connection }) {
  const [open, setOpen] = useState<View>('today');
  const [offline, setOffline] = useState(false);
  const openNow = useRef<View>('today'); // for the old views, which ask between renders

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
        RENDER[v]();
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
      for (const a of document.querySelectorAll<HTMLAnchorElement>('a[data-export]')) {
        if (isExport(a.dataset.export)) a.href = repo.exportUrl(a.dataset.export);
      }
      initTips();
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
      startLegacyViews(at);
      keepUnsavedWork(() => openNow.current);
      followTheDay();
      loadDay(today());
      renderReminder();
      if (at.view !== 'today') void showView(at.view, false);
    })();
  }, [repo, showView, saveHash]);

  return (
    <>
      <header className="top">
        <div className="brand">
          {/* The Notebook line: a line of days rising across graph paper to today's dot. web/public/icon.svg is the
              same mark on its tile. */}
          <svg id="brand-logo" viewBox="0 0 64 64" aria-hidden="true">
            <rect
              x="4"
              y="4"
              width="56"
              height="56"
              rx="12"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              opacity=".9"
            />
            <path
              d="M16 8V56M28 8V56M40 8V56M52 8V56M8 16H56M8 28H56M8 40H56M8 52H56"
              stroke="currentColor"
              strokeWidth="1"
              opacity=".14"
            />
            <polyline
              points="12,44 20,38 27,41 34,29 41,33 50,20"
              fill="none"
              stroke="currentColor"
              strokeWidth="3.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="50" cy="20" r="5" style={{ fill: 'var(--logo-dot)' }} />
          </svg>
          <span>Life Stats</span>
        </div>
        <Tabs open={open} onOpen={(v) => void showView(v)} />
      </header>

      <div className="notice error" id="offline" hidden={!offline}>
        Can't reach Life Stats. Click the <b>Life Stats</b> icon again (or run <code>py lifestats.py</code> in a
        terminal), then reload this page.
      </div>

      {VIEWS.map(({ view }) => (
        <LegacyView key={view} view={view} markup={MARKUP[view]} hidden={view !== open} />
      ))}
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
    if (dirty) void flushSave();
    const draft = (id: string) =>
      document.querySelector<HTMLInputElement | HTMLTextAreaElement>('#' + id)?.value.trim();
    if (dirty || saving || draft('ev-text') || draft('ev-title')) {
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
    const t = today();
    if (t === lastToday) return;
    if (!dirty && selDay === lastToday) loadDay(t);
    lastToday = t;
    renderReminder();
  });
}
