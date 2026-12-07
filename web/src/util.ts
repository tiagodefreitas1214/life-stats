/* Shared helpers with no app state: DOM, dates, number formatting. */
import type { Metric } from './types';

/** The element with this id, or null: callers check (log.js skips a missing box). Goes away with the old views in 3.6. */
export const $ = (id: string): HTMLElement | null => document.getElementById(id);
const DAY_MS = 86400000;

// ------------------------------------------------------------ dates
// All arithmetic happens in UTC so daylight-saving changes never shift a day. Days are 'YYYY-MM-DD' strings.
const toMs = (s: string): number => {
  const [y = 0, m = 1, d = 1] = s.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
};
export const fromMs = (ms: number): string => new Date(ms).toISOString().slice(0, 10);
export const addDays = (s: string, n: number): string => fromMs(toMs(s) + n * DAY_MS);
export const daysInclusive = (a: string, b: string): number => Math.round((toMs(b) - toMs(a)) / DAY_MS) + 1;
export const mondayOf = (s: string): string => addDays(s, -((new Date(toMs(s)).getUTCDay() + 6) % 7));
export const monthOf = (s: string): string => s.slice(0, 7);
export const firstOfMonth = (s: string): string => s.slice(0, 7) + '-01';
export const lastOfMonth = (s: string): string => {
  const [y = 0, m = 1] = s.split('-').map(Number);
  return fromMs(Date.UTC(y, m, 0));
};
export const listDays = (a: string, b: string): string[] => {
  const out: string[] = [];
  for (let d = a; d <= b; d = addDays(d, 1)) out.push(d);
  return out;
};
export const fmtDate = (s: string, o?: Intl.DateTimeFormatOptions): string =>
  new Date(toMs(s)).toLocaleDateString('en-GB', Object.assign({ timeZone: 'UTC' }, o));
export const longDate = (s: string): string =>
  fmtDate(s, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
export const shortDate = (s: string): string => fmtDate(s, { day: 'numeric', month: 'short' });
export const weekdayShort = (s: string): string => fmtDate(s, { weekday: 'short' });
export const monthName = (m: string): string => fmtDate(m + '-01', { month: 'long', year: 'numeric' });
export const fmtTime = (iso: string): string =>
  new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

/** At most two decimals; from 1,000 on, whole numbers with thousands grouped ("12,500"). */
export const fmt = (v: number): string => {
  const r = Math.round(v * 100) / 100;
  return Math.abs(r) >= 1000 ? Math.round(r).toLocaleString('en-GB') : String(r);
};
export const fmt1 = (v: number): string => fmt(Math.round(v * 10) / 10);
export const plural = (n: number, w: string): string => n + ' ' + w + (n === 1 ? '' : 's');

/** Hours as "3 h 45 min" — for metrics with "timeFormat": "hm" (screen time). */
function fmtHM(v: number): string {
  const t = Math.round(v * 60),
    h = Math.floor(t / 60),
    mi = t % 60;
  return h === 0 ? mi + ' min' : h + ' h' + (mi ? ' ' + mi + ' min' : '');
}
/** Hours as "3:45" — compact, for axis ticks and the input box. */
export const fmtClock = (v: number): string => {
  const t = Math.round(v * 60);
  return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
};
export const isHM = (m: Partial<Metric>): boolean => m.timeFormat === 'hm';
/** A metric's value with its unit: "7.5 h", "3 h 45 min", "7.25". */
export const numText = (m: Partial<Metric>, v: number): string =>
  isHM(m) ? fmtHM(v) : fmt(v) + (m.unit ? ' ' + m.unit : '');

/** What was typed into a number box, or null. Time metrics also take 3:45, 3h45, 3h 45m and 45m. */
export function parseNumber(text: string, m: Partial<Metric>): number | null {
  const raw = text.trim().toLowerCase().replace(',', '.');
  if (raw === '') return null;
  if (isHM(m)) {
    const hours = (h: string, mi: string) => Math.round((Number(h) + Number(mi) / 60) * 100) / 100;
    let t = raw.match(/^(\d{1,2})\s*(?::|h)\s*(\d{1,2})\s*(?:m|min)?$/);
    if (t) return hours(t[1]!, t[2]!);
    t = raw.match(/^(\d+(?:\.\d+)?)\s*h$/);
    if (t) return Number(t[1]);
    t = raw.match(/^(\d+)\s*(?:m|min)$/);
    if (t) return hours('0', t[1]!);
  }
  const n = Number(raw);
  return isFinite(n) ? n : null;
}

// ------------------------------------------------------------ DOM helper
type Attr = string | number | boolean | null | undefined | EventListener;
type Kid = Node | string | number | null | undefined | false | Kid[];

export function el(tag: string, attrs?: Record<string, Attr> | null, ...kids: Kid[]): HTMLElement {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') node.className = String(v);
    else if (k === 'text') node.textContent = String(v);
    else if (k === 'value') (node as HTMLInputElement).value = String(v);
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v as EventListener);
    else node.setAttribute(k, v === true ? '' : String(v));
  }
  for (const kid of (kids as unknown[]).flat()) {
    if (kid === null || kid === undefined || kid === false) continue;
    node.append((kid as Node).nodeType ? (kid as Node) : document.createTextNode(String(kid)));
  }
  return node;
}

// ------------------------------------------------------------ small pieces
export const esc = (s: unknown): string =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const isSet = <T>(v: T | null | undefined): v is T => v !== null && v !== undefined;
export function mean(a: number[]): number | null {
  return a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
}
export const monthShort = (k: string): string => fmtDate(k + '-01', { month: 'short' }) + " '" + k.slice(2, 4);
export const excerpt = (s: string): string => {
  const one = s.replace(/\s+/g, ' ');
  return one.length > 80 ? one.slice(0, 80).trimEnd() + '…' : one;
};
export const isWeekend = (day: string): boolean => new Date(toMs(day)).getUTCDay() % 6 === 0;
export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const weekdayIndex = (day: string): number => (new Date(toMs(day)).getUTCDay() + 6) % 7;

// ------------------------------------------------------------ motion
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Bring an element into view: smoothly, unless the system asks for less motion. */
export const scrollToView = (node: Element, block?: ScrollLogicalPosition): void =>
  node.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: block || 'start' });

/**
 * Run a DOM update as a view transition where the browser has them, or instantly. `types` name the kind of change
 * (tab, day-back, day-forward, theme), which the CSS uses to pick the animation. Resolves once the DOM is updated.
 */
export function transition(update: () => void, types?: string[]): Promise<void> {
  if (!document.startViewTransition || reducedMotion()) {
    update();
    return Promise.resolve();
  }
  let vt: ViewTransition;
  try {
    vt = document.startViewTransition({ update, types: types || [] });
  } catch {
    vt = document.startViewTransition(update);
  }
  vt.ready.catch(() => {}); // a transition cut short by the next one only skips its animation; the update still runs
  return vt.updateCallbackDone;
}
