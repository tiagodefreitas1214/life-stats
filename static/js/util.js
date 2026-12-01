/* Shared helpers with no app state: DOM, dates, number formatting. */
export const $ = (id) => document.getElementById(id);
const DAY_MS = 86400000;

// ------------------------------------------------------------ dates
// All arithmetic happens in UTC so daylight-saving changes never shift a day.
const toMs = (s) => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
export const fromMs = (ms) => new Date(ms).toISOString().slice(0, 10);
export const addDays = (s, n) => fromMs(toMs(s) + n * DAY_MS);
export const daysInclusive = (a, b) => Math.round((toMs(b) - toMs(a)) / DAY_MS) + 1;
export const mondayOf = (s) => addDays(s, -((new Date(toMs(s)).getUTCDay() + 6) % 7));
export const monthOf = (s) => s.slice(0, 7);
export const firstOfMonth = (s) => s.slice(0, 7) + '-01';
export const lastOfMonth = (s) => { const [y, m] = s.split('-').map(Number); return fromMs(Date.UTC(y, m, 0)); };
export const listDays = (a, b) => { const out = []; for (let d = a; d <= b; d = addDays(d, 1)) out.push(d); return out; };
export const fmtDate = (s, o) => new Date(toMs(s)).toLocaleDateString('en-GB', Object.assign({ timeZone: 'UTC' }, o));
export const longDate = (s) => fmtDate(s, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
export const shortDate = (s) => fmtDate(s, { day: 'numeric', month: 'short' });
export const weekdayShort = (s) => fmtDate(s, { weekday: 'short' });
export const monthName = (m) => fmtDate(m + '-01', { month: 'long', year: 'numeric' });
export const fmtTime = (iso) => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

/** At most two decimals; from 1,000 on, whole numbers with thousands grouped ("12,500"). */
export const fmt = (v) => { const r = Math.round(v * 100) / 100; return Math.abs(r) >= 1000 ? Math.round(r).toLocaleString('en-GB') : String(r); };
export const fmt1 = (v) => fmt(Math.round(v * 10) / 10);
export const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');

/** Hours as "3 h 45 min" — for metrics with "timeFormat": "hm" (screen time). */
function fmtHM(v) {
  const t = Math.round(v * 60), h = Math.floor(t / 60), mi = t % 60;
  return h === 0 ? mi + ' min' : h + ' h' + (mi ? ' ' + mi + ' min' : '');
}
/** Hours as "3:45" — compact, for axis ticks and the input box. */
export const fmtClock = (v) => { const t = Math.round(v * 60); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };
export const isHM = (m) => m.timeFormat === 'hm';
/** A metric's value with its unit: "7.5 h", "3 h 45 min", "7.25". */
export const numText = (m, v) => (isHM(m) ? fmtHM(v) : fmt(v) + (m.unit ? ' ' + m.unit : ''));

/** What was typed into a number box, or null. Time metrics also take 3:45, 3h45, 3h 45m and 45m. */
export function parseNumber(text, m) {
  const raw = text.trim().toLowerCase().replace(',', '.');
  if (raw === '') return null;
  if (isHM(m)) {
    const hours = (h, mi) => Math.round((Number(h) + Number(mi) / 60) * 100) / 100;
    let t = raw.match(/^(\d{1,2})\s*(?::|h)\s*(\d{1,2})\s*(?:m|min)?$/);
    if (t) return hours(t[1], t[2]);
    t = raw.match(/^(\d+(?:\.\d+)?)\s*h$/);
    if (t) return Number(t[1]);
    t = raw.match(/^(\d+)\s*(?:m|min)$/);
    if (t) return hours(0, t[1]);
  }
  const n = Number(raw);
  return isFinite(n) ? n : null;
}

// ------------------------------------------------------------ DOM helper
export function el(tag, attrs, ...kids) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k === 'value') node.value = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) {
    if (kid === null || kid === undefined || kid === false) continue;
    node.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return node;
}

// ------------------------------------------------------------ small pieces
export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const isSet = (v) => v !== null && v !== undefined;
export const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
export const monthShort = (k) => fmtDate(k + '-01', { month: 'short' }) + " '" + k.slice(2, 4);
export const excerpt = (s) => { const one = s.replace(/\s+/g, ' '); return one.length > 80 ? one.slice(0, 80).trimEnd() + '…' : one; };
export const isWeekend = (day) => new Date(toMs(day)).getUTCDay() % 6 === 0;
export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const weekdayIndex = (day) => (new Date(toMs(day)).getUTCDay() + 6) % 7;

// ------------------------------------------------------------ motion
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Bring an element into view: smoothly, unless the system asks for less motion. */
export const scrollToView = (node, block) => node.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: block || 'start' });

/**
 * Run a DOM update as a view transition where the browser has them, or instantly. `types` name the kind of change
 * (tab, day-back, day-forward, theme), which the CSS uses to pick the animation. Resolves once the DOM is updated.
 */
export function transition(update, types) {
  if (!document.startViewTransition || reducedMotion()) { update(); return Promise.resolve(); }
  let vt;
  try { vt = document.startViewTransition({ update, types: types || [] }); } catch (e) { vt = document.startViewTransition(update); }
  vt.ready.catch(() => {}); // a transition cut short by the next one only skips its animation; the update still runs
  return vt.updateCallbackDone;
}
