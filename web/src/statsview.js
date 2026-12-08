/* The Stats tab: range, the over-time chart, metric cards, months, weekdays and the log table. */
import * as Charts from './charts.js';
import { $, addDays, daysInclusive, el, esc, excerpt, firstOfMonth, fmt, fmt1, fmtClock, fromMs, isHM, isSet, isWeekend, lastOfMonth, listDays, longDate, mean, mondayOf, monthName, monthShort, numText, plural, scrollToView, shortDate, weekdayIndex, WEEKDAYS, weekdayShort } from './util.js';
import { CONFIG, catDot, catHead, catOf, catStyle, colorOf, dataStart, entries, events, firstLogged, groupedMetrics, isMetric, isSkipped, isYes, levelBreakdown, levelName, nameOf, numOf, today, valueOf } from './data.js';
import { bucketLong, bucketShort, bucketValue, bucketsOf, computeStat, goalText, granFor, isAverage, isLimit, refStatus, refsFor, rollingAverage, statusLabel, statusWord, unitShort, valueText, withUnit, yLabelFor } from './stats.js';
import { MIN_PAIR_DAYS, fmtR, linkWords, pairValues, pearson } from './correlate.js';
import { progressBar } from './charts.js';
import { goDay } from './log/session';
import { openPair, renderCorrelations } from './corrview.js';
import { saveHash, showView } from './nav.js';

let rangePreset = 'week';
let granChoice = null; // 'day' | 'week' | 'month' picked for the chart; null = automatic for the range
export let statRange = null;  // [from, to] currently shown in Stats
let compareKey = '';   // second metric drawn under the main chart, '' for none

// ------------------------------------------------------------ STATS view
/** First day of the month k months before the one containing s — "3 months" in October starts 1 August. */
const monthsBack = (s, k) => { const [y, m] = s.split('-').map(Number); return fromMs(Date.UTC(y, m - 1 - k, 1)); };

function presetRange(p) {
  const t = today();
  switch (p) {
    case 'week': return [mondayOf(t), t];
    case 'lastweek': { const mon = addDays(mondayOf(t), -7); return [mon, addDays(mon, 6)]; }
    case 'month': return [firstOfMonth(t), t];
    case 'lastmonth': { const end = addDays(firstOfMonth(t), -1); return [firstOfMonth(end), end]; }
    case '3m': return [monthsBack(t, 2), t];
    case '6m': return [monthsBack(t, 5), t];
    case '12m': return [monthsBack(t, 11), t];
    case 'year': return [t.slice(0, 4) + '-01-01', t];
    default: return [firstEntryDay() || CONFIG.startDate, t]; // all time: from the first day anything was logged
  }
}

const firstEntryDay = () => Object.keys(entries).reduce((a, d) => (a === null || d < a ? d : a), null);

const PREV_LABEL = { week: 'same days last week', lastweek: 'the week before', month: 'same days last month', lastmonth: 'the month before', year: 'same days last year' };

/** The period to compare against, or null when it would reach back before you started logging. */
function previousRange(from, to) {
  const n = daysInclusive(from, to);
  let pf, pt;
  switch (rangePreset) {
    case 'all': return null;
    case 'week': case 'lastweek': pf = addDays(from, -7); pt = addDays(to, -7); break;
    case 'month': pf = firstOfMonth(addDays(from, -1)); pt = addDays(pf, n - 1); if (pt > lastOfMonth(pf)) pt = lastOfMonth(pf); break;
    case 'lastmonth': pt = addDays(from, -1); pf = firstOfMonth(pt); break;
    case 'year': pf = (Number(from.slice(0, 4)) - 1) + from.slice(4); pt = addDays(pf, n - 1); break;
    default: pt = addDays(from, -1); pf = addDays(from, -n);
  }
  if (pf < CONFIG.startDate) return null;
  return { from: pf, to: pt, label: PREV_LABEL[rangePreset] || 'previous ' + plural(n, 'day') };
}

export function renderStats() {
  let from, to;
  if (rangePreset === 'custom') {
    from = $('r-from').value; to = $('r-to').value;
    if (!from || !to) return;
    if (from > to) [from, to] = [to, from];
  } else {
    [from, to] = presetRange(rangePreset);
  }
  const t = today();
  if (to > t) to = t;
  if (from < CONFIG.startDate) from = CONFIG.startDate; // days before you started would only read as "missed"
  if (from > to) from = to;
  statRange = [from, to];
  $('r-from').value = from; $('r-to').value = to;
  for (const id of ['r-from', 'r-to']) { $(id).max = t; $(id).min = CONFIG.startDate; }
  for (const b of document.querySelectorAll('#presets button')) b.setAttribute('aria-pressed', String(b.dataset.range === rangePreset));

  const days = listDays(from, to);
  const loggedDays = days.filter((d) => entries[d]).length;
  $('range-summary').textContent = longDate(from) + ' – ' + longDate(to) + ' · ' + plural(days.length, 'day') + ', ' +
    loggedDays + ' logged. Weekly goals are scaled to the days in the range. Each metric counts from its own first entry.';

  const prev = previousRange(from, to);
  const gran = granFor(from, to);
  $('stat-cards').replaceChildren(...groupedMetrics().map((g) => el('section', { class: 'cat', style: catStyle(g.cat) },
    catHead(g.cat),
    el('div', { class: 'statgrid' }, g.metrics.map((m) => statCard(m, from, to, prev, gran))))));

  renderChart();
  renderMonths(from, to);
  renderWeekdays(from, to);
  renderCorrelations(from, to);
  renderLog(from, to);
  saveHash();
}

/** Show one metric in the Over time chart and bring the chart into view. */
function chartMetric(m) {
  $('chart-metric').value = m.key;
  renderChart();
  scrollToView($('chart-panel'));
}

function statCard(m, from, to, prev, gran) {
  const s = computeStat(m, from, to, valueOf);
  let delta = null;
  if (prev && s.logged) {
    const p = computeStat(m, prev.from, prev.to, valueOf);
    if (p.logged && p.value !== null) delta = deltaBadge(s.value - p.value, m.stat === 'sum' ? m.unit : s.unitWord, prev.label);
  }
  const open = () => chartMetric(m);
  const [figure, rest] = splitMain(m, s.main);
  // The same slots in the same order for every metric, so tiles and rows can line them up (style.css).
  return el('div', { class: 'statcard', 'data-key': m.key, role: 'button', tabindex: '0', 'aria-pressed': 'false',
    title: 'Show ' + m.label + ' in the chart', onclick: open,
    onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } } },
    el('div', { class: 'sc-name' }, catDot(), el('span', { text: m.label })),
    el('span', { class: 'sc-status pill s-' + s.status, text: statusWord(s.status, s.goal) }),
    el('div', { class: 'sc-value' }, el('strong', { text: figure }), rest ? el('span', { text: rest }) : null),
    el('div', { class: 'sc-sub hint', text: s.sub }),
    el('div', { class: 'sc-delta' }, delta),
    el('div', { class: 'sc-trend' }, spark(m, from, to, gran)),
    el('div', { class: 'sc-goal' }, progressBar(s) || el('span', { class: 'nogoal', text: m.goal ? '' : 'No goal set' })),
    el('div', { class: 'sc-goaltext hint', text: s.goal ? goalText(m, s.goal, s.unitWord) : '' }));
}

/** "12 of 31 days" → ["12", "of 31 days"], so the number can be set large. Times stay whole ("3 h 45 min"). */
function splitMain(m, text) {
  const t = !isHM(m) && text.match(/^(\S+)\s+(.+)$/);
  return t ? [t[1], t[2]] : [text, ''];
}

/** "▲ +1.5 h vs same days last week". The arrow stays neutral: up isn't good for every metric. */
function deltaBadge(d, word, label) {
  if (Math.abs(d) < 0.005) return el('div', { class: 'delta' }, '= no change', el('span', { text: ' vs ' + label }));
  return el('div', { class: 'delta' }, (d > 0 ? '▲ +' : '▼ −') + withUnit(Math.abs(d), word || ''), el('span', { text: ' vs ' + label }));
}

function spark(m, from, to, gran) {
  from = dataStart([m], from); // the trend starts where the metric does
  if (from === null || from > to) return null;
  if (m.type === 'level' && gran === 'day') {
    return Charts.sparkline({ kind: 'dots', points: listDays(from, to).map((d) => {
      const v = valueOf(d, m.key);
      return { v: v === undefined || v === null ? undefined : isYes(m, v) ? 1 : 0, tip: shortDate(d) + ': ' + (v === undefined || v === null ? 'not logged' : levelName(m, v)) };
    }) });
  }
  if (m.type === 'bool' && gran === 'day') {
    return Charts.sparkline({ kind: 'dots', points: listDays(from, to).map((d) => {
      const v = numOf(d, m);
      const yes = m.plainCount ? 'yes' : 'done', no = m.plainCount ? 'no' : 'not done';
      return { v, tip: shortDate(d) + ': ' + (v === 1 ? yes : v === 0 ? no : 'not logged') };
    }) });
  }
  const pts = bucketsOf(from, to, gran).map((b) => ({ v: bucketValue(m, b.days, gran).v }));
  return Charts.sparkline({ kind: isAverage(m) ? 'line' : 'cols', points: pts });
}

// ------------------------------------------------------------ main chart
/** Why a day has no value: before the metric existed, skipped on purpose, left blank, or never saved. */
function blankReason(m, day) {
  if (!firstLogged[m.key] || day < firstLogged[m.key]) return 'Not tracked yet';
  if (isSkipped(day, m)) return 'Skipped on purpose';
  return entries[day] ? 'Left blank' : 'Day not logged';
}

/** Everything the chart, the tooltip and the table need to show one metric over these buckets. */
function chartSeries(m, buckets, gran) {
  const refs = refsFor(m, gran);
  const allDays = buckets.flatMap((b) => b.days);
  let trend = gran === 'day' && buckets.length >= 10 && m.type !== 'level' ? rollingAverage(m, allDays) : null;
  if (trend && !trend.some((v) => v !== null)) trend = null;
  const overall = bucketValue(m, allDays, gran === 'day' && !isAverage(m) ? 'week' : gran);
  const dayMean = gran === 'day' ? mean(allDays.map((d) => numOf(d, m)).filter((v) => v !== undefined)) : null;

  const pts = buckets.map((b, i) => {
    const r = bucketValue(m, b.days, gran);
    const status = refStatus(r.v, refs);
    const extra = [];
    if (r.v !== null && gran === 'day') {
      if (trend && trend[i] !== null) extra.push('7-day average ' + valueText(m, trend[i], 'day'));
      if (dayMean !== null && buckets.length > 2) {
        const d = r.v - dayMean;
        extra.push(Math.abs(d) < 0.005 ? 'right at the average for this range'
          : valueText(m, Math.abs(d), 'day') + (d > 0 ? ' above' : ' below') + ' the average for this range');
      }
    }
    if (r.v !== null && r.hi !== null && gran !== 'day') extra.push('lowest ' + fmt(r.lo) + ' · highest ' + fmt(r.hi));
    if (r.v !== null && m.type === 'level' && gran !== 'day') extra.push(levelBreakdown(m, b.days.map((d) => valueOf(d, m.key))));
    if (gran !== 'day') extra.push(r.logged + ' of ' + plural(r.n, 'day') + ' logged');
    // Timeline events show as small diamonds on the charts of the categories in "eventMarkersOn" (Mood by default).
    const notes = (CONFIG.eventMarkersOn || ['mood']).includes(m.category) ? events.filter((a) => b.days.includes(a.day)) : [];
    for (const a of notes.slice(0, 3)) extra.push('◆ ' + excerpt(a.title || a.text));
    return {
      v: r.v, lo: r.lo, hi: r.hi, status, extra,
      // A week or month cut short by the range edge is still drawn, but too thin to call the "highest".
      full: r.n >= { day: 1, week: 4, month: 14 }[gran],
      mark: notes.length > 0, short: bucketShort(b, gran), long: bucketLong(b, gran),
      weekend: gran === 'day' && isWeekend(b.key), major: gran === 'day' && b.key.endsWith('-01'),
      valueStr: r.v !== null ? valueText(m, r.v, gran) : gran === 'day' ? blankReason(m, b.key) : 'Nothing logged',
      statusStr: status === 'neutral' || status === 'empty' ? '' : statusLabel(status, refs),
    };
  });
  return { m, refs, pts, trend, overall, color: colorOf(m), withData: pts.filter((p) => p.v !== null) };
}

/** Tooltip for bucket i: the date, then each charted metric's value, status and details. */
function chartTip(list, i) {
  let h = '<b>' + esc(list[0].pts[i].long) + '</b>';
  for (const s of list) {
    const p = s.pts[i];
    const sw = '<i class="tipsw" style="background:' + s.color + '"></i>';
    h += '<div class="tipser">' +
      (list.length > 1 ? '<div class="tipname">' + sw + esc(s.m.label) + '</div>' : '') +
      '<div class="tipval">' + (list.length > 1 ? '' : sw) + esc(p.valueStr) +
      (p.statusStr ? ' <span class="pill s-' + p.status + '">' + esc(p.statusStr) + '</span>' : '') + '</div>' +
      p.extra.map((x) => '<div class="tipsub">' + esc(x) + '</div>').join('') + '</div>';
  }
  return h;
}

/** One plain sentence: the average, the highest bucket, and how often the goal was met. */
function seriesSummary(s, gran, unitWord) {
  const m = s.m, parts = [];
  if (s.overall.v !== null) parts.push('Average ' + valueText(m, s.overall.v, isAverage(m) ? gran : 'week') + ' over ' + plural(s.withData.length, unitWord));
  const fullOnes = s.withData.filter((p) => p.full);
  if (fullOnes.length >= 2) {
    const best = fullOnes.reduce((a, b) => (b.v > a.v ? b : a));
    parts.push('highest: ' + best.long + ' (' + valueText(m, best.v, gran) + ')');
  }
  if (s.refs.length) {
    const hits = s.withData.filter((p) => p.status === 'good' || p.status === 'ok').length;
    const bar = isLimit(s.refs) ? 'at or under ' + s.refs[s.refs.length - 1].label.replace(/^(limit|at most) /, '')
      : s.refs.some((r) => r.cls === 'ok') ? 'at floor or above' : 'at ' + s.refs[0].label + ' or above';
    parts.push(hits + ' of ' + plural(s.withData.length, unitWord) + ' ' + bar);
  }
  return parts.join(' · ');
}

/** Draw the over-time chart. It draws itself in unless `animate` is false (a resize redraws it as it was). */
function renderChart(animate = true) {
  if (!statRange) return;
  const [from, to] = statRange;
  const m = CONFIG.metrics.find((x) => x.key === $('chart-metric').value) || CONFIG.metrics[0];
  const m2 = CONFIG.metrics.find((x) => x.key === compareKey && x !== m) || null;
  const ms = m2 ? [m, m2] : [m];
  const anyBool = ms.some((x) => x.type === 'bool');
  let gran = granChoice || granFor(from, to);
  if (gran === 'day' && anyBool) gran = 'week'; // a single yes/no is not a trend
  for (const b of document.querySelectorAll('#gran button')) {
    b.setAttribute('aria-pressed', String(b.dataset.gran === gran));
    b.disabled = b.dataset.gran === 'day' && anyBool;
    b.title = b.disabled ? 'Yes/no habits are shown per week or month' : '';
  }
  $('chart-compare').value = m2 ? m2.key : '';
  for (const card of document.querySelectorAll('.statcard')) card.setAttribute('aria-pressed', String(card.dataset.key === m.key));
  saveHash();

  const box = $('chart'), legend = $('chart-legend'), note = $('chart-summary'), tableBox = $('chart-table');
  const names = ms.map((x) => x.label).join(' or ');
  const nothing = () => {
    box.replaceChildren(el('div', { class: 'empty', text: 'Nothing logged for ' + names + ' in this range yet.' }));
    note.replaceChildren(); legend.replaceChildren(); tableBox.replaceChildren();
  };
  // Start at the first entry of the charted metric(s), not at the start of the range.
  const start = dataStart(ms, from);
  if (start === null || start > to) return nothing();
  const buckets = bucketsOf(start, to, gran);
  const list = ms.map((x) => chartSeries(x, buckets, gran));
  if (!list.some((s) => s.withData.length)) return nothing();

  const unitWord = { day: 'day', week: 'week', month: 'month' }[gran];
  const tips = buckets.map((_, i) => chartTip(list, i));
  const width = box.clientWidth || 720;
  const charts = [];
  box.replaceChildren(...list.map((s, k) => {
    const head = el('div', { class: 'serieshead' }, catDot(), el('b', { text: s.m.label }), el('span', { text: seriesSummary(s, gran, unitWord) }));
    let chart = null;
    // A level on single days is drawn by name, shortened to fit the axis: None, Low, Mod., High.
    const levelDay = s.m.type === 'level' && gran === 'day';
    const levelShort = (v) => { const n = Number.isInteger(v) ? (s.m.levels || [])[v] : null; return !n ? '' : n.length > 4 ? n.slice(0, 3) + '.' : n; };
    if (s.withData.length) {
      chart = Charts.timeSeries({
        kind: isAverage(s.m) ? 'line' : 'columns',
        points: s.pts, tips, refs: s.refs, trend: s.trend, color: s.color,
        yLabel: yLabelFor(s.m, gran),
        width, height: m2 ? 236 : 290,
        right: list.some((x) => x.refs.length) ? 78 : 18, // the same plot width in both, so the days line up
        fmt: isHM(s.m) ? fmtClock : levelDay ? levelShort : isAverage(s.m) ? fmt : fmt1,
        tickFmt: isHM(s.m) ? fmtClock : levelDay ? levelShort : null,
        min: s.m.type === 'scale' ? s.m.min : 0,
        max: s.m.type === 'scale' ? s.m.max : null,
        aria: s.m.label + ', ' + yLabelFor(s.m, gran) + ', ' + plural(s.pts.length, unitWord),
        // Stacked charts share one timeline: hovering either moves the crosshair in both.
        onHover: (i) => charts.forEach((c, j) => { if (c && j !== k) c.setActive(i); }),
        animate: animate !== false,
      });
    }
    charts.push(chart);
    return el('div', { class: 'series', style: catStyle(catOf(s.m)) }, head,
      chart || el('div', { class: 'empty', text: 'Nothing logged for ' + s.m.label + ' in this range yet.' }));
  }));

  // Under the title: where the chart starts and, when comparing, how the two relate.
  const notes = [];
  if (start > from) {
    notes.push(el('span', { text: 'Starts on ' + shortDate(start) + ', the first entry for ' + (m2 ? 'either metric' : m.label) + '.' }));
  }
  if (m2) {
    const p = pairValues(m, m2, listDays(start, to), 0), r = pearson(p.xs, p.ys);
    notes.push(el('span', null,
      p.n < MIN_PAIR_DAYS || r === null ? 'Not enough days with both logged to measure how they move together yet. '
        : 'On the same days they show ' + linkWords(r) + ' (r = ' + fmtR(r) + ', ' + plural(p.n, 'day') + '). ',
      el('button', { type: 'button', class: 'linkbtn', onclick: () => openPair(m, m2) }, 'Explain this pair')));
  }
  note.replaceChildren(...notes);

  const sw = (cls, text) => el('span', null, el('i', { class: 'sw ' + cls }), text);
  const items = [];
  const goals = list.filter((s) => s.refs.length);
  if (goals.length) {
    const refs = goals[0].refs, mixed = goals.length > 1;
    if (goals.some((s) => s.refs.some((r) => r.cls === 'good'))) items.push(sw('f-good', mixed ? '★ Goal met' : statusLabel('good', refs)));
    if (goals.some((s) => s.refs.some((r) => r.cls === 'ok'))) items.push(sw('f-ok', mixed ? '✓ Floor met' : statusLabel('ok', refs)));
    items.push(sw('f-low', mixed ? '! Goal missed' : statusLabel('low', refs)));
  }
  const trended = list.find((s) => s.trend);
  if (trended) items.push(el('span', null, el('i', { class: 'sw trend', style: 'background:' + (isAverage(trended.m) ? trended.color : 'var(--fg)') }), '7-day average'));
  if (gran !== 'day' && ms.some(isAverage)) items.push(sw('band', 'lowest–highest day'));
  if (gran === 'day') items.push(sw('weekend', 'weekend'));
  if (list.some((s) => s.pts.some((p) => p.mark))) items.push(sw('mark', 'timeline event'));
  if (gran !== 'day' && !ms.every(isAverage)) items.push(el('span', { text: 'Rates count only the days you logged.' }));
  legend.replaceChildren(...items);

  // The same numbers as a table, for reading exact values without hovering.
  const wasOpen = !!tableBox.querySelector('details[open]');
  tableBox.replaceChildren(el('details', { open: wasOpen },
    el('summary', { text: 'Show as table' }),
    el('div', { class: 'scroll' }, el('table', { class: 'log charttable' },
      el('thead', null, el('tr', null, el('th', { text: { day: 'Day', week: 'Week', month: 'Month' }[gran] }), list.map((s) => el('th', { text: s.m.label })))),
      el('tbody', null, buckets.map((_, i) => el('tr', null,
        el('td', { text: list[0].pts[i].long }),
        list.map((s) => { const p = s.pts[i]; return el('td', { class: p.v === null ? 'none' : '', text: p.valueStr + (p.statusStr ? '  ' + p.statusStr : '') }); }))).reverse())))));
}

// ------------------------------------------------------------ months at a glance
function renderMonths(from, to) {
  const box = $('months');
  const months = bucketsOf(from, to, 'month');
  if (months.length < 2) {
    box.replaceChildren(el('p', { class: 'muted', text: 'Pick a range that covers two or more months (3 months, 6 months or All time) to compare months side by side.' }));
    return;
  }
  const head = el('tr', null, el('th'), months.map((b) => el('th', { scope: 'col', text: monthShort(b.key) })));
  const rows = [];
  for (const g of groupedMetrics()) {
    rows.push(el('tr', { class: 'catrow', style: catStyle(g.cat) },
      el('th', { colspan: String(months.length + 1), scope: 'colgroup' }, catDot(), g.cat.label)));
    for (const m of g.metrics) {
      const refs = refsFor(m, 'month');
      rows.push(el('tr', null,
        el('th', { scope: 'row' }, m.short || m.label, el('span', { class: 'unit', text: unitShort(m) })),
        months.map((b) => {
          const first = firstLogged[m.key];
          if (!first || b.days[b.days.length - 1] < first) {
            return el('td', null, el('span', { class: 'mcell notyet', title: m.label + ' was not tracked yet in ' + monthName(b.key) }, '—'));
          }
          const r = bucketValue(m, b.days, 'month');
          const st = refStatus(r.v, refs);
          const icon = st === 'good' ? '★ ' : st === 'ok' ? '✓ ' : st === 'low' ? '! ' : '';
          const title = m.label + ', ' + monthName(b.key) + ': ' + (r.v === null ? 'nothing logged' : valueText(m, r.v, 'month') +
            (st !== 'neutral' ? ' · ' + statusLabel(st, refs) : '') + ' · ' + r.logged + ' of ' + plural(r.n, 'day') + ' logged');
          return el('td', null, el('button', {
            type: 'button', class: 'mcell s-' + st, title, 'aria-label': title,
            onclick: () => focusMonth(m, b),
          }, r.v === null ? '·' : icon + fmt1(r.v)));
        })));
    }
  }
  box.replaceChildren(el('table', { class: 'months' }, el('thead', null, head), el('tbody', null, rows)));
}

/** Open one month of one metric in the main chart. */
function focusMonth(m, b) {
  rangePreset = 'custom';
  granChoice = null;
  $('r-from').value = b.days[0];
  $('r-to').value = b.days[b.days.length - 1];
  $('chart-metric').value = m.key;
  renderStats();
  scrollToView($('chart-panel'));
}

// ------------------------------------------------------------ by weekday
/** A weekday average in the metric's own words: "70%" for yes/no, "7.5 h", "3 h 45 min", "6.8". */
const yesNoLike = (m) => m.type === 'bool' || m.type === 'level';
const weekdayText = (m, v) => (yesNoLike(m) ? Math.round(v * 100) + '%' : m.unit ? numText(m, v) : fmt(v));

/** Each metric's average per weekday, from its first entry on. Yes/no habits show the share of days done. */
function renderWeekdays(from, to) {
  const box = $('weekdays'), calls = $('weekday-notes');
  const rows = [], found = [];
  let most = 0;
  for (const g of groupedMetrics()) {
    const group = [];
    for (const m of g.metrics) {
      const start = dataStart([m], from);
      const byDay = WEEKDAYS.map(() => []);
      if (start !== null && start <= to) {
        for (const d of listDays(start, to)) {
          // a level counts as a day with any (alcohol: the share of days you drank)
          const v = m.type === 'level' ? (numOf(d, m) === undefined ? undefined : numOf(d, m) > 0 ? 1 : 0) : numOf(d, m);
          if (v !== undefined) byDay[weekdayIndex(d)].push(v);
        }
      }
      const all = byDay.flat();
      if (!all.length) continue;
      most = Math.max(most, ...byDay.map((a) => a.length));
      const means = byDay.map((a) => (a.length >= 2 ? mean(a) : null));
      const shown = means.filter((v) => v !== null);
      const lo = Math.min(...shown), hi = Math.max(...shown);
      group.push(el('tr', null,
        el('th', { scope: 'row' }, el('button', { type: 'button', class: 'linkbtn plain', title: 'Show ' + m.label + ' in the chart', onclick: () => chartMetric(m) }, nameOf(m))),
        means.map((v, i) => {
          const title = m.label + ' on ' + WEEKDAYS[i] + 's: ' + (v === null ? 'fewer than 2 days logged' : weekdayText(m, v) + ' on average over ' + plural(byDay[i].length, 'day'));
          // One hue, light to dark within the row: the darkest cell is that metric's highest weekday.
          const t = v === null || hi - lo < 1e-9 ? 0 : (v - lo) / (hi - lo);
          return el('td', { class: 'wdcell' + (v === null ? ' none' : ''), title,
            style: v === null ? null : 'background:color-mix(in oklab, var(--cat) ' + Math.round(6 + 38 * t) + '%, var(--surface))' },
          v === null ? '·' : weekdayText(m, v));
        })));

      // A weekday stands out when it sits well away from the metric's overall average.
      const avg = mean(all), sd = Math.sqrt(mean(all.map((v) => (v - avg) * (v - avg))));
      if (all.length < 14 || sd < 1e-9) continue;
      let best = null;
      byDay.forEach((a, i) => {
        if (a.length < 3) return;
        const z = (mean(a) - avg) / sd;
        if (Math.abs(z) >= 0.75 && (!best || Math.abs(z) > Math.abs(best.z))) best = { z, i, n: a.length, v: mean(a) };
      });
      if (best) found.push({ m, avg, cat: g.cat, ...best });
    }
    if (group.length) {
      rows.push(el('tbody', { style: catStyle(g.cat) },
        el('tr', { class: 'catrow' }, el('th', { colspan: '8', scope: 'colgroup' }, catDot(), g.cat.label)), group));
    }
  }
  if (!rows.length) {
    calls.replaceChildren();
    box.replaceChildren(el('p', { class: 'muted', text: 'Nothing logged in this range yet.' }));
    return;
  }
  found.sort((a, b) => Math.abs(b.z) - Math.abs(a.z));
  const notes = found.slice(0, 4).map((f) => {
    const word = yesNoLike(f.m) ? (f.z > 0 ? 'most common' : 'least common') : (f.z > 0 ? 'highest' : 'lowest');
    return el('li', { style: catStyle(f.cat) }, catDot(), el('span', null, el('b', { text: f.m.label }), ' has been ' + word + ' on ' + WEEKDAYS[f.i] + 's so far: ' +
      weekdayText(f.m, f.v) + ' against ' + weekdayText(f.m, f.avg) + ' overall (' + plural(f.n, WEEKDAYS[f.i]) + ').'));
  });
  calls.replaceChildren(...(notes.length ? [el('ul', { class: 'notes' }, notes)] : []),
    el('p', { class: 'hint', text: (most < 6 ? 'With only ' + plural(most, 'week') + ' of data, one unusual day can move a weekday average a lot — read these as early hints. ' : '') +
      'Darker cells are that metric\'s higher weekdays; yes/no habits show the share of days done. Click a name to chart it.' }));
  box.replaceChildren(el('table', { class: 'months weekdays' },
    el('thead', null, el('tr', null, el('th'), WEEKDAYS.map((w, i) => el('th', { scope: 'col', class: i > 4 ? 'wkend' : null, text: w.slice(0, 3) })))),
    rows));
}

// ------------------------------------------------------------ everything logged
function renderLog(from, to) {
  const days = listDays(from, to).reverse().filter((d) => entries[d]);
  const groups = groupedMetrics();
  const ms = groups.flatMap((g) => g.metrics);
  const head = el('thead', null,
    el('tr', { class: 'catrow' }, el('th', { class: 'daycol' }),
      groups.map((g) => el('th', { scope: 'colgroup', colspan: String(g.metrics.length), style: catStyle(g.cat) }, catDot(), g.cat.label))),
    el('tr', null, el('th', { class: 'daycol', text: 'Day' }), ms.map((m) => el('th', { text: m.short || m.label }))));
  const body = el('tbody');
  if (!days.length) {
    body.append(el('tr', null, el('td', { colspan: String(ms.length + 1), class: 'none', text: 'Nothing logged in this range yet.' })));
  }
  for (const d of days) {
    body.append(el('tr', { class: 'row', title: 'Edit ' + longDate(d), onclick: () => { showView('today'); goDay(d); } },
      el('td', { class: 'daycol', text: weekdayShort(d) + ' ' + shortDate(d) }),
      ms.map((m) => {
        const v = valueOf(d, m.key);
        if (m.type === 'bool') return el('td', { class: v ? 'yes' : 'none', text: v ? '✓' : '–' });
        if (m.type === 'level') return el('td', { class: !isSet(v) ? 'none' : isYes(m, v) ? 'yes' : 'none', text: !isSet(v) ? '·' : isYes(m, v) ? levelName(m, v) : '–' });
        return el('td', { class: isSet(v) ? '' : 'none', text: !isSet(v) ? '·' : isHM(m) ? fmtClock(v) : String(v) });
      })));
  }
  $('log').replaceChildren(head, body);
}

// ------------------------------------------------------------ setup
export function initStats(at) {
  const metricOptions = () => groupedMetrics().map((g) =>
    el('optgroup', { label: g.cat.label }, g.metrics.map((m) => el('option', { value: m.key, text: m.label }))));
  $('chart-metric').replaceChildren(...metricOptions());
  $('chart-compare').replaceChildren(el('option', { value: '', text: 'Compare with…' }), ...metricOptions());

  const isDay = (v) => /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(v || '');
  if (at.range && [...document.querySelectorAll('#presets button')].some((b) => b.dataset.range === at.range)) rangePreset = at.range;
  else if (isDay(at.from) && isDay(at.to)) { rangePreset = 'custom'; $('r-from').value = at.from; $('r-to').value = at.to; }
  if (isMetric(at.metric)) $('chart-metric').value = at.metric;
  if (isMetric(at.compare)) compareKey = at.compare;

  for (const b of document.querySelectorAll('#presets button')) b.addEventListener('click', () => { rangePreset = b.dataset.range; granChoice = null; renderStats(); });
  for (const id of ['r-from', 'r-to']) $(id).addEventListener('change', () => { rangePreset = 'custom'; granChoice = null; renderStats(); });
  $('chart-metric').addEventListener('change', () => renderChart());
  $('chart-compare').addEventListener('change', (e) => { compareKey = e.target.value; renderChart(); });
  for (const b of document.querySelectorAll('#gran button')) b.addEventListener('click', () => { granChoice = b.dataset.gran; renderChart(); });
  // The main chart is drawn at its real pixel width, so redraw it when the window changes size.
  let resizeTimer = null, lastWidth = window.innerWidth;
  window.addEventListener('resize', () => {
    if (window.innerWidth === lastWidth) return; // phones fire resize when the address bar slides away
    lastWidth = window.innerWidth;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => { if (!$('view-stats').hidden) renderChart(false); }, 150);
  });
}

/** Range and charted metrics for the address. */
export function statsHashParts() {
  const parts = [];
  if (rangePreset !== 'custom') parts.push('range=' + rangePreset);
  else if (statRange) parts.push('from=' + statRange[0], 'to=' + statRange[1]);
  if ($('chart-metric').value) parts.push('metric=' + $('chart-metric').value);
  if (compareKey) parts.push('compare=' + compareKey);
  return parts;
}
