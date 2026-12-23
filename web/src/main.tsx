// Entry point: open the page's own database (ADR 0012, 0013), put its saved settings on the page, then draw the React
// page inside <main id="root">. In the Windows app the database is a file the app opens (db/native.ts); in a browser,
// SQLite WASM in a worker (db/browser.ts). A page that can't open it (another tab or window has it, or it can't be
// read) says why instead.
import { isTauri } from '@tauri-apps/api/core';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { DataFiles, setDataFiles } from './backup/files';
import { setOrigin, setRepository } from './data';
import { browserDriver } from './db/browser';
import { DatabaseTaken } from './db/driver';
import { nativeDriver } from './db/native';
import { setLanguage, t } from './i18n';
import { demoIn, openLocal } from './repository/start';
import { applySettings } from './settings/look';
import { StartProblem } from './shell/StartProblem';

const root = document.getElementById('root');
if (!root) throw new Error('index.html has no <main id="root"> to draw the page in');
// The words of a start problem, before the saved language is read: the one index.html's copy of the look has.
setLanguage(document.documentElement.getAttribute('data-language') || 'system');

void (async () => {
  try {
    const driver = isTauri() ? await nativeDriver() : await browserDriver();
    const repo = await openLocal(driver, demoIn(location.search));
    applySettings(await repo.getSettings());
    setRepository(repo);
    setOrigin(await repo.getOrigin());
    setDataFiles(new DataFiles(driver));
    createRoot(root).render(
      <StrictMode>
        <App repo={repo} />
      </StrictMode>,
    );
  } catch (e) {
    const message =
      e instanceof DatabaseTaken
        ? t('app.openElsewhere')
        : t('app.cantOpen', { message: e instanceof Error ? e.message : String(e) });
    createRoot(root).render(<StartProblem message={message} />);
  }
})();
