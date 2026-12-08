/* Stats: how metrics move together — the findings, the grid and one pair explained. */
import { $, el, esc, fmt, isWeekend, listDays, mean, numText, plural, scrollToView } from './util.js';
import { catDot, catStyle, groupedMetrics, isMetric, nameOf } from './data.js';
import { CONF_LABEL, MIN_PAIR_DAYS, confidenceOf, directionText, fisherCI, fmtR, headline, linkWords, medianSplit, pairFacts, pairValues, partial, pearson, slopeOf, strength, sureText } from './correlate.js';
import { bindTips } from './charts/tip';
import { niceStep } from './charts/timeSeriesPlan';
import { currentRange } from './stats/place';
import { saveHash } from './nav';

const MONO = 'class="num"'; // numbers in charts use the style's number font (see .num in style.css)

let corrPair = null; // [keyA, keyB] picked in the correlation grid
let corrLag = 0;     // 0 = same day, 1 = each metric against another one the next day
const byStrength = (x, y) => Math.abs(y.r) - Math.abs(x.r);

// ------------------------------------------------------------ correlations: the grid and what stands out
const corrFill = (r, faded) => 'color-mix(in oklab, var(--' + (r < 0 ? 'neg' : 'pos') + ') ' + Math.round(Math.abs(r) * (faded ? 20 : 55)) + '%, var(--surface))';

/** Jump to one pair's explanation from elsewhere on the page (the compare chart). */
export function openPair(a, b) {
  corrLag = 0;
  corrPair = [a.key, b.key];
  renderCorrelations(...currentRange());
  scrollToView($('corr-detail'));
}

export function renderCorrelations(from, to) {
  const days = listDays(from, to);
  const groups = groupedMetrics();
  const ms = groups.flatMap((g) => g.metrics); // ordered by category so related metrics sit together
  const catFor = new Map();
  for (const g of groups) for (const m of g.metrics) catFor.set(m.key, g.cat);
  const lag = corrLag;
  for (const b of document.querySelectorAll('#corr-lag button')) b.setAttribute('aria-pressed', String(Number(b.dataset.lag) === lag));
  const cells = new Map(); // 'keyA|keyB' -> { a, b, n, r, ok, conf }; with a lag, a is today and b is the next day
  for (let i = lag ? 0 : 1; i < ms.length; i++) {
    for (let j = 0; j < (lag ? ms.length : i); j++) {
      const p = pairValues(ms[j], ms[i], days, lag);
      const r = pearson(p.xs, p.ys);
      const ok = p.n >= MIN_PAIR_DAYS && r !== null;
      cells.set(ms[j].key + '|' + ms[i].key, { a: ms[j], b: ms[i], n: p.n, r, ok, conf: ok ? confidenceOf(r, p.n) : null });
    }
  }
  const real = [...cells.values()].filter((c) => c.ok && c.a !== c.b);

  // The pair you clicked stays selected across range changes; otherwise show the clearest one.
  let sel = corrPair && (cells.get(corrPair.join('|')) || cells.get(corrPair.slice().reverse().join('|')));
  if (!sel) sel = real.filter((c) => c.conf !== 'chance').sort(byStrength)[0] || real.slice().sort(byStrength)[0] || null;
  const pick = (c, scroll) => {
    corrPair = [c.a.key, c.b.key];
    renderCorrelations(from, to);
    if (scroll) scrollToView($('corr-detail'), 'nearest');
  };

  renderFindings(real, days, lag, sel, pick);

  const cellTitle = (c) => nameOf(c.a) + (lag ? ' → next day ' : ' × ') + nameOf(c.b) + ': ' +
    (c.n < MIN_PAIR_DAYS ? 'only ' + plural(c.n, 'day') + ' with both logged'
      : c.r === null ? 'one of them never changed in this range'
        : 'r = ' + fmtR(c.r) + ' (' + linkWords(c.r) + '), ' + plural(c.n, 'day') + ' — ' + CONF_LABEL[c.conf].toLowerCase());

  // Category names above the columns, each spanning its own metrics.
  const cols = lag ? ms : ms.slice(0, -1), spans = [];
  for (const m of cols) {
    const c = catFor.get(m.key), last = spans[spans.length - 1];
    if (last && last.c === c) last.n++; else spans.push({ c, n: 1 });
  }
  const catRow = el('tr', { class: 'catrow' }, el('th'),
    spans.map((sp) => el('th', { scope: 'colgroup', colspan: String(sp.n), style: catStyle(sp.c) }, catDot(), sp.c.label)));
  const head = el('tr', null, el('th'), cols.map((m) => el('th', { scope: 'col', text: nameOf(m) })));
  const rows = (lag ? ms : ms.slice(1)).map((mb) => el('tr', null,
    el('th', { scope: 'row', style: catStyle(catFor.get(mb.key)) }, nameOf(mb), ' ', catDot()),
    cols.map((ma) => {
      const c = cells.get(ma.key + '|' + mb.key);
      if (!c) return el('td'); // on the same day, the upper triangle would repeat the same pairs
      const title = cellTitle(c);
      const unsure = c.ok && c.conf === 'chance';
      return el('td', null, el('button', {
        type: 'button', class: 'corrcell' + (c.ok ? '' : ' thin') + (unsure ? ' unsure' : ''), title, 'aria-label': title,
        style: c.ok ? 'background:' + corrFill(c.r, unsure) : null, 'aria-pressed': String(c === sel),
        onclick: () => pick(c, false),
      }, c.ok ? [el('span', { class: 'r', text: fmtR(c.r) }), el('span', { class: 'w', text: strength(c.r) === 'no' ? 'none' : strength(c.r) })] : '·'));
    })));

  $('corr-matrix').replaceChildren(
    el('table', { class: 'corr' }, el('thead', null, catRow, head), el('tbody', null, rows)),
    el('div', { class: 'corrlegend' },
      el('span', { text: '−1 move opposite' }), el('i', { class: 'corrscale' }), el('span', { text: 'move together +1' }),
      el('span', { class: 'sep', text: 'Faded = could easily be chance' }),
      el('span', { class: 'sep', text: '· = fewer than ' + MIN_PAIR_DAYS + ' days with both logged' }),
      lag ? el('span', { class: 'sep', text: 'Columns are one day, rows are the day after' }) : null));
  $('corr-detail').replaceChildren(...pairDetail(sel, days));
}

/** The handful of links worth reading first, in plain words, split by direction. */
function renderFindings(real, days, lag, sel, pick) {
  const box = $('corr-findings');
  if (!real.length) { box.replaceChildren(); return; }
  let found = real.filter((c) => c.conf !== 'chance' && strength(c.r) !== 'no').sort(byStrength);
  const nothingClear = !found.length;
  if (nothingClear) found = real.slice().sort(byStrength).slice(0, 3);
  // Metrics in the same category (two mood ratings) are expected to be related; keep them from filling the list.
  const top = [];
  let same = 0;
  for (const c of found) {
    const expected = c.a.category === c.b.category;
    if (expected && same >= 2) continue;
    if (expected) same++;
    top.push(c);
    if (top.length === 6) break;
  }

  const item = (c) => {
    const f = pairFacts(c.a, c.b, days, lag);
    return el('button', { type: 'button', class: 'finding', 'aria-pressed': String(c === sel), onclick: () => pick(c, true) },
      el('span', { class: 'ftitle' }, nameOf(c.a) + (lag ? ' → ' : ' & ') + nameOf(c.b) + (lag ? ' next day' : ''),
        el('span', { class: 'pill s-neutral', text: strength(c.r) }),
        el('span', { class: 'pill conf-' + c.conf, text: CONF_LABEL[c.conf] }),
        c.a.category === c.b.category ? el('span', { class: 'pill s-empty', text: 'same category' }) : null),
      el('span', { class: 'ftext', text: headline(f) }),
      el('span', { class: 'fmeta', text: 'r = ' + fmtR(c.r) + ' · ' + plural(c.n, 'day') }));
  };
  const group = (title, cls, list) => (list.length ? el('div', { class: 'fgroup ' + cls },
    el('h3', null, el('i', { class: 'fdir', 'aria-hidden': 'true' }), title), list.map(item)) : null);

  box.replaceChildren(...[
    nothingClear ? el('p', { class: 'muted', text: 'Nothing stands out clearly yet. These are the strongest links so far, and each of them could still be chance.' }) : null,
    el('div', { class: 'findings' },
      group('Tend to move together', 'pos', top.filter((c) => c.r > 0)),
      group('Tend to move in opposite directions', 'neg', top.filter((c) => c.r < 0))),
    el('p', { class: 'hint', text: plural(real.length, 'pair') + ' were compared. With that many, around ' + Math.max(1, Math.round(real.length * 0.05)) +
      ' would look like a pattern by pure chance, so a single result is a hint to watch, not a conclusion. ' +
      'None of these show that one thing causes the other.' })].filter(Boolean));
}

/** −1 … +1 bar with the measured r and the range the true value could plausibly lie in. */
function gauge(r, ci) {
  const at = (v) => (((v + 1) / 2) * 100).toFixed(1) + '%';
  return el('div', { class: 'gauge', role: 'img', 'aria-label': 'r = ' + fmtR(r) + (ci ? ', plausible range ' + fmtR(ci[0]) + ' to ' + fmtR(ci[1]) : '') },
    el('div', { class: 'gtrack' },
      ci ? el('i', { class: 'gci', style: 'left:' + at(ci[0]) + ';width:' + (((ci[1] - ci[0]) / 2) * 100).toFixed(1) + '%' }) : null,
      el('i', { class: 'gzero' }),
      el('i', { class: 'gmark', style: 'left:' + at(r) })),
    el('div', { class: 'glabels' }, el('span', { text: '−1 opposite' }), el('span', { text: '0 no link' }), el('span', { text: 'together +1' })),
    el('div', { class: 'gkey' }, el('span', null, el('i', { class: 'gmark' }), 'measured'), ci ? el('span', null, el('i', { class: 'gci' }), 'plausible range for the true value') : null));
}

/** Possible readings of a link, never stated as fact, plus what the trend and weekend checks found. */
function meaningList(f, conf) {
  const { xs, ys, n, r, lag, ds, ts } = f;
  const A = f.first.label, B = f.second.label;
  if (strength(r) === 'no' || conf === 'chance') {
    return [el('li', { text: 'Nothing reliable shows up here yet. That is not proof that ' + A + ' and ' + B + ' are unrelated, only that ' + plural(n, 'day') + ' cannot show a link.' }),
      el('li', { text: 'If you expected one, keep logging and look again in a few weeks.' })];
  }
  const items = lag ? [
    A + ' came first, which fits ' + A + ' affecting ' + B + ' the day after. The order alone does not prove it.',
    'Both may follow something that lasted several days: a stressful week, a trip, being ill.',
  ] : [
    A + ' may affect ' + B + '.',
    B + ' may affect ' + A + '.',
    'Something else may drive both: a busy or stressful week, weekends, being ill, travel, the weather.',
  ];
  items.push('It may be coincidence. ' + plural(n, 'day') + ' is a small sample.');
  const out = items.map((text) => el('li', { text }));

  // Check 1: did both simply drift over the weeks?
  const rxt = pearson(xs, ts), ryt = pearson(ys, ts);
  if (rxt !== null && ryt !== null && Math.abs(rxt) >= 0.4 && Math.abs(ryt) >= 0.4) {
    const rp = partial(r, rxt, ryt);
    if (rp !== null) {
      out.push(el('li', { class: 'check', text: 'Checked: both drifted over this period. Allowing for that drift, the link is ' + fmtR(rp) + ' (' + linkWords(rp) + ') instead of ' + fmtR(r) + '.' }));
    }
  }
  // Check 2: is it just weekends against weekdays?
  const w = ds.map((d) => (isWeekend(d) ? 1 : 0));
  const rxw = pearson(xs, w), ryw = pearson(ys, w);
  if (rxw !== null && ryw !== null && n >= 14) {
    const rp = partial(r, rxw, ryw);
    if (rp !== null) {
      out.push(el('li', { class: 'check', text: Math.abs(rp) < Math.abs(r) / 2
        ? 'Checked: much of this follows weekends against weekdays, where both differ. Looking within each, the link drops to ' + fmtR(rp) + '.'
        : 'Checked: weekends do not explain it. Allowing for weekday against weekend, the link is still ' + fmtR(rp) + '.' }));
    }
  }
  return out;
}

function pairDetail(c, days) {
  if (!c) {
    return [el('p', { class: 'muted', text: 'Correlations need at least ' + MIN_PAIR_DAYS + ' days where both metrics are logged. ' +
      'Keep logging, or pick a longer range such as "All time".' })];
  }
  const f = pairFacts(c.a, c.b, days, corrLag);
  const { a, b, xs, ys, n, r } = f;
  const out = [];

  if (n < MIN_PAIR_DAYS || r === null) {
    out.push(el('h3', { text: a.label + ' × ' + b.label }));
    const still = n >= MIN_PAIR_DAYS && new Set(xs).size === 1 ? a : b;
    out.push(el('p', { text: n < MIN_PAIR_DAYS
      ? 'Only ' + plural(n, 'day') + ' with both logged in this range. At least ' + MIN_PAIR_DAYS + ' are needed before this means anything.'
      : still.label + ' was the same on every one of these days, so there is nothing to compare yet.' }));
  } else {
    const ci = fisherCI(r, n), conf = confidenceOf(r, n);
    out.push(el('div', { class: 'pairhead' }, el('h3', { text: a.label + ' × ' + b.label }),
      el('span', { class: 'pill s-neutral', text: strength(r) === 'no' ? 'no clear link' : strength(r) + (r > 0 ? ' positive' : ' negative') }),
      el('span', { class: 'pill conf-' + conf, text: CONF_LABEL[conf] })));
    out.push(el('p', { class: 'lead', text: headline(f) }));
    out.push(gauge(r, ci));
    let size = directionText(f) + ' r = ' + fmtR(r) + ', where 0 means no link and ±1 means perfectly in step.';
    if (a.type !== 'bool' && b.type !== 'bool' && strength(r) !== 'no') {
      const slope = slopeOf(xs, ys), one = a.unit ? '1 ' + a.unit : a.type === 'scale' ? '1 point' : '1';
      size += ' On average, ' + one + ' more ' + a.label + ' went along with ' + numText(b, Math.abs(slope)) + (slope > 0 ? ' more ' : ' less ') + b.label + '.';
    }
    out.push(el('p', { text: size }));
    out.push(el('h4', { text: 'How sure is this?' }));
    out.push(el('p', { text: sureText(f, ci, conf) }));
  }

  if (n) {
    if (a.type === 'bool' && b.type === 'bool') out.push(twoByTwo(a, b, xs, ys));
    else if (a.type === 'bool') {
      out.push(el('p', { class: 'muted', text: groupSentence(a, b, xs, ys) }));
      out.push(bindTips(el('div', { class: 'chartbox' }, svgNode(stripSvg(a, b, xs, ys, f.color)))));
    } else {
      out.push(bindTips(el('div', { class: 'chartbox' }, svgNode(scatterSvg(a, b, xs, ys, r, f.color)))));
    }
  }
  const dots = n && !(a.type === 'bool' && b.type === 'bool');
  if (dots) out.push(el('p', { class: 'hint', text: 'Each dot is a day; a bigger dot is several days with the same values.' }));

  if (n >= MIN_PAIR_DAYS && r !== null) {
    out.push(el('h4', { text: 'What it could mean' }));
    out.push(el('ul', { class: 'notes plain' }, meaningList(f, confidenceOf(r, n))));
  }
  out.push(el('p', { class: 'hint caution', text: 'Correlation is not causation. This describes how two things moved together in your log' +
    (n ? ' over ' + plural(n, 'day') : '') + '. It cannot show that one caused the other.' }));
  return out;
}

function svgNode(markup) { const box = el('div'); box.innerHTML = markup; return box.firstChild; }

/** "Days with Gym ✓: Happiness averages 7.6 (12 days). Days without: 6.9 (6 days)." */
function groupSentence(g, v, gs, vs) {
  const yes = vs.filter((_, i) => gs[i] === 1), no = vs.filter((_, i) => gs[i] === 0);
  const part = (arr) => (arr.length ? numText(v, mean(arr)) + ' (' + plural(arr.length, 'day') + ')' : 'no days');
  const gap = yes.length && no.length ? ' A difference of ' + numText(v, Math.abs(mean(yes) - mean(no))) + '.' : '';
  return 'Days with ' + g.label + ' ✓: ' + v.label + ' averages ' + part(yes) + '. Days without: ' + part(no) + '.' + gap;
}

function twoByTwo(a, b, xs, ys) {
  const count = (x, y) => xs.filter((v, i) => v === x && ys[i] === y).length;
  const row = (x, label) => {
    const yes = count(x, 1), all = yes + count(x, 0);
    return el('tr', null, el('th', { scope: 'row', text: label }), el('td', { text: String(yes) }), el('td', { text: String(all - yes) }),
      el('td', { class: 'pct', text: all ? Math.round((yes / all) * 100) + '%' : '–' }));
  };
  return el('div', { class: 'scroll' }, el('table', { class: 'twobytwo' },
    el('thead', null, el('tr', null, el('th'), el('th', { scope: 'col', text: nameOf(b) + ' ✓' }), el('th', { scope: 'col', text: 'No ' + nameOf(b) }),
      el('th', { scope: 'col', text: '% with ' + nameOf(b) }))),
    el('tbody', null, row(1, nameOf(a) + ' ✓'), row(0, 'No ' + nameOf(a)))));
}

/** Axis range and ticks: a scale's full min–max, otherwise rounded around the data. */
function axisFor(m, vals) {
  const isScale = m.type === 'scale';
  let lo = isScale ? m.min : Math.min(...vals), hi = isScale ? m.max : Math.max(...vals);
  const step = niceStep(Math.max(hi - lo, 1) / 5);
  if (!isScale) { lo = Math.floor(lo / step) * step; hi = Math.ceil(hi / step) * step; if (hi === lo) hi = lo + step; }
  const ticks = [];
  for (let k = Math.ceil(lo / step - 1e-9); k * step <= hi + 1e-9; k++) ticks.push(k * step);
  return { lo, hi, ticks };
}

/** Same-value days share one dot, drawn bigger. */
function groupPoints(xs, ys) {
  const map = new Map();
  xs.forEach((x, i) => { const k = x + '|' + ys[i]; const p = map.get(k) || { x, y: ys[i], n: 0 }; p.n++; map.set(k, p); });
  return [...map.values()];
}

const axisTitle = (m) => esc(m.label + (m.unit ? ' (' + m.unit + ')' : ''));

function dot(cx, cy, n, tip, color) {
  const rad = Math.min(10, 4 + 2 * Math.sqrt(n - 1));
  return '<g data-tip="' + esc(tip) + '">' +
    '<circle cx="' + cx + '" cy="' + cy + '" r="' + Math.max(12, rad + 4) + '" fill="transparent"/>' +
    '<circle cx="' + cx + '" cy="' + cy + '" r="' + rad + '" fill="' + (color || 'var(--accent)') + '" stroke="var(--surface)" stroke-width="2"/></g>';
}

function scatterSvg(a, b, xs, ys, r, color) {
  const W = 560, H = 310, L = 44, R = 16, T = 26, B = 46;
  const ax = axisFor(a, xs), ay = axisFor(b, ys);
  const px = (v) => L + ((v - ax.lo) / (ax.hi - ax.lo)) * (W - L - R);
  const py = (v) => T + (1 - (v - ay.lo) / (ay.hi - ay.lo)) * (H - T - B);
  let s = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(b.label + ' against ' + a.label + ', one dot per day') + '">';
  for (const t of ay.ticks) {
    s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + py(t) + '" y2="' + py(t) + '" stroke="var(--line)"/>';
    s += '<text x="' + (L - 8) + '" y="' + (py(t) + 4) + '" text-anchor="end" font-size="11" ' + MONO + ' fill="var(--muted)">' + fmt(t) + '</text>';
  }
  for (const t of ax.ticks) {
    s += '<text x="' + px(t) + '" y="' + (H - B + 18) + '" text-anchor="middle" font-size="11" ' + MONO + ' fill="var(--muted)">' + fmt(t) + '</text>';
  }
  s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + (H - B) + '" y2="' + (H - B) + '" stroke="var(--muted)"/>';
  s += '<text x="' + (W - R) + '" y="' + (H - 6) + '" text-anchor="end" font-size="12" fill="var(--muted)">' + axisTitle(a) + ' →</text>';
  s += '<text x="' + L + '" y="14" font-size="12" fill="var(--muted)">↑ ' + axisTitle(b) + '</text>';

  // Least-squares trend line over the logged x range, only when there is some link to show.
  if (r !== null && Math.abs(r) >= 0.1) {
    const mx = mean(xs), my = mean(ys), slope = slopeOf(xs, ys), at = (x) => Math.max(ay.lo, Math.min(ay.hi, my + slope * (x - mx)));
    const x0 = Math.min(...xs), x1 = Math.max(...xs);
    s += '<line x1="' + px(x0) + '" x2="' + px(x1) + '" y1="' + py(at(x0)) + '" y2="' + py(at(x1)) + '" stroke="var(--muted)" stroke-width="1.5" stroke-dasharray="5 4"/>';
  }

  const split = medianSplit(a, xs, ys);
  if (split.hi.length && split.lo.length) {
    s += '<line x1="' + px(split.med) + '" x2="' + px(split.med) + '" y1="' + T + '" y2="' + (H - B) + '" stroke="var(--muted)" stroke-width="1" opacity=".6"/>';
    s += '<text x="' + (px(split.med) + 5) + '" y="' + (T + 11) + '" font-size="11" fill="var(--muted)">higher ' + esc(nameOf(a)) + ' →</text>';
  }

  for (const p of groupPoints(xs, ys)) {
    s += dot(px(p.x), py(p.y), p.n, nameOf(a) + ' ' + fmt(p.x) + ' · ' + nameOf(b) + ' ' + fmt(p.y) + ' — ' + plural(p.n, 'day'), color);
  }
  return s + '</svg>';
}

/** Yes/no × number: one row of dots per answer, with each row's average marked. */
function stripSvg(g, v, gs, vs, color) {
  const W = 560, H = 190, L = 92, R = 16, T = 18, B = 46;
  const ax = axisFor(v, vs);
  const px = (x) => L + ((x - ax.lo) / (ax.hi - ax.lo)) * (W - L - R);
  const rowY = { 1: T + 30, 0: T + 96 };
  let s = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(v.label + ' on days with and without ' + g.label) + '">';
  for (const t of ax.ticks) {
    s += '<line x1="' + px(t) + '" x2="' + px(t) + '" y1="' + T + '" y2="' + (H - B) + '" stroke="var(--line)"/>';
    s += '<text x="' + px(t) + '" y="' + (H - B + 18) + '" text-anchor="middle" font-size="11" ' + MONO + ' fill="var(--muted)">' + fmt(t) + '</text>';
  }
  s += '<text x="' + (W - R) + '" y="' + (H - 6) + '" text-anchor="end" font-size="12" fill="var(--muted)">' + axisTitle(v) + ' →</text>';
  for (const yes of [1, 0]) {
    const y = rowY[yes], vals = vs.filter((_, i) => gs[i] === yes);
    s += '<text x="' + (L - 14) + '" y="' + (y + 4) + '" text-anchor="end" font-size="12.5" fill="var(--fg)">' + esc(nameOf(g) + (yes ? ': yes' : ': no')) + '</text>';
    if (!vals.length) continue;
    for (const p of groupPoints(vals, vals.map(() => y))) {
      s += dot(px(p.x), y, p.n, nameOf(v) + ' ' + fmt(p.x) + ' — ' + plural(p.n, 'day'), color);
    }
    const avg = mean(vals);
    s += '<line x1="' + px(avg) + '" x2="' + px(avg) + '" y1="' + (y - 18) + '" y2="' + (y + 18) + '" stroke="var(--fg)" stroke-width="2"/>';
    s += '<text x="' + px(avg) + '" y="' + (y - 22) + '" text-anchor="middle" font-size="11" ' + MONO + ' fill="var(--fg)">avg ' + fmt(avg) + '</text>';
  }
  return s + '</svg>';
}

// ------------------------------------------------------------ setup
/** Pick up the selected pair and lag from the address. */
export function initCorr(at) {
  corrPair = null;
  corrLag = 0;
  if (at.pair && at.pair.split(',').length === 2 && at.pair.split(',').every(isMetric)) corrPair = at.pair.split(',');
  if (at.lag === '1') corrLag = 1;
}

/** Wire the Same day / Next day buttons, once the panel's markup is on the page (twice is harmless). */
export function bindCorr() {
  for (const b of document.querySelectorAll('#corr-lag button')) b.onclick = () => { corrLag = Number(b.dataset.lag); renderCorrelations(...currentRange()); saveHash(); };
}

/** Selected pair and lag for the address. */
export const corrHashParts = () => (corrPair ? ['pair=' + corrPair.join(',')] : []).concat(corrLag ? ['lag=1'] : []);
