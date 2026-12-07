/* The Records tab: personal records, streaks and bests for every metric, over all time or one year.
   Everything is calculated in records.js, from logged days only. */
import { $, el } from './util.js';
import { CONFIG, catDot, catHead, catStyle, entries, firstLogged, groupedMetrics, isSkipped, levelOf, today, valueOf } from './data.js';
import { metricRecords, seriesOf, spanText, streaksOf } from './records.js';

let scope = 'all'; // 'all' or a year such as '2026'

const yearsLogged = () => [...new Set(Object.keys(entries).map((d) => d.slice(0, 4)))].sort();

/** A day counts as fully logged when it was saved and no required value is blank, unless skipped on purpose. */
function completeOn(day) {
  if (!entries[day]) return undefined;
  return CONFIG.metrics.every((m) => !m.required || day < (m.since || CONFIG.startDate) || valueOf(day, m.key) != null || isSkipped(day, m));
}

function rowList(rows) {
  return el('dl', { class: 'rec-rows' }, rows.map((r) => el('div', { class: 'rec-row' },
    el('dt', { text: r.label }),
    el('dd', null, el('b', { text: r.value }), r.when ? el('span', { text: r.when }) : null))));
}

function metricCard(m, from, to, now) {
  const first = firstLogged[m.key];
  const start = first && first > from ? first : from;
  const get = m.type === 'level' ? (d) => { const v = valueOf(d, m.key); return v === null || v === undefined ? v : levelOf(m, v); } : (d) => valueOf(d, m.key);
  const rows = first && start <= to ? metricRecords(m, seriesOf(start, to, get), now) : [];
  return el('article', { class: 'rec' },
    el('div', { class: 'rec-head' }, el('span', { class: 'rec-name' }, catDot(), m.label),
      first ? el('span', { class: 'hint', text: 'since ' + spanText(first, first) }) : null),
    rows.length ? rowList(rows) : el('p', { class: 'rec-empty', text: 'Nothing logged ' + (scope === 'all' ? 'yet.' : 'in ' + scope + '.') }));
}

export function renderRecords() {
  const t = today();
  const years = yearsLogged();
  if (scope !== 'all' && !years.includes(scope)) scope = 'all';
  const from = scope === 'all' ? CONFIG.startDate : scope + '-01-01';
  const to = scope === 'all' || scope + '-12-31' > t ? t : scope + '-12-31';
  const now = to === t; // current streaks only mean something up to today

  $('records-scope').replaceChildren(...['all', ...years].map((s) => el('button', {
    type: 'button', 'aria-pressed': String(s === scope), onclick: () => { scope = s; renderRecords(); },
  }, s === 'all' ? 'All time' : s)));

  // How consistently the days themselves were logged
  const logFrom = CONFIG.requiredFrom && CONFIG.requiredFrom > from ? CONFIG.requiredFrom : from;
  const full = logFrom <= to ? streaksOf(seriesOf(logFrom, to, completeOn), (v) => v === true, now) : { longest: null };
  $('records-overview').replaceChildren(...(full.longest ? [el('article', { class: 'rec rec-wide' },
    el('div', { class: 'rec-head' }, el('span', { class: 'rec-name', text: 'Logging' }),
      el('span', { class: 'hint', text: 'a day counts when it was saved with every required value, or that value skipped on purpose' })),
    rowList([{ label: 'Fully logged days in a row',
      value: now ? 'now ' + full.current.len + ' · best ' + full.longest.len : full.longest.len + ' days',
      when: (now ? 'best: ' : '') + spanText(full.longest.from, full.longest.to) }]))] : []));

  $('records-list').replaceChildren(...groupedMetrics().map((g) => {
    const ms = g.metrics.filter((m) => m.records !== false);
    if (!ms.length) return null;
    return el('section', { class: 'cat', style: catStyle(g.cat) }, catHead(g.cat),
      el('div', { class: 'recgrid' }, ms.map((m) => metricCard(m, from, to, now))));
  }).filter(Boolean));
  $('records-note').textContent = (scope === 'all' ? 'All time, ' : scope + ', ') + spanText(from, to) +
    ". Records come only from days you logged: a day not logged, left blank or skipped ends a streak and never counts as zero. Weeks run Monday to Sunday and months follow the calendar; a week's average needs at least 5 of its days logged, a month's 20. Of equal records the most recent is shown.";
}
