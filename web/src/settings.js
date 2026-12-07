/* Settings: how the app looks and is laid out.
   Each setting is one entry in SETTINGS. The server checks the same values (SETTINGS in lifestats.py) and puts the
   saved ones on <html> before the page loads, so a new setting needs an entry in both places (and, for a palette or
   an accent, its colours in style.css). tests/test_server.py checks that they agree. */
import { $, el, transition } from './util.js';
import { repository } from './data.js';

const SETTINGS = [
  { group: 'Appearance', items: [
    { key: 'style', attr: 'data-style', kind: 'style', label: 'Style',
      help: 'Typefaces, shapes and the texture under the page. Your numbers and charts are the same in each.',
      options: [
        { value: 'fieldnotes', label: 'Field Notes', note: 'Graph paper, serif figures, sharp corners' },
        { value: 'graphite', label: 'Graphite', note: 'Monochrome and precise, on fine hatching' },
        { value: 'daylight', label: 'Daylight', note: 'Bright and rounded, over faint contour lines' },
      ] },
    { key: 'mode', attr: 'data-mode-pref', kind: 'segmented', label: 'Light or dark',
      help: 'Match system follows the Windows setting, also while the app is open.',
      options: [{ value: 'system', label: 'Match system' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }] },
    { key: 'lightPalette', attr: 'data-light-palette', kind: 'palette', mode: 'light', label: 'Light palette',
      help: 'The page and card colours in light mode, in every style.',
      options: [
        { value: 'default', label: 'Style default', note: "The style's own colours" },
        { value: 'cream', label: 'Cream', note: 'Warm off-white, soft brown ink' },
        { value: 'sand', label: 'Sand', note: 'Beige page, deeper and earthier' },
      ] },
    { key: 'darkPalette', attr: 'data-dark-palette', kind: 'palette', mode: 'dark', label: 'Dark palette',
      help: 'The page and card colours in dark mode, in every style.',
      options: [
        { value: 'default', label: 'Style default', note: "The style's own colours" },
        { value: 'midnight', label: 'Midnight', note: 'Deep navy' },
        { value: 'espresso', label: 'Espresso', note: 'Dark roast brown, warm light text' },
        { value: 'plum', label: 'Plum', note: 'Aubergine, quietly violet' },
      ] },
    { key: 'accent', attr: 'data-accent', kind: 'accent', label: 'Accent',
      help: 'Buttons, selected tabs, links and the logo. Each accent has a shade for light mode (top left of the dot) and one for dark mode.',
      options: [
        { value: 'classic', label: 'Classic' }, { value: 'royal', label: 'Royal blue' }, { value: 'teal', label: 'Teal' },
        { value: 'forest', label: 'Forest' }, { value: 'amber', label: 'Amber' }, { value: 'terracotta', label: 'Terracotta' },
        { value: 'rose', label: 'Rose' }, { value: 'plum', label: 'Plum' }, { value: 'ink', label: 'Ink' },
      ] },
  ] },
  { group: 'Layout', items: [
    { key: 'metricView', attr: 'data-metric-view', kind: 'layout', label: 'Metrics',
      help: 'How metrics are laid out on the Log and Stats tabs.',
      options: [
        { value: 'cards', label: 'Metric cards', note: 'A card for each metric' },
        { value: 'rows', label: 'Compact rows', note: 'One line for each metric, denser' },
      ] },
  ] },
];

const ITEMS = Object.fromEntries(SETTINGS.flatMap((g) => g.items).map((item) => [item.key, item]));
/** The values each setting accepts, its default first (the server's SETTINGS): what the tests' MemoryRepository checks. */
export const SETTING_OPTIONS = Object.fromEntries(Object.values(ITEMS).map((item) => [item.key, item.options.map((o) => o.value)]));
const current = (item) => document.documentElement.getAttribute(item.attr) || item.options[0].value;
const now = (key) => current(ITEMS[key]);

/** Put a value on <html>, where the CSS reads it; the mode and palette in use are then resolved by index.html. */
function apply(item, value) {
  document.documentElement.setAttribute(item.attr, value);
  if (['mode', 'lightPalette', 'darkPalette'].includes(item.key) && window.applyMode) window.applyMode();
}

function markChosen(item) {
  for (const b of document.querySelectorAll('#setting-' + item.key + ' [role="radio"]')) {
    b.setAttribute('aria-checked', String(b.dataset.value === current(item)));
  }
}

/** Show the change at once (cross-faded), then save it; if saving fails, put the old value back. */
async function choose(item, value) {
  const before = current(item);
  if (value === before) return;
  const status = $('settings-status');
  const show = (v) => () => { apply(item, v); markChosen(item); followAll(); };
  await transition(show(value), ['theme']);
  status.textContent = 'Saving…';
  try {
    await repository().saveSettings({ [item.key]: value });
    status.textContent = '✓ Saved';
  } catch (e) {
    transition(show(before), ['theme']);
    status.textContent = 'Not saved: ' + e.message;
  }
}

// ------------------------------------------------------------ previews
const logo = () => { const svg = $('brand-logo').cloneNode(true); svg.removeAttribute('id'); return svg; };

/**
 * A small piece of the app in one mode, drawn from the real tokens. Its style and palette are fixed when given;
 * otherwise they follow the current settings, like the accent always does (see follow).
 */
function half(mode, style, palette) {
  const sp = el('span', { class: 'sp', 'data-mode': mode, 'data-fixed-style': style, 'data-fixed-palette': palette },
    el('span', { class: 'sp-bar' }, logo(), 'Life Stats'),
    el('span', { class: 'sp-card' },
      el('span', { class: 'sp-fig' }, '7.25', el('small', { text: '/ 10' })),
      el('span', { class: 'meter' }, el('span', { class: 'track' },
        el('i', { class: 'fill f-ok', style: 'width:64%' }), el('b', { class: 'tick', style: 'left:56%' }), el('b', { class: 'tick', style: 'left:80%' })))),
    el('span', { class: 'sp-btn', text: 'Save' }),
    el('span', { class: 'sp-dots' }, [1, 2, 3, 4, 5].map((n) => el('i', { style: 'background:var(--cat-' + n + ')' }))));
  follow(sp);
  return sp;
}

/** Give a preview the current style, palette and accent wherever it doesn't fix its own. */
function follow(sp) {
  sp.dataset.style = sp.dataset.fixedStyle || now('style');
  sp.dataset.palette = sp.dataset.fixedPalette || now(sp.dataset.mode === 'dark' ? 'darkPalette' : 'lightPalette');
  sp.dataset.accent = now('accent');
}
const followAll = () => { for (const sp of document.querySelectorAll('#settings-list .sp')) follow(sp); };

/** A style, light and dark, in the palettes and accent you have chosen. */
const stylePreview = (style) => el('span', { class: 'sp-pair', 'aria-hidden': 'true' }, half('light', style), half('dark', style));

/** A palette in the style and accent you have chosen. */
const palettePreview = (mode, palette) => el('span', { class: 'sp-pair one', 'aria-hidden': 'true' }, half(mode, null, palette));

/** An accent's two shades: light mode top left, dark mode bottom right (the dot is turned 45 degrees). */
const accentDot = (accent) => el('span', { class: 'dot', 'aria-hidden': 'true' },
  el('i', { 'data-accent': accent, 'data-mode': 'light' }), el('i', { 'data-accent': accent, 'data-mode': 'dark' }));

/** A sketch of the two metric layouts. */
function layoutPreview(view) {
  const n = view === 'cards' ? 6 : 4;
  return el('span', { class: 'lp ' + view, 'aria-hidden': 'true' },
    Array.from({ length: n }, (_, i) => el('i', { style: '--cat:var(--cat-' + ((i % 3) + 1) + ')' })));
}

// ------------------------------------------------------------ the page
function control(item) {
  const radio = (o, extra, ...kids) => el('button', Object.assign({ type: 'button', role: 'radio', 'data-value': o.value,
    'aria-checked': String(o.value === current(item)), onclick: () => choose(item, o.value) }, extra), ...kids);
  const group = (cls, kids) => el('div', { class: cls, role: 'radiogroup', 'aria-labelledby': 'label-' + item.key }, kids);
  if (item.kind === 'segmented') return group('seg', item.options.map((o) => radio(o, null, o.label)));
  if (item.kind === 'accent') return group('swatches', item.options.map((o) => radio(o, { class: 'swatch' }, accentDot(o.value), el('span', { text: o.label }))));
  const preview = (o) => (item.kind === 'style' ? stylePreview(o.value) : item.kind === 'palette' ? palettePreview(item.mode, o.value) : layoutPreview(o.value));
  return group('choices', item.options.map((o) => radio(o, { class: 'choice' },
    preview(o),
    el('span', { class: 'clabel' }, o.label, el('i', { 'aria-hidden': 'true' })),
    el('span', { class: 'cnote', text: o.note }))));
}

export function renderSettings() {
  $('settings-list').replaceChildren(...SETTINGS.map((g) => el('section', { class: 'setgroup', 'aria-label': g.group },
    el('div', { class: 'eyebrow', text: g.group }),
    g.items.map((item) => el('div', { class: 'setting', id: 'setting-' + item.key },
      el('div', { class: 'sethead' }, el('b', { id: 'label-' + item.key, text: item.label }), el('span', { class: 'hint', text: item.help })),
      control(item))))));
}
