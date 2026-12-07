/* SVG chart builders and the shared tooltip. */
import { esc, fmt } from './util.js';
import { goalNum } from './stats.js';

export const MONO = 'class="num"'; // numbers in charts use the style's number font (see .num in style.css)
const FILL = { good: 'var(--good-mark)', ok: 'var(--ok-mark)', low: 'var(--low-mark)' };
const tick = fmt; // "2.5", "10,000"

export function niceStep(raw) {
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const f = raw / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p;
}

// ------------------------------------------------------------ tooltip
// One floating box for every chart. Hover (mouse) or tap (touch) a mark to show it.
let tipNode = null, onHide = null;

function tipEl() {
  if (!tipNode) {
    tipNode = document.createElement('div');
    tipNode.className = 'tip';
    tipNode.setAttribute('role', 'tooltip');
    tipNode.hidden = true;
    document.body.append(tipNode);
  }
  return tipNode;
}

function showTip(html, x, y) {
  const t = tipEl();
  t.innerHTML = html;
  t.hidden = false;
  const w = t.offsetWidth, h = t.offsetHeight;
  t.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, x + 14)) + 'px';
  t.style.top = (y - h - 14 >= 8 ? y - h - 14 : y + 18) + 'px';
}

function hideTip() {
  if (tipNode) tipNode.hidden = true;
  if (onHide) { onHide(); onHide = null; }
}

/** Hide the tooltip on a tap elsewhere or a scroll. Called once at start, not on import, so importing touches nothing. */
export function initTips() {
  document.addEventListener('pointerdown', (e) => { if (!e.target.closest('[data-tips]')) hideTip(); });
  window.addEventListener('scroll', hideTip, { passive: true, capture: true });
}

/**
 * Show tooltips for marks inside `box`. A mark with data-i="n" shows opts.tips[n] (HTML) and calls
 * opts.onIndex(n); a mark with data-tip="text" shows that text.
 */
export function bindTips(box, opts) {
  opts = opts || {};
  box.setAttribute('data-tips', '');
  const handle = (e) => {
    const t = e.target.closest('[data-i],[data-tip]');
    if (!t || !box.contains(t)) { hideTip(); return; }
    if (t.hasAttribute('data-i')) {
      const i = Number(t.getAttribute('data-i'));
      if (opts.onIndex) { opts.onIndex(i); onHide = opts.onLeave || null; }
      showTip(opts.tips[i], e.clientX, e.clientY);
    } else {
      showTip(esc(t.getAttribute('data-tip')), e.clientX, e.clientY);
    }
  };
  box.addEventListener('pointermove', handle);
  box.addEventListener('pointerdown', handle);
  box.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') hideTip(); });
  return box;
}

// ------------------------------------------------------------ time series
let chartId = 0;

/**
 * Columns or a line over time, drawn at the real pixel width so text stays readable on a phone.
 * o.points: [{ v, lo, hi, status, short, mark, weekend, major }] — v null means nothing logged in
 *           that bucket; mark draws a small diamond along the base; weekend shades the bucket;
 *           major (the first bucket of a month) always gets its x label.
 * o.tips:   HTML for each point's tooltip.
 * o.refs:   [{ v, cls: 'ok' | 'good', label }] — floor / target / limit lines.
 * o.trend:  [number | null] per point — a smoothed line (7-day average) drawn over the marks.
 * o.color:  the series colour; marks with a goal status use the status colour instead.
 * o.right:  width kept free on the right, so stacked charts can share one plot width.
 * o.onHover(i | null): called as the pointer or keyboard moves, so a second chart can follow.
 * o.animate: draw the lines and grow the columns in (when the metric or range changed, not on a resize).
 * The returned box has setActive(i | null) to show the crosshair from outside.
 */
export function timeSeries(o) {
  const pts = o.points, n = pts.length, refs = o.refs || [], trend = o.trend || null, tips = o.tips || [];
  const color = o.color || 'var(--accent)';
  const fillFor = (status) => FILL[status] || color;
  const cols = o.kind === 'columns';
  const L = 48, R = o.right || (refs.length ? 78 : 18), T = 30, B = 32, H = o.height || 290;
  const W = Math.max(o.width || 640, n * (cols ? 22 : 18) + L + R);
  const pw = W - L - R, ph = H - T - B, bw = pw / n;

  const data = [];
  for (const p of pts) if (p.v !== null) data.push(p.v, p.lo !== null ? p.lo : p.v, p.hi !== null ? p.hi : p.v);
  if (trend) for (const v of trend) if (v !== null) data.push(v);
  const refVals = refs.map((r) => r.v);
  let lo, hi, step;
  if (cols) {
    step = niceStep(Math.max(1, ...data, ...refVals) / 5);
    lo = 0;
    hi = Math.ceil((Math.max(1, ...data, ...refVals) * 1.08) / step) * step;
  } else {
    const all = data.concat(refVals);
    const a = Math.min(...all), b = Math.max(...all);
    step = niceStep(Math.max(b - a, 1) / 5);
    lo = Math.floor(a / step) * step;
    hi = Math.ceil(b / step) * step;
    if (lo === a) lo -= step; // breathing room so no dot sits on the frame
    if (hi === b) hi += step;
    if (o.min !== null && o.min !== undefined) lo = Math.max(lo, o.min);
    if (o.max !== null && o.max !== undefined) hi = Math.min(hi, o.max);
    if (hi <= lo) hi = lo + step;
  }
  const y = (v) => T + ph - ((v - lo) / (hi - lo)) * ph;
  const cx = (i) => L + i * bw + bw / 2;
  const f = o.fmt || tick, tf = o.tickFmt || tick;
  const id = 'ts' + (++chartId);

  let s = '<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(o.aria || '') + '">';
  s += '<defs><linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1">' +
    '<stop offset="0" stop-color="' + color + '" stop-opacity=".22"/><stop offset="1" stop-color="' + color + '" stop-opacity="0"/></linearGradient></defs>';

  // Weekends as faint bands, so a weekly rhythm is visible at a glance.
  pts.forEach((p, i) => {
    if (p.weekend) s += '<rect x="' + (L + i * bw) + '" y="' + T + '" width="' + bw + '" height="' + ph + '" fill="var(--fg)" opacity=".045"/>';
  });

  s += '<text x="2" y="13" font-size="12" fill="var(--muted)">' + esc(o.yLabel || '') + '</text>';
  for (let k = Math.round(lo / step); k * step <= hi + 1e-9; k++) {
    const gy = y(k * step);
    s += '<line x1="' + L + '" x2="' + (L + pw) + '" y1="' + gy + '" y2="' + gy + '" stroke="var(--line)"/>';
    s += '<text x="' + (L - 8) + '" y="' + (gy + 4) + '" text-anchor="end" font-size="11" ' + MONO + ' fill="var(--muted)">' + esc(tf(k * step)) + '</text>';
  }

  // Direct labels only where they earn their place: the latest value and the extremes.
  const withV = [];
  pts.forEach((p, i) => { if (p.v !== null) withV.push(i); });
  const last = withV.length ? withV[withV.length - 1] : -1;
  const labelled = last >= 0 ? [last] : [];
  if (withV.length > 2) {
    const top = withV.reduce((a, b) => (pts[b].v > pts[a].v ? b : a));
    const bottom = withV.reduce((a, b) => (pts[b].v < pts[a].v ? b : a));
    for (const i of cols ? [top] : [top, bottom]) {
      if (pts[i].v !== pts[last].v && labelled.every((j) => Math.abs(cx(i) - cx(j)) >= 40)) labelled.push(i);
    }
  }
  const valueLabel = (i, v, top) => (labelled.includes(i)
    ? '<text x="' + Math.max(L + 14, Math.min(L + pw - 14, cx(i))) + '" y="' + (top - 8) + '" text-anchor="middle" font-size="11" ' + MONO +
      ' fill="var(--fg)" stroke="var(--surface)" stroke-width="3" paint-order="stroke">' + esc(f(v)) + '</text>'
    : '');

  // A smooth path through the trend values; gaps (too few days logged) break it.
  let trendPath = '', trendArea = '';
  if (trend) {
    let prev = -2, first = -1, lastT = -1;
    trend.forEach((v, i) => {
      if (v === null) return;
      trendPath += (prev === i - 1 ? 'L' : 'M') + cx(i) + ',' + y(v);
      trendArea += (first < 0 ? 'M' : 'L') + cx(i) + ',' + y(v);
      if (first < 0) first = i;
      prev = lastT = i;
    });
    if (first >= 0) trendArea += 'L' + cx(lastT) + ',' + (T + ph) + 'L' + cx(first) + ',' + (T + ph) + 'Z';
  }

  let labels = '';
  if (cols) {
    const w = Math.max(2, Math.min(46, bw * 0.68, bw - 2));
    const y0 = y(0);
    pts.forEach((p, i) => {
      const x = cx(i) - w / 2;
      if (p.v === null) { s += '<circle cx="' + cx(i) + '" cy="' + (y0 - 5) + '" r="1.6" fill="var(--muted)"/>'; return; }
      const top = y(p.v), h = y0 - top;
      if (h < 2) {
        s += '<rect class="col" x="' + x + '" y="' + (y0 - 2) + '" width="' + w + '" height="2" rx="1" fill="' + fillFor(p.status) + '"/>';
      } else {
        const r = Math.min(4, w / 2, h);
        s += '<path class="col" d="M' + x + ',' + y0 + 'V' + (top + r) + 'Q' + x + ',' + top + ' ' + (x + r) + ',' + top + 'H' + (x + w - r) +
          'Q' + (x + w) + ',' + top + ' ' + (x + w) + ',' + (top + r) + 'V' + y0 + 'Z" fill="' + fillFor(p.status) + '"' + (trendPath ? ' opacity=".7"' : '') + '/>';
      }
      labels += valueLabel(i, p.v, Math.min(top, y0 - 2));
    });
    s += '<line x1="' + L + '" x2="' + (L + pw) + '" y1="' + y0 + '" y2="' + y0 + '" stroke="var(--muted)"/>';
    if (trendPath) {
      s += '<path class="ln" pathLength="1" d="' + trendPath + '" fill="none" stroke="var(--surface)" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/>';
      s += '<path class="ln" pathLength="1" d="' + trendPath + '" fill="none" stroke="var(--fg)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>';
    }
  } else {
    // Spread: a faint pill from the lowest to the highest day in each bucket.
    const sw = Math.max(4, Math.min(12, bw * 0.45));
    pts.forEach((p, i) => {
      if (p.v === null || p.hi === null || p.hi - p.lo < 1e-9) return;
      s += '<rect x="' + (cx(i) - sw / 2) + '" y="' + y(p.hi) + '" width="' + sw + '" height="' + (y(p.lo) - y(p.hi)) + '" rx="' + sw / 2 + '" fill="' + color + '" opacity=".16"/>';
    });
    // Solid line between neighbouring buckets, a faint dashed one across gaps.
    let all = '', solid = '', prev = -2;
    pts.forEach((p, i) => {
      if (p.v === null) return;
      const pt = cx(i) + ',' + y(p.v);
      all += (all ? 'L' : 'M') + pt;
      solid += (prev === i - 1 ? 'L' : 'M') + pt;
      prev = i;
    });
    if (trendPath) {
      // With a trend line, the daily values step back: thin line, small dots.
      s += '<path d="' + trendArea + '" fill="url(#' + id + ')"/>';
      s += '<path class="ln" pathLength="1" d="' + solid + '" fill="none" stroke="' + color + '" stroke-width="1" stroke-linejoin="round" opacity=".45"/>';
      pts.forEach((p, i) => {
        if (p.v === null) return;
        s += '<circle class="pt" cx="' + cx(i) + '" cy="' + y(p.v) + '" r="3" fill="' + fillFor(p.status) + '" stroke="var(--surface)" stroke-width="1.5"/>';
        labels += valueLabel(i, p.v, y(p.v) - 2);
      });
      s += '<path class="ln" pathLength="1" d="' + trendPath + '" fill="none" stroke="' + color + '" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>';
    } else {
      if (withV.length > 1) {
        s += '<path d="' + all + 'L' + cx(last) + ',' + (T + ph) + 'L' + cx(withV[0]) + ',' + (T + ph) + 'Z" fill="url(#' + id + ')"/>';
      }
      s += '<path d="' + all + '" fill="none" stroke="' + color + '" stroke-width="1.5" stroke-dasharray="3 4" opacity=".45"/>';
      s += '<path class="ln" pathLength="1" d="' + solid + '" fill="none" stroke="' + color + '" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>';
      pts.forEach((p, i) => {
        if (p.v === null) return;
        s += '<circle class="pt" cx="' + cx(i) + '" cy="' + y(p.v) + '" r="4" fill="' + fillFor(p.status) + '" stroke="var(--surface)" stroke-width="2"/>';
        labels += valueLabel(i, p.v, y(p.hi !== null ? p.hi : p.v) - 2);
      });
    }
  }

  pts.forEach((p, i) => {
    if (!p.mark) return;
    s += '<path d="M' + cx(i) + ',' + (T + ph - 12) + 'l5,5l-5,5l-5,-5Z" fill="var(--fg)" stroke="var(--surface)" stroke-width="1.5"/>';
  });

  for (const r of refs) {
    if (r.v < lo || r.v > hi) continue;
    const ry = y(r.v);
    s += '<line x1="' + L + '" x2="' + (L + pw) + '" y1="' + ry + '" y2="' + ry + '" stroke="' + fillFor(r.cls) + '" stroke-width="1.5" stroke-dasharray="6 4"/>';
    s += '<text x="' + (L + pw + 6) + '" y="' + (ry + 4) + '" font-size="11" fill="var(--muted)">' + esc(r.label) + '</text>';
  }
  s += labels;

  // X labels: month starts first, then evenly spaced ones wherever there is room.
  const every = Math.max(1, Math.ceil(n / Math.max(3, Math.floor(pw / 64))));
  const wanted = [];
  pts.forEach((p, i) => { if (p.major && i > 0) wanted.push(i); });
  pts.forEach((p, i) => { if (i % every === 0 && !(p.major && i > 0)) wanted.push(i); });
  const placed = [];
  for (const i of wanted) if (placed.every((j) => Math.abs(cx(i) - cx(j)) >= 54)) placed.push(i);
  for (const i of placed) {
    const major = pts[i].major && i > 0;
    if (major) s += '<line x1="' + (L + i * bw) + '" x2="' + (L + i * bw) + '" y1="' + (T + ph) + '" y2="' + (T + ph + 6) + '" stroke="var(--muted)"/>';
    s += '<text x="' + cx(i) + '" y="' + (H - 9) + '" text-anchor="middle" font-size="11" ' + MONO + ' fill="' + (major ? 'var(--fg)' : 'var(--muted)') + '"' +
      (major ? ' font-weight="500"' : '') + '>' + esc(pts[i].short) + '</text>';
  }

  // Hover layer: a band (columns) or a guide line and a ringed point (lines), then the hit areas.
  if (cols) s += '<rect class="guide" x="0" y="' + T + '" width="' + bw + '" height="' + ph + '" fill="var(--fg)" opacity=".07" visibility="hidden"/>';
  else {
    s += '<line class="guide" x1="0" x2="0" y1="' + T + '" y2="' + (T + ph) + '" stroke="var(--muted)" visibility="hidden"/>';
    s += '<circle class="hl" r="6.5" fill="var(--surface)" stroke="' + color + '" stroke-width="2.5" visibility="hidden"/>';
  }
  pts.forEach((p, i) => { s += '<rect data-i="' + i + '" x="' + (L + i * bw) + '" y="' + T + '" width="' + bw + '" height="' + ph + '" fill="transparent"/>'; });
  s += '</svg>';

  const box = document.createElement('div');
  box.className = 'tschart' + (o.animate ? ' enter' : '');
  box.tabIndex = 0;
  box.innerHTML = s;
  const guide = box.querySelector('.guide'), hl = box.querySelector('.hl');
  let cur = -1;

  function setActive(i) {
    if (i === null || i === undefined || i < 0 || i >= n) {
      guide.setAttribute('visibility', 'hidden');
      if (hl) hl.setAttribute('visibility', 'hidden');
      return;
    }
    if (cols) guide.setAttribute('x', L + i * bw);
    else { guide.setAttribute('x1', cx(i)); guide.setAttribute('x2', cx(i)); }
    guide.setAttribute('visibility', 'visible');
    if (hl) {
      const v = pts[i].v;
      if (v === null) hl.setAttribute('visibility', 'hidden');
      else { hl.setAttribute('cx', cx(i)); hl.setAttribute('cy', y(v)); hl.setAttribute('visibility', 'visible'); }
    }
  }
  const enter = (i) => { cur = i; setActive(i); if (o.onHover) o.onHover(i); };
  const leave = () => { setActive(null); if (o.onHover) o.onHover(null); };
  box.setActive = setActive;

  // Keyboard: focus the chart, then ← / → walk the buckets with the same tooltip as hovering.
  box.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { hideTip(); return; }
    const dir = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    if (!dir) return;
    e.preventDefault();
    hideTip();
    enter(cur < 0 ? (last >= 0 ? last : 0) : Math.max(0, Math.min(n - 1, cur + dir)));
    const x = cx(cur);
    if (x < box.scrollLeft + L) box.scrollLeft = x - L - bw;
    else if (x > box.scrollLeft + box.clientWidth - 20) box.scrollLeft = x - box.clientWidth + 40;
    const r = box.getBoundingClientRect();
    // After the frame, so the scroll this may have caused doesn't hide the tooltip again.
    requestAnimationFrame(() => { onHide = leave; showTip(tips[cur] || '', r.left + x - box.scrollLeft, r.top + T + 24); });
  });
  box.addEventListener('blur', hideTip);

  return bindTips(box, { tips, onIndex: enter, onLeave: leave });
}

// ------------------------------------------------------------ small pieces
/**
 * Tiny trend for a stat card. kind 'line' | 'cols' take points [{ v }];
 * kind 'dots' takes points [{ v: 1 | 0 | undefined, tip }] — one square per day.
 */
export function sparkline(o) {
  const pts = o.points;
  if (o.kind === 'dots') {
    const strip = document.createElement('div');
    strip.className = 'dotstrip';
    for (const p of pts) {
      const d = document.createElement('span');
      d.className = p.v === 1 ? 'on' : p.v === 0 ? 'off' : '';
      if (p.tip) d.setAttribute('data-tip', p.tip);
      strip.append(d);
    }
    return bindTips(strip);
  }
  const vals = pts.filter((p) => p.v !== null).map((p) => p.v);
  if (vals.length < 2) return null;
  const W = 100, H = 30, n = pts.length;
  let lo = o.kind === 'cols' ? 0 : Math.min(...vals), hi = Math.max(...vals);
  if (hi - lo < 1e-9) { lo -= 1; hi += 1; }
  const y = (v) => 2 + (H - 4) * (1 - (v - lo) / (hi - lo));
  let s = '<svg class="spark" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" aria-hidden="true">';
  if (o.kind === 'cols') {
    const bw = W / n;
    pts.forEach((p, i) => {
      if (p.v === null || p.v <= 0) return;
      s += '<rect x="' + (i * bw + bw * 0.15) + '" y="' + y(p.v) + '" width="' + bw * 0.7 + '" height="' + (H - y(p.v)) + '" fill="var(--cat, var(--accent))" opacity=".75"/>';
    });
  } else {
    let d = '', prev = -2;
    pts.forEach((p, i) => {
      if (p.v === null) return;
      d += (prev === i - 1 ? 'L' : 'M') + (n === 1 ? W / 2 : (i / (n - 1)) * W) + ',' + y(p.v);
      prev = i;
    });
    s += '<path d="' + d + '" fill="none" stroke="var(--cat, var(--accent))" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>';
  }
  const box = document.createElement('div');
  box.innerHTML = s + '</svg>';
  return box.firstChild;
}

/** Progress toward a goal: the bar runs to 125% of the target, with ticks at the floor and the target. */
function meter(value, goal, status, fmt) {
  if (!goal) return null;
  const mark = goal.target !== null ? goal.target : goal.floor;
  if (!mark) return null;
  const max = mark * 1.25;
  const pct = (v) => Math.max(0, Math.min(100, (v / max) * 100)).toFixed(1) + '%';
  const f = fmt || tick;
  const marks = [];
  if (goal.floor !== null) marks.push(['ok', goal.floor]);
  if (goal.target !== null) marks.push(['good', goal.target]);
  const wrap = document.createElement('div');
  wrap.className = 'meter';
  wrap.setAttribute('role', 'presentation');
  wrap.innerHTML =
    '<div class="track"><i class="fill f-' + status + '" style="width:' + pct(value || 0) + '"></i>' +
    marks.map(([cls, v]) => '<b class="tick t-' + cls + '" style="left:' + pct(v) + '"></b>').join('') + '</div>' +
    '<div class="ticks">' + marks.map(([, v]) => '<span style="left:' + pct(v) + '">' + esc(f(v)) + '</span>').join('') + '</div>';
  return wrap;
}

/** Goal meter for a computeStat() result. */
export const progressBar = (s) => meter(s.value, s.goal, s.status, (v) => fmt(goalNum(v, s.unitWord)));
