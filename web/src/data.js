/* Loaded data and the lookups every view shares: config, entries, timeline events, skipped values, categories. */
import { $, el, isSet } from './util.js';

export let CONFIG = null;
export let entries = {};      // 'YYYY-MM-DD' -> { day, values, createdAt, updatedAt }
export let firstLogged = {};  // metric key -> earliest day it has a value; charts and stats start there
export let events = [];       // timeline events [{ id, day, title, text, tags, ... }], oldest first
let skipped = new Set(); // 'YYYY-MM-DD|metric' left out of Missing data on purpose

export function setConfig(c) {
  CONFIG = c;
  GROUPS = buildGroups();
  CAT_OF = new Map(GROUPS.flatMap((g) => g.metrics.map((m) => [m.key, g.cat])));
}
export const setEvents = (list) => { events = list; };
export const isMetric = (key) => CONFIG.metrics.some((m) => m.key === key);

/** The day you are logging. Before `dayStartsAtHour` (default 4 am) it still counts as yesterday. */
export function today() {
  const n = new Date();
  if (n.getHours() < (CONFIG.dayStartsAtHour || 0)) n.setDate(n.getDate() - 1);
  return n.getFullYear() + '-' + String(n.getMonth() + 1).padStart(2, '0') + '-' + String(n.getDate()).padStart(2, '0');
}

// ------------------------------------------------------------ categories
// Built once per config instead of on every lookup: catOf() runs for every metric on every render.
let GROUPS = [];
let CAT_OF = new Map();
const OTHER = { key: 'other', label: 'Other', slot: 0 };

/** Metrics grouped by config.categories, in that order. Unknown or missing categories land in "Other". */
function buildGroups() {
  const cats = CONFIG.categories || [];
  const groups = cats.map((c, i) => ({ cat: Object.assign({ slot: (i % 5) + 1 }, c), metrics: [] }));
  const byKey = new Map(groups.map((g) => [g.cat.key, g]));
  const other = { cat: OTHER, metrics: [] };
  for (const m of CONFIG.metrics) (byKey.get(m.category) || other).metrics.push(m);
  return groups.concat(other).filter((g) => g.metrics.length);
}
export const groupedMetrics = () => GROUPS;

const catColor = (c) => (c.slot ? 'var(--cat-' + c.slot + ')' : 'var(--muted)');
export const catStyle = (c) => '--cat:' + catColor(c);
/** The category a metric belongs to (with its colour slot). */
export const catOf = (m) => CAT_OF.get(m.key) || OTHER;
export const colorOf = (m) => catColor(catOf(m));
export const catDot = () => el('i', { class: 'catdot', 'aria-hidden': 'true' });

export function catHead(c, extra) {
  return el('div', { class: 'cathead' }, catDot(), el('h2', { text: c.label }), extra || null);
}

export const nameOf = (m) => m.short || m.label;

// ------------------------------------------------------------ API
export async function api(method, path, body) {
  let res;
  try {
    res = await fetch('/api' + path, {
      method,
      cache: 'no-store',
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (e) {
    $('offline').hidden = false;
    throw new Error("can't reach the tracker server", { cause: e });
  }
  $('offline').hidden = true;
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error((data && data.error) || 'HTTP ' + res.status);
  return data;
}

export async function reloadEntries() {
  const list = await api('GET', '/entries');
  entries = {};
  for (const e of list) entries[e.day] = e;
  indexFirstLogged();
}

/** Remember the first day each metric was recorded. Metrics added later start there, not at startDate. */
export function indexFirstLogged() {
  firstLogged = {};
  for (const day of Object.keys(entries)) {
    const values = entries[day].values || {};
    for (const key of Object.keys(values)) {
      if (isSet(values[key]) && (!firstLogged[key] || day < firstLogged[key])) firstLogged[key] = day;
    }
  }
}

/** Where a chart of these metrics should start: the first entry of the earliest one, never before `from`. */
export function dataStart(metrics, from) {
  let first = null;
  for (const m of metrics) {
    const f = firstLogged[m.key];
    if (f && (first === null || f < first)) first = f;
  }
  return first === null ? null : first > from ? first : from;
}

// ------------------------------------------------------------ values
export const valueOf = (day, key) => { const e = entries[day]; return e && e.values ? e.values[key] : undefined; };

/** A level (None / Low / …) as a number. A yes/no stored before the metric became a level reads as the server
    converts it on its next start: no is 0, yes is "fromYes". */
export const levelOf = (m, v) => (v === true ? (m.fromYes != null ? m.fromYes : 1) : v === false ? 0 : v);

/** A metric's value as a number: yes/no becomes 1/0, a level its number, not logged stays undefined. */
export function numOf(day, m) {
  const v = valueOf(day, m.key);
  if (m.type === 'bool') return v === true ? 1 : v === false ? 0 : undefined;
  if (m.type === 'level') return isSet(v) ? levelOf(m, v) : undefined;
  return isSet(v) ? v : undefined;
}

/** Whether a value counts as a "yes" day: a yes/no answered yes, or any level above the first (None). */
export const isYes = (m, v) => (m.type === 'level' ? isSet(v) && levelOf(m, v) > 0 : v === true);

/** "Moderate" for a level metric's value. */
export const levelName = (m, v) => (m.levels || [])[levelOf(m, v)] || String(v);

/** How many days had each level above None: "1 low · 2 moderate · 0 high". */
export function levelBreakdown(m, vals) {
  const names = (m.levels || []).slice(1);
  return names.map((n, i) => vals.filter((v) => isSet(v) && levelOf(m, v) === i + 1).length + ' ' + n.toLowerCase()).join(' · ');
}

export const isSkipped = (day, m) => skipped.has(day + '|' + m.key);
export const setSkipped = (list) => { skipped = new Set(list.map((s) => s.day + '|' + s.metric)); };
