/* Shared helpers with no app state: dates, number formatting, motion. Dates and numbers are written the way the
   page's language writes them (en-GB or es-ES, from i18n.ts). */
import { locale, t } from './i18n';
import { dayOf } from './model/day';
import type { MetricVersionRow } from './model/types';

/** What writing an amount needs from the version it is measured with: its unit and its time format. */
export type Spelling = Partial<Pick<MetricVersionRow, 'unit' | 'time_format' | 'decimals'>>;

const DAY_MS = 86400000;

// ------------------------------------------------------------ formatters
/**
 * The formatter named `key` in the page's language, made the first time it is asked for. `toLocaleString` makes a new
 * one on every call, and making one costs far more than using it: Stats writes tens of thousands of numbers and days
 * on a long log. None of these reads the device's time zone (days are written in UTC), so keeping them can't keep a
 * zone the device has left.
 */
type Formatter = Intl.NumberFormat | Intl.DateTimeFormat | Intl.ListFormat;
const FORMATTERS = new Map<string, Formatter>();
function formatter<F extends Formatter>(key: string, make: (locale: string) => F): F {
  const id = locale() + ' ' + key;
  let kept = FORMATTERS.get(id) as F | undefined;
  if (kept === undefined) FORMATTERS.set(id, (kept = make(locale())));
  return kept;
}
export const numberFormat = (key: string, o?: Intl.NumberFormatOptions): Intl.NumberFormat =>
  formatter(key, (l) => new Intl.NumberFormat(l, o));
/** Several names as one: "Mood, Sleep and Weight". */
export const allOf = (names: readonly string[]): string =>
  formatter('list', (l) => new Intl.ListFormat(l, { type: 'conjunction' })).format(names);

// ------------------------------------------------------------ dates
// All arithmetic happens in UTC so daylight-saving changes never shift a day. Days are 'YYYY-MM-DD' strings.
const toMs = (s: string): number => {
  const [y = 0, m = 1, d = 1] = s.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
};
export const fromMs = (ms: number): string => new Date(ms).toISOString().slice(0, 10);
export const addDays = (s: string, n: number): string => fromMs(toMs(s) + n * DAY_MS);
export const daysInclusive = (a: string, b: string): number => Math.round((toMs(b) - toMs(a)) / DAY_MS) + 1;
/** The Monday of the calendar week `s` is in: weeks always run Monday to Sunday (ADR 0020). */
export const weekStartOf = (s: string): string => addDays(s, -weekdayIndex(s));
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
/** A day as the page's language writes it. `o` names date fields: given only time fields, it would write no date. */
export const fmtDate = (s: string, o?: Intl.DateTimeFormatOptions): string => {
  const key = 'date ' + JSON.stringify(o ?? {});
  return formatter(key, (l) => new Intl.DateTimeFormat(l, { timeZone: 'UTC', ...o })).format(toMs(s));
};
export const longDate = (s: string): string =>
  fmtDate(s, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
/** A day in full, with its year only when it isn't the one of `now`: "Wednesday 23 December". */
export const dayDate = (s: string, now: string): string =>
  s.slice(0, 4) === now.slice(0, 4) ? fmtDate(s, { weekday: 'long', day: 'numeric', month: 'long' }) : longDate(s);
export const shortDate = (s: string): string => fmtDate(s, { day: 'numeric', month: 'short' });
export const weekdayShort = (s: string): string => fmtDate(s, { weekday: 'short' });
export const monthName = (m: string): string => fmtDate(m + '-01', { month: 'long', year: 'numeric' });
/** With a capital first letter, as a title or a label starts: Spanish writes its months without one. */
export const capital = (text: string): string => text.charAt(0).toLocaleUpperCase(locale()) + text.slice(1);
/** A month as a title: "Diciembre 2026", with no "de". */
export const monthTitle = (m: string): string =>
  capital(fmtDate(m + '-01', { month: 'long' })) + ' ' + Number(m.slice(0, 4));
/** Said after something else: "· goal met in 3 of 4 weeks". */
export const uncapital = (text: string): string => text.charAt(0).toLocaleLowerCase(locale()) + text.slice(1);
/** From one day to another, as short as it can be said: "7 – 13 Dec 2026", "Oct – Dec 2026", "28 Dec 2026 – 3 Jan 2027". */
export const dateSpan = (from: string, to: string, o?: Intl.DateTimeFormatOptions): string => {
  const fields = o ?? { day: 'numeric', month: 'short', year: 'numeric' };
  return formatter('span ' + JSON.stringify(fields), (l) => new Intl.DateTimeFormat(l, { timeZone: 'UTC', ...fields }))
    .formatRange(toMs(from), toMs(to))
    .replace(/[\u2009\u202f]/g, ' ');
};
/** A font size of `px` at the normal text size, scaled by the text size setting (--text-scale in style.css). */
export const textPx = (px: number): string => `calc(${px}px * var(--text-scale))`;
/** The calendar day, on this device's clock, of an instant stored in UTC (a change's or a deletion's time). */
export const localDayOf = (iso: string): string => dayOf(new Date(iso), 0);

export const fmtTime = (iso: string): string =>
  new Date(iso).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });

/**
 * At most two decimals (or `digits`: 3 for a metric that has 3, and for a step); from 1,000 on, whole numbers with
 * thousands grouped. English writes "2.5" and "12,500"; Spanish "2,5" and "12.500" (and "4500": Spanish groups only
 * from five digits).
 */
export const fmt = (v: number, digits = 2): string => {
  const k = 10 ** digits;
  const r = Math.round(v * k) / k + 0; // + 0 turns -0 into 0
  return Math.abs(r) >= 1000
    ? numberFormat('grouped').format(Math.round(r))
    : numberFormat(digits + ' decimals', { maximumFractionDigits: digits, useGrouping: false }).format(r);
};
export const fmt1 = (v: number): string => fmt(Math.round(v * 10) / 10);
/** With as many decimals as it is given, from 1,000 on too: "1,199.6". */
export const fmtTo = (v: number, digits: number): string => {
  const r = Math.round(v * 10 ** digits) / 10 ** digits + 0;
  const useGrouping = Math.abs(r) >= 1000;
  return numberFormat(digits + ' to' + (useGrouping ? ' grouped' : ''), {
    maximumFractionDigits: digits,
    useGrouping,
  }).format(r);
};
/**
 * Exactly `digits` decimals, zeros kept ("7.00", "7,25"), never grouped: for a number that changes while it is
 * dragged, whose width must not change with it, as `fmt` would (7, 7.25, 7.5).
 */
export const fmtFixed = (v: number, digits: number): string =>
  numberFormat('fixed ' + digits, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
    useGrouping: false,
  }).format(v + 0); // + 0 turns -0 into 0
/** How many decimals a number needs: 0.5 one, 0.125 three, 500 none; more than 3 for 0.0001. */
export function decimalsNeeded(n: number): number {
  for (let d = 0; d <= 10; d++) {
    const k = n * 10 ** d;
    if (Math.abs(Math.round(k) - k) < 1e-6) return d;
  }
  return 11;
}
/** A number for an input box: no grouping, the language's decimal mark ("7.5", "7,5"). */
export const inputNumber = (v: number): string =>
  numberFormat('input', { maximumFractionDigits: 10, useGrouping: false }).format(v);

/** The words the page counts in. */
export type Counted = 'day' | 'week' | 'month' | 'year' | 'event' | 'pair' | 'time' | 'metric' | 'category' | 'list';
/** "1 day", "3 days", "3 días". */
export const plural = (n: number, w: Counted): string => t('count.' + w, { count: n, n });

/** Hours as "3 h 45 min": for a version whose time format is 'hm' (screen time). */
function fmtHM(v: number): string {
  const t = Math.round(v * 60),
    h = Math.floor(t / 60),
    mi = t % 60;
  return h === 0 ? mi + ' min' : h + ' h' + (mi ? ' ' + mi + ' min' : '');
}
/** Hours as "7 h 45", for the tight places: the rows of the Log and their buttons. */
function shortHM(v: number): string {
  const t = Math.round(v * 60);
  const [h, mi] = [Math.floor(t / 60), t % 60];
  return h === 0 ? mi + ' min' : h + ' h' + (mi ? ' ' + String(mi).padStart(2, '0') : '');
}
/** Hours as "3:45" — compact, for axis ticks and the input box. */
export const fmtClock = (v: number): string => {
  const t = Math.round(v * 60);
  return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
};
export const isHM = (v: Spelling): boolean => v.time_format === 'hm';
/** An amount with the version's unit: "7.5 h", "3 h 45 min", "7.25"; "1.125 kg" for a metric with 3 decimals. */
export const numText = (v: Spelling, n: number): string =>
  isHM(v) ? fmtHM(n) : fmt(n, v.decimals === 3 ? 3 : 2) + (v.unit ? ' ' + v.unit : '');

/** The same, with a time as "7 h 45". */
export const numShort = (v: Spelling, n: number): string => (isHM(v) ? shortHM(n) : numText(v, n));

/** What was typed into a number box, or null. Time metrics also take 3:45, 3h45, 3h 45m and 45m. */
export function parseNumber(text: string, m: Spelling): number | null {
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

// ------------------------------------------------------------ small pieces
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
export const weekdayIndex = (day: string): number => (new Date(toMs(day)).getUTCDay() + 6) % 7;
/** "Mon", "lun": a weekday's short name, from its index (Monday is 0). 2024-01-01 was a Monday. */
export const weekdayAbbr = (i: number): string => weekdayShort(addDays('2024-01-01', i));
/** "M", "L": its first letter, for the narrowest places. */
export const weekdayLetter = (i: number): string => fmtDate(addDays('2024-01-01', i), { weekday: 'narrow' });
/** The weekday indices, Monday 0 to Sunday 6, in the order a week runs. */
export const WEEKDAYS: readonly number[] = [0, 1, 2, 3, 4, 5, 6];

// ------------------------------------------------------------ motion
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** True with a mouse or a pen: a control may take the focus by itself, with no keyboard coming up over the page. */
export const finePointer = (): boolean => typeof matchMedia === 'function' && matchMedia('(pointer: fine)').matches;

/** How long after a jump the page may still correct it, in ms. */
const ARRIVING = 4000;
/** Standing still this long after going the rest of the way, the page has arrived, in ms. */
const ARRIVED = 150;
let arriving: AbortController | null = null;

/**
 * Bring an element into view: smoothly, unless the system asks for less motion. What is drawn only as it comes near
 * (the cards of Stats, the months) can push the element further on the way there, so when the page stops it goes the
 * rest, unless the user has done something by then. Once there it is over: a later scroll is never taken back.
 */
export function scrollToView(node: Element, block: ScrollLogicalPosition = 'start'): void {
  arriving?.abort();
  const jump = (arriving = new AbortController());
  const { signal } = jump;
  const stop = () => jump.abort();
  const go = () => node.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block });
  const until = performance.now() + ARRIVING;
  let moved = false;
  const rest = () => {
    if (performance.now() >= until) return stop();
    moved = false;
    go();
    requestAnimationFrame(() => setTimeout(() => moved || stop(), ARRIVED));
  };
  document.addEventListener('scroll', () => (moved = true), { signal, passive: true });
  document.addEventListener('scrollend', rest, { signal });
  for (const done of ['wheel', 'touchstart', 'pointerdown', 'keydown'])
    document.addEventListener(done, stop, { signal, passive: true });
  go();
}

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
