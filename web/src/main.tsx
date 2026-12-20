// Entry point: open the page's own database (ADR 0012, 0013), put its saved settings on the page, then draw the React
// page inside <main id="root">. In a browser the database is SQLite WASM in a worker; the Windows app gets its native
// driver in step 4.5. A page that can't open the database (another tab has it, or it can't be read) says why instead.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { setRepository } from './data';
import { browserDriver, DatabaseTaken } from './db/browser';
import { setLanguage, t } from './i18n';
import { demoDaysIn, openLocal } from './repository/start';
import { applySettings } from './settings/look';
import { StartProblem } from './shell/StartProblem';

const root = document.getElementById('root');
if (!root) throw new Error('index.html has no <main id="root"> to draw the page in');
// The words of a start problem, before the saved language is read: the one index.html's copy of the look has.
setLanguage(document.documentElement.getAttribute('data-language') || 'system');

void (async () => {
  try {
    const repo = await openLocal(await browserDriver(), demoDaysIn(location.search));
    applySettings(await repo.getSettings());
    setRepository(repo);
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
