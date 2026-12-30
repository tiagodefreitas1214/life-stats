// What stands open over the page: the sheets and the app's own questions (design.md, "The app's own questions"). Two
// rules are kept here, with nothing drawn:
// - The browser's Back with one open is its Escape: that one closes, and the page under it stays where it was. One that is
//   a step of its own in the browser's history (a year goal) is simply left.
// - While a question is open nothing behind it changes, not the day, the view or the row. Who changes one of them asks
//   `isAsking` first, and what comes by itself, as a new day, waits for the answer with `onceAnswered`.

interface Over {
  /** One of the app's questions, not a sheet with something to read or fill in. */
  question: boolean;
  /** Its Escape: for a question, the safe answer. */
  close: () => void;
  /** Whether it is a step of its own in the browser's history: its address closes it, and Back goes on to the one before. */
  isStep?: () => boolean;
}

/** What is open, the last one on top. */
const stack: Over[] = [];
/** The page's place in the browser's history while something is open: Back is taken back to it. */
let place: { state: unknown; href: string } | null = null;
let waiting: (() => void)[] = [];
const listeners = new Set<() => void>();
const told = () => listeners.forEach((listener) => listener());

/** Said by a sheet or a question as it opens; returns how to say that it closed. */
export function openedOver(over: Over): () => void {
  if (!stack.length && typeof history !== 'undefined') place = { state: history.state, href: location.href };
  stack.push(over);
  told();
  return () => {
    const at = stack.indexOf(over);
    if (at < 0) return;
    stack.splice(at, 1);
    if (!stack.length) place = null;
    told();
    // After what was asked for has started, so it finds the page as it was asked about.
    if (waiting.length && !isAsking()) setTimeout(runWaiting);
  };
}

export const isAsking = (): boolean => stack.some((over) => over.question);
export const isSomethingOpen = (): boolean => stack.length > 0;
export const howManyOpen = (): number => stack.length;

/** Be told when something opens or closes (useSyncExternalStore's subscribe). */
export function subscribeOver(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Do something now or, while a question is open, once it is answered. */
export function onceAnswered(job: () => void) {
  if (isAsking()) waiting.push(job);
  else job();
}

function runWaiting() {
  if (isAsking()) return;
  const jobs = waiting;
  waiting = [];
  for (const job of jobs) job();
}

/**
 * The browser went Back or Forward: with something open, that one closes in the safe way, the address is again the one
 * of the page under it, and this says true, so nobody follows the new one. A step of its own is followed.
 */
export function stayedUnder(): boolean {
  const top = stack.at(-1);
  if (!top || !place || top.isStep?.()) return false;
  history.pushState(place.state, '', place.href);
  top.close();
  return true;
}
