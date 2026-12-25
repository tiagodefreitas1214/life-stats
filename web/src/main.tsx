// Entry point: open the page's own database (ADR 0012, 0013), put its saved settings on the page, then draw the React
// page inside <div id="root">. In the Windows app the database is a file the app opens (db/native.ts); in a browser,
// SQLite WASM in a worker (db/browser.ts). A page that can't open it (another tab or window has it, or it can't be
// read) says why instead; one whose data is the user's own from another version offers what can be done with it.
import { isTauri } from '@tauri-apps/api/core';
import { StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { copyOfOther } from './backup/export';
import { copyName, DataFiles, download, setDataFiles } from './backup/files';
import { setOrigin, setRepository } from './data';
import { browserDriver } from './db/browser';
import { DatabaseTaken, type SqlDriver } from './db/driver';
import { nativeDriver } from './db/native';
import { setLanguage, t } from './i18n';
import { OtherSchema } from './model/database';
import { DAY_START, dayOf } from './model/day';
import { SCHEMA_VERSION } from './model/schema';
import { memoryDemo } from './repository/memoryDemo';
import { demoIn, openLocal, startAgain } from './repository/start';
import type { Repository } from './repository/types';
import { applySettings, lookNow } from './settings/look';
import { OtherVersion } from './shell/OtherVersion';
import { StartProblem } from './shell/StartProblem';

const box = document.getElementById('root');
if (!box) throw new Error('index.html has no <div id="root"> to draw the page in');
const root = createRoot(box);
const draw = (page: ReactNode) => root.render(<StrictMode>{page}</StrictMode>);
// The words of a start problem, before the saved language is read: the one index.html's copy of the look has.
setLanguage(document.documentElement.getAttribute('data-language') || 'system');

/** The app on `repo`; `files`, what its exports are made from, or null when it has none. */
async function open(repo: Repository, files: DataFiles | null) {
  applySettings(await repo.getSettings());
  setRepository(repo);
  setOrigin(await repo.getOrigin());
  setDataFiles(files);
  draw(<App repo={repo} />);
}

/** The user's data of another version: only the last of these writes to it, after two yeses. */
function otherVersion(driver: SqlDriver, version: number) {
  draw(
    <OtherVersion
      newer={version > SCHEMA_VERSION}
      copy={async () => {
        const file = copyName(version, dayOf(new Date(), DAY_START));
        download('json', file, await copyOfOther(driver));
        return file;
      }}
      seeDemo={() => open(memoryDemo(lookNow()), null)}
      startAgain={async () => {
        await startAgain(driver, lookNow());
        location.reload();
      }}
    />,
  );
}

void (async () => {
  let driver: SqlDriver | undefined;
  try {
    driver = isTauri() ? await nativeDriver() : await browserDriver();
    await open(await openLocal(driver, demoIn(location.search)), new DataFiles(driver));
  } catch (e) {
    if (driver && e instanceof OtherSchema) return otherVersion(driver, e.info.schema_version);
    const message =
      e instanceof DatabaseTaken
        ? t('app.openElsewhere')
        : t('app.cantOpen', { message: e instanceof Error ? e.message : String(e) });
    draw(<StartProblem message={message} />);
  }
})();
