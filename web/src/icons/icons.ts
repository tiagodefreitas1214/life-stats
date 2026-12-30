// The icons a metric can have (step 5.8a, ADR 0017): Lucide's SVG files, copied unchanged into lucide/, read as text
// when the page is built and drawn by Icon.tsx. Each has its name and search words in both locales
// (`icons.<name>.label`, `.words`), so a search finds "moon" by "sleep" or by "sueño", whatever the page's language.
// A metric stores the icon's name; a name this version doesn't have (one from a later version) shows no icon.
import { tIn, type Language } from '../i18n';
import { searchable } from '../text';

/** The icons offered, in the order screen 4 shows them, by theme. Each is a file in lucide/. */
export const ICONS = [
  // sleep and rest
  'moon',
  'bed',
  'alarm-clock',
  // body and sport
  'dumbbell',
  'footprints',
  'person-running',
  'person-cycling',
  'person-swimming',
  'heart-pulse',
  'weight',
  'pill',
  'trophy',
  'target',
  // food and drink
  'utensils',
  'apple',
  'carrot',
  'salad',
  'glass-water',
  'droplet',
  // mind and mood
  'face-slightly-smiling',
  'face-neutral',
  'face-slightly-frowning',
  'brain',
  'heart',
  'zap',
  'leaf',
  // study and work
  'book-open',
  'graduation-cap',
  'pencil',
  'briefcase',
  'laptop',
  'languages',
  'eighth-notes',
  'guitar',
  // home
  'house',
  'spray-can',
  'shirt',
  'cooking-pot',
  'sprout',
  // outdoors and travel
  'sun',
  'tree-pine',
  'mountain',
  'plane',
  'car',
  // screens
  'smartphone',
  'tv',
  'monitor',
  'gamepad-2',
  // money
  'wallet',
  'piggy-bank',
  'coins',
  'shopping-cart',
  // people and pets
  'users',
  'phone',
  'baby',
  'dog',
  'cat',
  // time
  'clock',
  'timer',
  'calendar',
  // cut down
  'coffee',
  'wine',
  'beer',
  'cigarette',
  'candy',
] as const;
export type IconName = (typeof ICONS)[number];

/** A shape of an icon, as its file draws it: only these four elements, with their attributes as written. */
export interface Shape {
  tag: 'path' | 'circle' | 'line' | 'rect';
  attrs: Record<string, string>;
}

const FILES = import.meta.glob<string>('./lucide/*.svg', { query: '?raw', import: 'default', eager: true });

/** An icon's file as text, by name. */
export function iconFile(name: string): string | undefined {
  return FILES['./lucide/' + name + '.svg'];
}

/** The names of the files in lucide/. */
export const iconFiles = (): string[] => Object.keys(FILES).map((f) => f.slice('./lucide/'.length, -'.svg'.length));

/** The shapes of a file: its `path`, `circle`, `line` and `rect` elements (icons.test.ts checks there is nothing else). */
export function shapesOf(svg: string): Shape[] {
  return [...svg.matchAll(/<(path|circle|line|rect)\s([^>]*?)\/>/g)].map((m) => ({
    tag: m[1] as Shape['tag'],
    attrs: Object.fromEntries([...m[2]!.matchAll(/([a-z][a-z0-9-]*)="([^"]*)"/g)].map((a) => [a[1]!, a[2]!])),
  }));
}

const SHAPES = new Map<string, Shape[]>();
/** An offered icon's shapes, read once; null for a name this version doesn't offer. */
export function iconShapes(name: string | null | undefined): Shape[] | null {
  if (!name || !(ICONS as readonly string[]).includes(name)) return null;
  let kept = SHAPES.get(name);
  if (!kept) SHAPES.set(name, (kept = shapesOf(iconFile(name) ?? '')));
  return kept;
}

export const isIcon = (name: string | null | undefined): name is IconName =>
  !!name && (ICONS as readonly string[]).includes(name);

/** An icon's name in the page's language: "Moon". */
export const iconLabel = (name: IconName, lng?: Language): string => tIn(lng, 'icons.' + name + '.label');

let WORDS: Map<IconName, string> | null = null;
/** Each icon's name and words in both languages, as a search compares them. */
function words(): Map<IconName, string> {
  WORDS ??= new Map(
    ICONS.map((name) => [
      name,
      searchable(
        (['en', 'es'] as const)
          .flatMap((lng) => [iconLabel(name, lng), tIn(lng, 'icons.' + name + '.words')])
          .join(', '),
      ),
    ]),
  );
  return WORDS;
}

/**
 * The icons whose name or words, in English or Spanish, contain each word typed: "sleep" and "sueño" find the
 * moon. Case and accents are ignored. Nothing typed: every icon.
 */
export function searchIcons(query: string): IconName[] {
  const typed = searchable(query).split(' ').filter(Boolean);
  if (!typed.length) return [...ICONS];
  const all = words();
  return ICONS.filter((name) => typed.every((w) => all.get(name)!.includes(w)));
}

/** How many icons the creator shows before all of them. */
export const LIKELY_ICONS = 8;

/**
 * The icons shown before all of them: the chosen one, then those whose words say what the metric's name says, first the
 * ones named so, then the list's own order. A short word ("gym", "TV") has to be one of the icon's words as it is, so "de" or "the" finds none;
 * a longer one also by how it starts: "reading" finds "read".
 */
export function likelyIcons(metric: string, chosen: string | null): IconName[] {
  const first = isIcon(chosen) ? [chosen] : [];
  return [...new Set([...first, ...iconsOf(metric), ...ICONS])].slice(0, LIKELY_ICONS);
}

/** The icon that fits a name best; null when none does. */
export const fittingIcon = (name: string): IconName | null => iconsOf(name)[0] ?? null;

/** The icons that the words of a name find: first those called so, then those that have the word. */
function iconsOf(name: string): IconName[] {
  const typed = searchable(name)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
  const all = words();
  const says = (text: string) => {
    const said = searchable(text).split(', ');
    const single = said.flatMap((s) => s.split(' ')).filter((w) => w.length > 3);
    return typed.some((w) =>
      w.length < 4 ? said.includes(w) : single.some((s) => s.startsWith(w) || w.startsWith(s)),
    );
  };
  const named = ICONS.filter((icon) => says(iconLabel(icon, 'en') + ', ' + iconLabel(icon, 'es')));
  const found = ICONS.filter((icon) => says(all.get(icon)!));
  return [...named, ...found];
}
