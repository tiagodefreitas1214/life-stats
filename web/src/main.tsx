// Entry point: the language, the repository the page saves through, and the React page inside <main id="root">.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { setRepository } from './data';
import { setLanguage } from './i18n';
import { HttpRepository } from './repository/http';

// The server puts the saved language setting on <html> (page_with_settings in lifestats.py).
setLanguage(document.documentElement.getAttribute('data-language') || 'system');

const repo = new HttpRepository();
setRepository(repo);

const root = document.getElementById('root');
if (!root) throw new Error('index.html has no <main id="root"> to draw the page in');
createRoot(root).render(
  <StrictMode>
    <App repo={repo} connection={repo} />
  </StrictMode>,
);
