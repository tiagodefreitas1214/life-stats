// How a view switches tabs or updates the address without importing the shell (App.tsx), which would make every
// view depend on every other. App registers the real functions at start.
import type { LogPlace } from './shell/logPlace';

export interface Showing {
  /** False only as the page starts. */
  animate?: boolean;
  /** Opened from this place on the Log, as a step of its own: Back returns to it. */
  from?: LogPlace;
  /** Coming back to this place on the Log. */
  back?: LogPlace | null;
}
export type ShowView = (view: string, how?: Showing) => Promise<void> | void;

let show: ShowView = () => {
  throw new Error('the page has not started yet');
};
let save: () => void = () => {};
let open: () => string = () => 'today';

export function registerNav(fns: { showView: ShowView; saveHash: () => void; openView?: () => string }) {
  show = fns.showView;
  save = fns.saveHash;
  if (fns.openView) open = fns.openView;
}

/** Open a tab (what it reads is saved and loaded first). */
export const showView: ShowView = (view, how) => show(view, how);

/** Whether a tab is the one open: opening it again would take the page to its top. */
export const isOpenView = (view: string): boolean => open() === view;

/** Put the open tab, range and charted metrics in the address, so a reload comes back to them. */
export const saveHash = () => save();

let goingBack = false;
/**
 * The browser's own Back, for something the page shows already. The browser takes a moment to do it, and until then the
 * address isn't written: it would go over the step being left, and Forward would lead nowhere.
 */
export function stepBack() {
  goingBack = true;
  history.back();
}
export const isGoingBack = (): boolean => goingBack;
/** The browser has gone to another step: true when it was the page that asked. */
export function wentBack(): boolean {
  const asked = goingBack;
  goingBack = false;
  return asked;
}
