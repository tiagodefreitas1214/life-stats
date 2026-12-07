/* Timeline Events: what was going on in your life, so the numbers can be read in context years later.
   One continuous timeline, newest first, grouped by year and month, with search and tag filters.
   Each month can show its numbers next to the month before. */
import { $, addDays, el, fmt, fmtDate, lastOfMonth, listDays, monthName, monthOf, monthShort, plural } from './util.js';
import { CONFIG, catDot, catStyle, entries, events, groupedMetrics, repository, setEvents, today, valueOf } from './data.js';
import { computeStat } from './stats.js';

let query = '';                 // search text
const filterTags = new Set();   // tags to show; none chosen shows every event
const newTags = new Set();      // tags chosen in the add form
const openMonths = new Set();   // months whose numbers are shown

const byDay = (a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : a.id - b.id);
const tagList = () => CONFIG.eventTags || [];
const tagLabel = (k) => (tagList().find((t) => t.key === k) || { label: k }).label;
/** Tags take the category colours in turn; a tag no longer in the config is grey. */
const tagStyle = (k) => { const i = tagList().findIndex((t) => t.key === k); return '--tag:' + (i < 0 ? 'var(--muted)' : 'var(--cat-' + ((i % 5) + 1) + ')'); };
const tagChip = (k) => el('span', { class: 'tag', style: tagStyle(k) }, tagLabel(k));

function problem(day, title, text) {
  if (!day) return 'Pick a date first.';
  if (day > today()) return "An event can't be dated in the future.";
  if (!title && !text) return 'Write a title or a description first.';
  return null;
}

/** Toggle buttons for tags. `selected` is a Set the buttons change; tags already on an event are kept even if unknown. */
function tagPicker(selected, onChange) {
  const known = tagList().map((t) => t.key);
  const keys = known.concat([...selected].filter((k) => !known.includes(k)));
  return keys.map((k) => el('button', {
    type: 'button', class: 'tag', style: tagStyle(k), 'aria-pressed': String(selected.has(k)),
    onclick: (e) => {
      if (selected.has(k)) selected.delete(k); else selected.add(k);
      e.currentTarget.setAttribute('aria-pressed', String(selected.has(k)));
      if (onChange) onChange();
    },
  }, tagLabel(k)));
}

async function addEvent() {
  const status = $('ev-status'), day = $('ev-day').value, title = $('ev-title').value.trim(), text = $('ev-text').value.trim();
  const p = problem(day, title, text);
  if (p) { status.textContent = p; return; }
  status.textContent = 'Saving…';
  try {
    const saved = await repository().createEvent({ day, title, text, tags: [...newTags] });
    setEvents(events.concat(saved).sort(byDay));
    $('ev-title').value = ''; $('ev-text').value = ''; $('ev-day').value = today();
    newTags.clear();
    $('ev-tags').replaceChildren(...tagPicker(newTags));
    status.textContent = '✓ Saved';
    renderTimeline();
  } catch (e) { status.textContent = 'Not saved: ' + e.message; }
}

function eventCard(ev) {
  const card = el('article', { class: 'event' });
  const show = () => card.replaceChildren(
    el('div', { class: 'ev-date', title: fmtDate(ev.day, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) },
      el('b', { text: fmtDate(ev.day, { day: 'numeric' }) }), el('span', { text: fmtDate(ev.day, { weekday: 'short' }) })),
    el('div', { class: 'ev-body' },
      ev.title ? el('h4', { class: 'ev-title', text: ev.title }) : null,
      ev.tags.length ? el('div', { class: 'tags' }, ev.tags.map(tagChip)) : null,
      ev.text ? el('p', { class: 'ev-text', text: ev.text }) : null,
      el('div', { class: 'ev-actions' },
        el('button', { class: 'textbtn', type: 'button', onclick: edit }, 'Edit'),
        el('button', { class: 'textbtn danger', type: 'button', onclick: remove }, 'Delete'))));

  function edit() {
    const tags = new Set(ev.tags);
    const day = el('input', { type: 'date', max: today(), 'aria-label': 'Date', value: ev.day });
    const title = el('input', { class: 'text', maxlength: '120', 'aria-label': 'Title', placeholder: 'Title (optional)', value: ev.title });
    const text = el('textarea', { maxlength: '5000', 'aria-label': 'Description' });
    text.value = ev.text;
    const status = el('span', { class: 'savestate', role: 'status' });
    const save = async () => {
      const p = problem(day.value, title.value.trim(), text.value.trim());
      if (p) { status.textContent = p; return; }
      status.textContent = 'Saving…';
      try {
        const saved = await repository().updateEvent(ev.id, { day: day.value, title: title.value.trim(), text: text.value.trim(), tags: [...tags] });
        setEvents(events.map((x) => (x.id === ev.id ? saved : x)).sort(byDay));
        renderTimeline();
      } catch (e) { status.textContent = 'Not saved: ' + e.message; }
    };
    card.replaceChildren(el('div', { class: 'ev-edit' },
      el('div', { class: 'formrow' }, day, title),
      el('div', { class: 'tagpick', role: 'group', 'aria-label': 'Tags' }, tagPicker(tags)),
      text,
      el('div', { class: 'actions' },
        el('button', { class: 'primary', type: 'button', onclick: save }, 'Save'),
        el('button', { class: 'textbtn', type: 'button', onclick: show }, 'Cancel'),
        status)));
    title.focus();
  }

  async function remove() {
    if (!confirm('Delete "' + (ev.title || fmtDate(ev.day, { day: 'numeric', month: 'long', year: 'numeric' })) + '" from the timeline?')) return;
    try {
      await repository().deleteEvent(ev.id);
      setEvents(events.filter((x) => x.id !== ev.id));
      renderTimeline();
    } catch (e) { $('ev-status').textContent = 'Not deleted: ' + e.message; }
  }

  show();
  return card;
}

/** Each metric in a month next to the month before (the same numbers as Stats). Null when the month has nothing logged. */
function monthNumbers(month) {
  const t = today();
  // Like Stats, days before the tracker started don't count.
  const span = (k) => { const first = k + '-01', last = lastOfMonth(first); return [first < CONFIG.startDate ? CONFIG.startDate : first, last > t ? t : last]; };
  const [from, to] = span(month);
  if (!listDays(from, to).some((d) => entries[d])) return null;
  const prev = monthOf(addDays(month + '-01', -1));
  const [pf, pt] = span(prev);
  const cell = (m, a, b) => {
    const s = computeStat(m, a, b, valueOf);
    if (!s.logged) return el('td', { class: 'none', text: '—' });
    return el('td', null, s.main, m.stat === 'sum'
      ? el('span', { class: 'unit', text: fmt(s.value / s.logged) + (m.unit ? ' ' + m.unit : '') + ' per day' }) : null);
  };
  const rows = [];
  for (const g of groupedMetrics()) {
    rows.push(el('tr', { class: 'catrow', style: catStyle(g.cat) }, el('th', { colspan: '3', scope: 'colgroup' }, catDot(), g.cat.label)));
    for (const m of g.metrics) rows.push(el('tr', null, el('th', { scope: 'row', text: m.label }), cell(m, from, to), cell(m, pf, pt)));
  }
  return el('div', { class: 'scroll' }, el('table', { class: 'months monthsum' },
    el('thead', null, el('tr', null, el('th'), el('th', { scope: 'col', text: monthShort(month) }), el('th', { scope: 'col', text: monthShort(prev) }))),
    el('tbody', null, rows)));
}

function monthSection(month, list) {
  const numbers = el('details', { class: 'ev-numbers', open: openMonths.has(month) },
    el('summary', { text: 'The month in numbers' }));
  const fill = () => { if (numbers.open && numbers.children.length === 1) numbers.append(monthNumbers(month) || el('p', { class: 'muted', text: 'Nothing logged this month.' })); };
  numbers.addEventListener('toggle', () => { if (numbers.open) openMonths.add(month); else openMonths.delete(month); fill(); });
  fill();
  return el('section', { class: 'ev-month', 'aria-label': monthName(month) },
    el('div', { class: 'ev-monthhead' }, el('h4', { text: fmtDate(month + '-01', { month: 'long' }) }), el('span', { class: 'hint', text: plural(list.length, 'event') })),
    el('div', { class: 'ev-list' }, list.map(eventCard)),
    numbers);
}

export function renderTimeline() {
  const t = today();
  $('ev-day').max = t;
  if (!$('ev-day').value) $('ev-day').value = t;
  if (!$('ev-tags').children.length) $('ev-tags').replaceChildren(...tagPicker(newTags));
  $('ev-filter').replaceChildren(...tagPicker(filterTags, renderList));
  renderList();
}

function renderList() {
  const q = query.trim().toLowerCase();
  const shown = events.filter((e) => (!q || (e.title + '\n' + e.text).toLowerCase().includes(q))
    && (!filterTags.size || e.tags.some((k) => filterTags.has(k)))).slice().sort(byDay).reverse();
  const box = $('ev-list');
  $('ev-count').textContent = shown.length < events.length ? plural(shown.length, 'event') + ' of ' + events.length : plural(events.length, 'event');
  if (!shown.length) {
    box.replaceChildren(el('div', { class: 'empty', text: events.length ? 'No events match the search or the tags.'
      : 'Nothing recorded yet. Add the first event above: a new job, a move, an illness, a trip — anything that might explain your numbers later.' }));
    return;
  }
  const years = [];
  for (const ev of shown) {
    const y = ev.day.slice(0, 4), m = monthOf(ev.day);
    let year = years[years.length - 1];
    if (!year || year.y !== y) { year = { y, months: [] }; years.push(year); }
    let month = year.months[year.months.length - 1];
    if (!month || month.m !== m) { month = { m, list: [] }; year.months.push(month); }
    month.list.push(ev);
  }
  box.replaceChildren(...years.map((year) => el('section', { class: 'ev-year', 'aria-label': year.y },
    el('h3', { class: 'ev-yearhead', text: year.y }),
    year.months.map((mo) => monthSection(mo.m, mo.list)))));
}

export function initTimeline() {
  $('ev-save').addEventListener('click', addEvent);
  $('ev-search').addEventListener('input', (e) => { query = e.target.value; renderList(); });
}
