// How a view switches tabs or updates the address without importing main.js, which starts the app when it is
// imported. The shell (main.js now, the React shell from plan step 3.5) registers the real functions at start.
export type ShowView = (view: string, animate?: boolean) => Promise<void> | void;

let show: ShowView = () => {
  throw new Error('the page has not started yet');
};
let save: () => void = () => {};

export function registerNav(fns: { showView: ShowView; saveHash: () => void }) {
  show = fns.showView;
  save = fns.saveHash;
}

/** Open a tab (what it reads is saved and loaded first). */
export const showView: ShowView = (view, animate) => show(view, animate);

/** Put the open tab, range and charted metrics in the address, so a reload comes back to them. */
export const saveHash = () => save();
