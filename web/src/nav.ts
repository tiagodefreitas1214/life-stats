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

export function registerNav(fns: { showView: ShowView; saveHash: () => void }) {
  show = fns.showView;
  save = fns.saveHash;
}

/** Open a tab (what it reads is saved and loaded first). */
export const showView: ShowView = (view, how) => show(view, how);

/** Put the open tab, range and charted metrics in the address, so a reload comes back to them. */
export const saveHash = () => save();
