// Which goal is celebrated and when (docs/specs/design/goals.md, "A reached goal"). Whoever writes in a goal says that it was
// reached; this decides when its sheet opens, wherever the user is by then:
// - at once, but after "+1" only once the presses stop (CELEBRATION), so every one counts and none falls on the sheet;
// - never over another sheet, a box or a question: it waits until that closes. The goal's own sheet closes for it;
// - not after an Undo, nor twice for the same goal while the page is open. Nothing of this is stored.
//
// No DOM and no store: `Scene` says what is on screen. The page's own is in desk.ts, and GoalReached.tsx draws it.
import { CELEBRATION } from '../../goals/numbers';

export interface Scene {
  /** The goal is there, and reached. */
  isReached: (id: string) => boolean;
  /** Something is open that it can't stand over, its goal's own sheet aside. */
  isBusy: (id: string) => boolean;
  /** Closes the goal's own sheet, if it is open: once it is gone. */
  makeRoom: (id: string) => Promise<void>;
}

export type Celebrations = ReturnType<typeof celebrations>;

export function celebrations(scene: Scene) {
  /** The ones still to come, in the order they were reached. */
  let queue: readonly string[] = [];
  const had = new Set<string>();
  let shown: string | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let making = false;
  const listeners = new Set<() => void>();
  function show(id: string | null) {
    shown = id;
    for (const listener of listeners) listener();
  }

  /** Opens the next one, if nothing is in its way: asked again each time something may have closed. */
  async function look(): Promise<void> {
    queue = queue.filter(scene.isReached);
    const id = queue[0];
    if (id === undefined || shown !== null || timer !== undefined || making || scene.isBusy(id)) return;
    making = true;
    try {
      await scene.makeRoom(id);
    } finally {
      making = false;
    }
    // An Undo, or something that opened meanwhile.
    if (queue[0] !== id || scene.isBusy(id)) return void look();
    queue = queue.slice(1);
    had.add(id);
    show(id);
  }

  /** Another press on "+1", or its write just ended: the wait starts again. */
  function tapped() {
    if (!queue.length) return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      timer = undefined;
      void look();
    }, CELEBRATION.afterTap);
  }

  return {
    /** A goal was just reached by something the user did, or was found reached as it was opened. */
    reached(id: string, { byTap }: { byTap: boolean }) {
      if (had.has(id) || queue.includes(id)) return;
      queue = [...queue, id];
      if (byTap) tapped();
      else void look();
    },
    tapped,
    /** What reached it is being undone: there is nothing to celebrate. */
    calm(id: string) {
      queue = queue.filter((x) => x !== id);
      if (queue.length) return;
      clearTimeout(timer);
      timer = undefined;
    },
    look: () => void look(),
    /** Its sheet closed. */
    close() {
      show(null);
      void look();
    },
    get: () => shown,
    subscribe: (listener: () => void): (() => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}
