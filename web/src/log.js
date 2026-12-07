/* The Log tab: one day's values, edited in place and saved automatically. */
import { $, addDays, daysInclusive, el, fmt, fmtClock, fmtTime, isHM, isSet, longDate, mondayOf, numText, parseNumber, scrollToView, shortDate, transition, weekdayShort } from './util.js';
import { CONFIG, catDot, catHead, catStyle, entries, groupedMetrics, levelOf, putEntry, removeEntry, repository, today, valueOf } from './data.js';
import { computeStat, goalText, withUnit } from './stats.js';
import { progressBar } from './charts.js';
import { missingDays } from './missing/days';
import { showView } from './nav';

export let selDay = null;    // day shown in the Log view
let draft = {};       // values shown for selDay
export let dirty = false;    // draft has changes the server hasn't confirmed
let saveTimer = null; // pending autosave
export let saving = null;    // promise of the save in progress
const AUTOSAVE_MS = 600;

// ------------------------------------------------------------ LOG view
/** Quiet line at the top of the Log view; empty when the last 7 days are complete. */
export function renderReminder() {
  const from = addDays(today(), -7);
  const recent = missingDays().filter((x) => x.day >= from);
  $('missing-note').replaceChildren(...(recent.length ? [el('div', { class: 'reminder' },
    el('span', { text: 'Missing data:' }),
    recent.map((x) => el('button', { type: 'button', class: 'linkbtn', onclick: () => goDay(x.day) }, weekdayShort(x.day) + ' ' + shortDate(x.day))),
    el('button', { type: 'button', class: 'linkbtn', onclick: () => showView('missing') }, 'See all'))] : []));
}

const emptyOf = (m) => (m.emptyValue !== undefined ? m.emptyValue : null);

export function loadDay(day) {
  selDay = day;
  const e = entries[day];
  draft = {};
  for (const m of CONFIG.metrics) {
    const v = e && e.values ? e.values[m.key] : undefined;
    // On a day already saved, a yes/no with no value stays unanswered instead of becoming "no".
    draft[m.key] = isSet(v) ? (m.type === 'level' ? levelOf(m, v) : v) : m.type === 'bool' ? (e ? null : false) : emptyOf(m);
  }
  dirty = false;
  clearTimeout(saveTimer);
  saveTimer = null;
  $('save').hidden = true;

  const t = today();
  const ago = daysInclusive(day, t) - 1;
  $('day-eyebrow').textContent = ago === 0 ? 'Today' : ago === 1 ? 'Yesterday' : ago + ' days ago';
  $('day-label').textContent = longDate(day);
  $('day-pick').value = day;
  $('day-pick').max = t;
  $('day-pick').min = CONFIG.startDate;
  $('day-next').disabled = day >= t;
  $('day-prev').disabled = day <= CONFIG.startDate;
  $('day-today').disabled = day === t;
  $('clear').hidden = !e;
  $('savestate').textContent = e ? savedText(e) : 'Not logged yet';
  renderMetrics();
}

function savedText(e) {
  return '✓ Saved on ' + shortDate(e.updatedAt.slice(0, 10)) + ' at ' + fmtTime(e.updatedAt);
}

export async function goDay(day) {
  const t = today();
  if (day > t) day = t;
  if (day < CONFIG.startDate) day = CONFIG.startDate;
  if (day === selDay) return;
  if (!(await flushSave()) && !confirm('Changes for ' + longDate(selDay) + " couldn't be saved. Discard them?")) {
    $('day-pick').value = selDay;
    return;
  }
  // The day's values slide in from the side you are moving towards.
  transition(() => loadDay(day), [day < selDay ? 'day-back' : 'day-forward']);
}

function renderMetrics() {
  const groups = groupedMetrics();
  $('metrics').replaceChildren(...groups.map((g) => el('section', { class: 'cat', id: 'log-' + g.cat.key, style: catStyle(g.cat) },
    catHead(g.cat, el('span', { class: 'catcount', id: 'count-' + g.cat.key })),
    el('div', { class: 'grid' }, g.metrics.map((m) => el('div', { class: 'metric', id: 'card-' + m.key },
      el('div', { class: 'top' },
        el('div', null, el('div', { class: 'name', text: m.label }), m.hint ? el('div', { class: 'hint', text: m.hint }) : null)),
      control(m),
      el('div', { class: 'weekline', id: 'week-' + m.key })))))));
  $('catnav').replaceChildren(...groups.map((g) => el('button', {
    type: 'button', class: 'chip', style: catStyle(g.cat),
    onclick: () => scrollToView($('log-' + g.cat.key)),
  }, catDot(), g.cat.label)));
  updateWeekLines();
}

function setValue(m, v) {
  draft[m.key] = v;
  changed();
  const card = $('card-' + m.key);
  const old = card.children[1];
  // A yes/no or 1-10 control keeps its buttons and only changes state, so the change animates (style.css).
  if (old.matches('.toggle')) {
    old.setAttribute('aria-pressed', String(v === true));
    old.textContent = toggleText(m, v);
    updateWeekLines();
    return;
  }
  if (old.matches('.scale')) {
    for (const b of old.querySelectorAll('button')) b.setAttribute('aria-pressed', String(Number(b.dataset.value) === v));
    updateWeekLines();
    return;
  }
  // Anything else is re-drawn, with focus put back where it was.
  const active = document.activeElement;
  const focusIdx = old === active ? 0 : old.contains(active) ? [...old.querySelectorAll('button')].indexOf(active) : -1;
  const fresh = control(m);
  old.replaceWith(fresh);
  if (focusIdx >= 0) { const b = fresh.matches('button') ? fresh : fresh.querySelectorAll('button')[focusIdx]; if (b) b.focus(); }
  updateWeekLines();
}

const clamp = (v, m) => Math.max(m.min != null ? m.min : 0, Math.min(m.max != null ? m.max : 1e9, v));

const toggleText = (m, v) => (v === true ? m.yesLabel || '✓ Done' : m.noLabel || 'Not done — tap if you did');

function control(m) {
  const v = draft[m.key];
  if (m.type === 'bool') {
    return el('button', { class: 'toggle', type: 'button', 'aria-pressed': String(v === true), onclick: () => setValue(m, !(draft[m.key] === true)) },
      toggleText(m, v));
  }
  if (m.type === 'scale' && m.step && m.step < 1) return sliderControl(m);
  if (m.type === 'scale') {
    const wrap = el('div', { class: 'scale', role: 'group', 'aria-label': m.label });
    for (let i = m.min; i <= m.max; i++) {
      wrap.append(el('button', { type: 'button', 'data-value': String(i), 'aria-pressed': String(v === i), onclick: () => setValue(m, draft[m.key] === i ? null : i) }, String(i)));
    }
    return wrap;
  }
  if (m.type === 'level') {
    // One button per level (None / Low / Moderate / High); the first is the default, so one is always chosen.
    const names = m.levels || [];
    return el('div', { class: 'scale levels', role: 'group', 'aria-label': m.label, style: '--n:' + names.length },
      names.map((name, i) => el('button', { type: 'button', 'data-value': String(i), 'aria-pressed': String(v === i),
        title: (m.levelHints || [])[i] || null, onclick: () => setValue(m, i) }, name)));
  }
  // number
  const shown = (x) => (!isSet(x) ? '' : isHM(m) ? fmtClock(x) : String(x));
  const input = el('input', { inputmode: isHM(m) ? 'text' : 'decimal', placeholder: isHM(m) ? 'h:mm' : '–', 'aria-label': m.label, value: shown(v) });
  input.addEventListener('input', () => {
    const n = parseNumber(input.value, m);
    draft[m.key] = n === null ? emptyOf(m) : clamp(n, m);
    changed();
    updateWeekLines();
  });
  input.addEventListener('blur', () => { input.value = shown(draft[m.key]); });
  const step = (dir) => {
    const cur = isSet(draft[m.key]) ? draft[m.key] : 0;
    setValue(m, clamp(Math.round((cur + dir * (m.step || 1)) * 100) / 100, m));
  };
  return el('div', { class: 'stepper' },
    el('button', { class: 'iconbtn', type: 'button', 'aria-label': 'Decrease ' + m.label, onclick: () => step(-1) }, '−'),
    input,
    el('button', { class: 'iconbtn', type: 'button', 'aria-label': 'Increase ' + m.label, onclick: () => step(1) }, '+'),
    el('span', { class: 'unit', text: isHM(m) ? 'h:min' : m.unit || '' }));
}

/** Fine-grained rating (e.g. 1–10 in 0.25 steps): drag the slider, − / + to adjust by one step. */
function sliderControl(m) {
  const v = draft[m.key];
  const unset = !isSet(v);
  const snap = (x) => clamp(m.min + Math.round((x - m.min) / m.step) * m.step, m);
  const readout = el('span', { class: 'readout', text: unset ? '–' : fmt(v) });
  const of = el('span', { class: 'of', text: unset ? 'not rated — drag to rate' : '/ ' + m.max });
  const clear = el('button', { class: 'textbtn', type: 'button', hidden: unset, onclick: () => setValue(m, null) }, 'Clear');
  // Attribute order matters: type, min, max and step must be set before value.
  const range = el('input', { type: 'range', min: String(m.min), max: String(m.max), step: String(m.step),
    'aria-label': m.label, value: String(unset ? snap((m.min + m.max) / 2) : v) });
  const wrap = el('div', { class: 'slider' + (unset ? ' unset' : '') },
    el('div', { class: 'sliderhead' }, readout, of, el('span', { class: 'spacer' }), clear),
    el('div', { class: 'sliderrow' },
      el('button', { class: 'iconbtn', type: 'button', 'aria-label': 'Decrease ' + m.label, onclick: () => setValue(m, snap(Number(range.value) - m.step)) }, '−'),
      range,
      el('button', { class: 'iconbtn', type: 'button', 'aria-label': 'Increase ' + m.label, onclick: () => setValue(m, snap(Number(range.value) + m.step)) }, '+')));
  // Update in place while dragging (no redraw, so the drag isn't interrupted).
  // 'click' also counts, so tapping the thumb of an unrated slider rates it.
  const take = () => {
    const n = Number(range.value);
    if (draft[m.key] === n) return;
    draft[m.key] = n;
    changed();
    readout.textContent = fmt(n);
    of.textContent = '/ ' + m.max;
    clear.hidden = false;
    wrap.classList.remove('unset');
    updateWeekLines();
  };
  range.addEventListener('input', take);
  range.addEventListener('click', take);
  return wrap;
}

/** "This week" line under each card, counting the unsaved draft for the selected day. */
function updateWeekLines() {
  const mon = mondayOf(selDay), sun = addDays(mon, 6);
  const get = (d, k) => (d === selDay ? draft[k] : valueOf(d, k));
  for (const m of CONFIG.metrics) {
    const box = $('week-' + m.key);
    if (!box) continue;
    const s = computeStat(m, mon, sun, get);
    let text;
    if (m.stat === 'avg') text = 'This week: ' + (s.value === null ? (m.type === 'scale' ? 'no ratings yet' : 'nothing logged yet') : 'average ' + (m.unit ? numText(m, s.value) : fmt(s.value)));
    else if (m.stat === 'sum') text = 'This week: ' + s.main;
    else text = 'This week: ' + withUnit(s.value, s.unitWord);
    if (s.goal) text += ' · ' + goalText(m, s.goal, m.stat === 'sum' ? m.unit : s.unitWord).toLowerCase();
    box.replaceChildren(...[el('span', { text }), progressBar(s)].filter(Boolean));
  }
  for (const g of groupedMetrics()) {
    const box = $('count-' + g.cat.key);
    if (!box) continue;
    const counted = g.metrics.filter((m) => m.countsAsDone !== false);
    const done = counted.filter((m) => (m.type === 'bool' ? draft[m.key] === true : isSet(draft[m.key]))).length;
    box.textContent = done + ' / ' + counted.length + ' done';
    box.classList.toggle('full', done === counted.length);
  }
}

/** A value changed: save it shortly, so a drag or typing becomes one save. */
function changed() {
  dirty = true;
  $('save').hidden = true;
  $('savestate').textContent = 'Saving…';
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flushSave, AUTOSAVE_MS);
}

/** Save the selected day now. Only one save runs at a time. Resolves false if it failed. */
export async function flushSave() {
  clearTimeout(saveTimer);
  saveTimer = null;
  while (saving) await saving;
  if (!dirty) return true;
  const day = selDay;
  const values = {};
  for (const m of CONFIG.metrics) values[m.key] = isSet(draft[m.key]) ? draft[m.key] : null;
  dirty = false;
  $('save').hidden = true;
  $('savestate').textContent = 'Saving…';
  saving = repository().saveDay(day, values).then((saved) => {
    putEntry(saved);
    if (day === selDay) $('clear').hidden = false;
    if (day === selDay && !dirty) $('savestate').textContent = '✓ Saved for ' + shortDate(day) + ' at ' + fmtTime(saved.updatedAt);
    renderReminder();
    return true;
  }).catch((e) => {
    dirty = true;
    $('savestate').textContent = 'Not saved: ' + e.message;
    $('save').hidden = false;
    return false;
  }).finally(() => { saving = null; });
  return saving;
}

async function deleteDay() {
  if (!confirm('Delete everything logged for ' + longDate(selDay) + '?')) return;
  // Cancel any pending save first, so autosave can't bring the day back.
  const hadChanges = dirty;
  clearTimeout(saveTimer);
  saveTimer = null;
  dirty = false;
  while (saving) await saving;
  try {
    await repository().deleteDay(selDay);
    removeEntry(selDay);
    const d = selDay; selDay = null; loadDay(d);
    $('savestate').textContent = 'Deleted';
    renderReminder();
  } catch (e) {
    dirty = hadChanges;
    $('save').hidden = !hadChanges;
    $('savestate').textContent = 'Not deleted: ' + e.message;
  }
}

export function initLog() {
  $('day-prev').addEventListener('click', () => goDay(addDays(selDay, -1)));
  $('day-next').addEventListener('click', () => goDay(addDays(selDay, 1)));
  $('day-today').addEventListener('click', () => goDay(today()));
  $('day-pick').addEventListener('change', (e) => { if (e.target.value) goDay(e.target.value); });
  $('save').addEventListener('click', flushSave);
  $('clear').addEventListener('click', deleteDay);
}
