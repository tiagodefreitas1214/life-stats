/* Entry point: sets up the repository, loads the data, restores the place from the address, wires the tabs and global
   keys. The only module that does anything when imported: the others wait for init() to call them. */
import { $, transition } from './util.js';
import { CONFIG, reloadEntries, setConfig, setEvents, setRepository, setSkipped, today } from './data.js';
import { HttpRepository } from './repository/http.js';
import { registerNav } from './nav.js';
import { initTips } from './charts.js';
import { dirty, flushSave, initLog, loadDay, saving, selDay } from './log.js';
import { renderMissing, renderReminder } from './missing.js';
import { initTimeline, renderTimeline } from './timeline.js';
import { initStats, renderStats, statsHashParts } from './statsview.js';
import { corrHashParts, initCorr } from './corrview.js';
import { renderRecords } from './recordsview.js';
import { renderSettings } from './settings.js';

// ------------------------------------------------------------ views
const VIEWS = ['today', 'stats', 'records', 'timeline', 'missing', 'settings'];

/** Keep the open tab, range and charted metrics in the address, so a reload comes back to the same place. */
function saveHash() {
  if (!CONFIG) return;
  const view = VIEWS.find((n) => !$('view-' + n).hidden) || 'today';
  const parts = [view];
  if (view === 'stats') parts.push(...statsHashParts(), ...corrHashParts());
  const hash = '#' + parts.join('&');
  if (location.hash !== hash) history.replaceState(null, '', hash);
}
function readHash() {
  const parts = location.hash.replace(/^#/, '').split('&');
  const o = { view: VIEWS.includes(parts[0]) ? parts[0] : 'today' };
  for (const p of parts.slice(1)) { const i = p.indexOf('='); if (i > 0) o[p.slice(0, i)] = decodeURIComponent(p.slice(i + 1)); }
  return o;
}

/** Switch tabs. What the new tab reads is saved and loaded first, so it fades in complete. */
async function showView(v, animate = true) {
  if (v !== 'today') await flushSave(); // these views read saved data
  if (v === 'stats' || v === 'records') { try { await reloadEntries(); } catch { /* keep what we have; the banner explains */ } }
  const show = () => {
    for (const b of document.querySelectorAll('.tabs button')) b.setAttribute('aria-selected', String(b.dataset.view === v));
    for (const name of VIEWS) $('view-' + name).hidden = name !== v;
    if (window.scrollY > 0) window.scrollTo(0, 0); // a new tab starts at its top
    saveHash();
    if (v === 'today') renderReminder();
    if (v === 'stats') renderStats();
    if (v === 'records') renderRecords();
    if (v === 'timeline') renderTimeline();
    if (v === 'missing') renderMissing();
    if (v === 'settings') renderSettings();
  };
  return animate ? transition(show, ['tab']) : show();
}

// ------------------------------------------------------------ start
async function init() {
  const repo = new HttpRepository();
  setRepository(repo);
  repo.onConnectionChange((online) => { $('offline').hidden = online; });
  registerNav({ showView, saveHash });
  for (const a of document.querySelectorAll('a[data-export]')) a.href = repo.exportUrl(a.dataset.export);
  initTips();
  try {
    setConfig(await repo.getConfig());
    const [, list, skips] = await Promise.all([reloadEntries(), repo.listEvents(), repo.listSkipped()]);
    setEvents(list);
    setSkipped(skips);
  } catch {
    $('offline').hidden = false;
    return;
  }

  // Come back to where the address says we were (tab, range, charted metrics, selected pair).
  const at = readHash();
  initStats(at);
  initCorr(at);
  initLog();
  initTimeline();
  for (const b of document.querySelectorAll('.tabs button')) b.addEventListener('click', () => showView(b.dataset.view));
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); if (!$('view-today').hidden) flushSave(); }
  });
  window.addEventListener('beforeunload', (e) => {
    if (dirty) flushSave();
    if (dirty || saving || $('ev-text').value.trim() || $('ev-title').value.trim()) { e.preventDefault(); e.returnValue = ''; }
  });

  // If the page stays open past midnight (well, past 4 am), move on to the new day.
  let lastToday = today();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    const t = today();
    if (t === lastToday) return;
    if (!dirty && selDay === lastToday) loadDay(t);
    lastToday = t;
    renderReminder();
  });

  loadDay(today());
  renderReminder();
  if (at.view !== 'today') showView(at.view, false);
}

init();
