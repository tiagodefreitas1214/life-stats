/* Missing data: required values still blank, and the values skipped on purpose. */
import { $, addDays, el, isSet, listDays, longDate, shortDate, weekdayShort } from './util.js';
import { CONFIG, api, entries, isSkipped, setSkipped, today, valueOf } from './data.js';
import { goDay } from './log.js';
import { showView } from './main.js';

// ------------------------------------------------------------ missing data
const isBlankRequired = (day, m) => m.required && day >= (m.since || CONFIG.startDate) && !isSet(valueOf(day, m.key));

/** Days from `requiredFrom` with blank values, newest first. Today isn't included until it's over. */
function blankDays(pick) {
  return listDays(CONFIG.requiredFrom || CONFIG.startDate, addDays(today(), -1)).reverse()
    .map((day) => ({ day, metrics: CONFIG.metrics.filter((m) => isBlankRequired(day, m) && pick(day, m)) }))
    .filter((x) => x.metrics.length);
}

const missingDays = () => blankDays((day, m) => !isSkipped(day, m));

/** Change what's skipped, then redraw. `send` answers with the full list. */
async function changeSkipped(send, failure) {
  try {
    setSkipped(await send());
    $('missing-status').textContent = '';
    renderMissing();
    renderReminder();
  } catch (e) { $('missing-status').textContent = failure + ': ' + e.message; }
}

const skipMissing = (day, metrics) => changeSkipped(() => api('POST', '/skipped', { day, metrics: metrics.map((m) => m.key) }), 'Not skipped');
const undoSkip = (day, m) => changeSkipped(() => api('DELETE', '/skipped/' + day + '/' + m.key), 'Not restored');

function openDay(day) {
  showView('today');
  goDay(day);
}

/** Quiet line at the top of the Log view; empty when the last 7 days are complete. */
export function renderReminder() {
  const from = addDays(today(), -7);
  const recent = missingDays().filter((x) => x.day >= from);
  $('missing-note').replaceChildren(...(recent.length ? [el('div', { class: 'reminder' },
    el('span', { text: 'Missing data:' }),
    recent.map((x) => el('button', { type: 'button', class: 'linkbtn', onclick: () => goDay(x.day) }, weekdayShort(x.day) + ' ' + shortDate(x.day))),
    el('button', { type: 'button', class: 'linkbtn', onclick: () => showView('missing') }, 'See all'))] : []));
}

export function renderMissing() {
  const list = missingDays();
  const chips = (x, word, act) => el('div', { class: 'misschips' }, x.metrics.map((m) => el('span', { class: 'misschip' }, m.label,
    el('button', { type: 'button', class: 'linkbtn', 'aria-label': word + ' ' + m.label + ', ' + longDate(x.day), onclick: () => act(x.day, m) }, word))));
  $('missing-list').replaceChildren(...(list.length ? list.map((x) => el('div', { class: 'missrow' },
    el('div', { class: 'misshead' },
      el('span', { class: 'missday' }, longDate(x.day), entries[x.day] ? null : el('span', { class: 'pill s-low', text: 'Never saved' })),
      el('span', { class: 'spacer' }),
      el('button', { type: 'button', class: 'textbtn fillin', onclick: () => openDay(x.day) }, 'Fill in'),
      x.metrics.length > 1 ? el('button', { type: 'button', class: 'textbtn skipall', onclick: () => skipMissing(x.day, x.metrics) }, 'Skip all') : null),
    chips(x, 'Skip', (day, m) => skipMissing(day, [m]))))
    : [el('div', { class: 'empty', text: 'All caught up — nothing left to fill in.' })]));

  // Skipped items stay blank in your data and can be brought back here.
  const wasOpen = !!document.querySelector('#missing-skipped details[open]');
  const done = blankDays(isSkipped);
  $('missing-skipped').replaceChildren(...(done.length ? [el('details', { open: wasOpen },
    el('summary', { text: 'Skipped' }),
    el('div', { class: 'stack' }, done.map((x) => el('div', { class: 'missrow' },
      el('span', { class: 'missday', text: longDate(x.day) }),
      chips(x, 'Undo', undoSkip)))))] : []));
}
