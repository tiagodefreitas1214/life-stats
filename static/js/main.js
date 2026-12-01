/* Entry point: loads the data, restores the place from the address, wires the tabs and global keys. */
import { $, transition } from './util.js';
import { CONFIG, api, reloadEntries, setConfig, setEvents, setSkipped, today } from './data.js';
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
export function saveHash() {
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
export async function showView(v, animate = true) {
  if (v !== 'today') await flushSave(); // these views read saved data
  if (v === 'stats' || v === 'records') { try { await reloadEntries(); } catch (e) { /* keep what we have; the banner explains */ } }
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
  try {
    setConfig(await api('GET', '/config'));
    const [, list, skips] = await Promise.all([reloadEntries(), api('GET', '/events'), api('GET', '/skipped')]);
    setEvents(list);
    setSkipped(skips);
  } catch (e) {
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
