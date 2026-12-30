// The interface's own icons (step R.3a, ADR 0017): Lucide's SVG files, copied unchanged into interface/ and drawn by
// UiIcon.tsx. Each has one meaning in the whole app (the tables under "Icons" in docs/specs/design.md), so none is ever
// one of the metric icons a person picks from (icons.ts), but for the trophy of a reached year goal. They carry no words of their own: the word beside one, or
// the name of its button, says what it is.
import { shapesOf, type Shape } from './icons';

/** Every icon the interface can draw, by where it is used. Each is a file in interface/, under Lucide's own name. */
export const UI_ICONS = [
  // sections
  'notebook-pen', // Log
  'chart-column', // Stats
  'milestone', // Timeline
  'flag', // Year goals, inside Timeline
  'user', // Profile
  'settings',
  'medal', // Records, on the back of a card
  'calendar-search', // days to fill in
  // moving around
  'chevron-left',
  'chevron-right',
  'calendar-days', // today, pick a day
  'chevron-down', // open or close a section
  'arrow-left', // back
  'x', // close
  'ellipsis', // a metric's menu
  'grip-vertical', // drag a row
  'arrow-up',
  'arrow-down',
  'search',
  'list',
  'layout-list', // metrics and categories, and their order
  // answering, and changing a metric
  'plus',
  'minus',
  'check', // done, yes, saved
  'skip-forward',
  'circle-pause',
  'circle-play', // resume
  'corner-down-right', // "Next: Journal"
  'loader-circle', // saving
  'square-pen', // edit
  'crosshair', // a metric's goal, on the card that edits
  'rotate-ccw-clock', // History
  'undo-2',
  'archive',
  'archive-arrow-up', // unarchive
  'trash', // delete
  'rotate-ccw', // restore a deleted one
  // marks and states
  'pin', // important
  'star', // the ideal, and only the ideal
  'circle-check', // goal met
  'trophy', // a year goal reached
  'circle-exclamation-point', // a limit that was passed
  'hourglass', // in progress
  'circle-dashed', // nothing logged
  'flame', // streak
  'chevrons-down', // far behind
  // the creator
  'toggle-right', // yes / no
  'hash', // amount
  'sliders-horizontal', // rating
  'chart-no-axes-column-increasing', // levels
  'eye', // no goal, just observe
  'arrow-up-to-line', // reach
  'arrow-down-to-line', // stay under
  'arrows-from-axis-dashed-horizontal', // between
  'sigma', // total
  'equal-approximately', // average
  'calendar-check', // number of days
  'ban', // none at all
  // Stats, Timeline, Settings and messages
  'chart-line',
  'table',
  'arrow-left-right', // swap the two metrics
  'chart-scatter',
  'trending-up',
  'trending-down',
  'tag',
  'palette',
  'sun-moon',
  'globe',
  'a-large-small',
  'download',
  'upload',
  'shield-check',
  'info',
  'triangle-exclamation-point', // something is wrong
] as const;
export type UiIconName = (typeof UI_ICONS)[number];

const FILES = import.meta.glob<string>('./interface/*.svg', { query: '?raw', import: 'default', eager: true });

/** An icon's file as text, by name. */
export const uiIconFile = (name: string): string | undefined => FILES['./interface/' + name + '.svg'];

/** The names of the files in interface/. */
export const uiIconFiles = (): string[] =>
  Object.keys(FILES).map((f) => f.slice('./interface/'.length, -'.svg'.length));

const SHAPES = new Map<UiIconName, Shape[]>();
/** An icon's shapes, its file read once. */
export function uiIconShapes(name: UiIconName): Shape[] {
  let kept = SHAPES.get(name);
  if (!kept) SHAPES.set(name, (kept = shapesOf(uiIconFile(name) ?? '')));
  return kept;
}
