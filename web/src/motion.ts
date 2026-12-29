// What moves on the page (docs/specs/design.md, "Movement"), by opacity and transforms alone, with the browser's own
// animations. Nothing here takes a press or delays one: what comes in is the page itself, drawn and working from its
// first frame; what has gone is only a picture of it, which takes no press; and a change made while something still moves
// goes on from where it had got to. View Transitions can't do that: while one runs, what it moves gets no press at all.
// With "reduce motion" on nothing moves: the page is only drawn.
import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { flushSync } from 'react-dom';

/** Quick at first, soft at the end, as `--ease` in styles/tokens.css. */
const EASE = 'cubic-bezier(0.22, 0.8, 0.3, 1)';
/** A section, a day, a screen, a step, a row. */
export const SLIDE_MS = 220;
/** A card that widens. */
export const WIDEN_MS = 300;
/** The streak, as the day's first thing is logged. */
const LIGHT_MS = 500;

/** True where nothing may move: "reduce motion", or a browser without animations (the unit tests'). */
export const isStill = (): boolean =>
  typeof Element.prototype.animate !== 'function' || matchMedia('(prefers-reduced-motion: reduce)').matches;

// ------------------------------------------------------------ coming in
/** Where what comes in starts from, in px: a section from below, a day, a screen or a step from the side it was gone to. */
const FROM = { below: '0 8px', right: '24px 0', left: '-24px 0', here: 'none' } as const;
export type From = keyof typeof FROM;
/** How much of it is seen on its first frame: never an empty page. */
const FIRST = 0.3;
const COMING = 'coming';

/** `el`, just drawn, comes in: a short fade and slide. Asked again before it is over, it doesn't fade out first. */
export function comeIn(el: Element | null, from: From, ms = SLIDE_MS): void {
  if (!el || isStill()) return;
  const last = el.getAnimations().find((a) => a.id === COMING);
  const opacity = last ? Math.max(FIRST, Number(getComputedStyle(el).opacity)) : FIRST;
  last?.cancel();
  el.animate([{ opacity, translate: FROM[from] }, {}], { id: COMING, duration: ms, easing: EASE });
}

/** What is drawn in `el` comes in as `place` changes, how far in it is: further, from the right; back, from the left. */
export function useSlide(el: RefObject<Element | null>, place: number): void {
  const was = useRef(place);
  useLayoutEffect(() => {
    if (was.current === place) return;
    comeIn(el.current, place > was.current ? 'right' : 'left');
    was.current = place;
  }, [el, place]);
}

// ------------------------------------------------------------ what a press changes
/**
 * Marks `el` as `data-live` once what it holds as `key` has been seen: from then on what changes in it moves (a ring, in
 * parts.css), and what was there already as it opened doesn't draw itself.
 */
export function useLive(el: RefObject<HTMLElement | null>, key?: unknown): void {
  useEffect(() => {
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        if (el.current) el.current.dataset.live = '';
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [el, key]);
}

/** The first thing logged that day: its circle closes, and the flame grows once. */
export function lightUp(circle: Element | null, flame: Element | null): void {
  if (isStill()) return;
  circle?.animate([{ scale: 0.4, opacity: 0 }, {}], { duration: LIGHT_MS, easing: EASE });
  flame?.animate([{}, { scale: 1.3, offset: 0.4 }, {}], { duration: LIGHT_MS, easing: 'ease-in-out' });
}

// ------------------------------------------------------------ rows and cards that make room
// Whatever a change can move is marked `data-moves`, with a name of its own on the page: rows, the cards they are in, and
// what stands under them. `data-grows` is a card whose own size changes: it says where what it holds is, which fades in.

interface Place {
  el: HTMLElement;
  box: DOMRect;
  /** What it was in: where the picture of it goes, once it is gone. */
  parent: Element | null;
}
type Places = Map<string, Place>;

/** Only what is in the window, or near it, is worth moving. */
const NEAR = 200;
const isNear = ({ top, bottom }: DOMRect) => bottom > -NEAR && top < innerHeight + NEAR;

/** Everything marked that is on screen, where it is seen now. */
function placesNow(): Places {
  const places: Places = new Map();
  for (const el of document.querySelectorAll<HTMLElement>('[data-moves]')) {
    const box = el.getBoundingClientRect();
    if (box.width) places.set(el.dataset.moves!, { el, box, parent: el.parentElement });
  }
  return places;
}

const fadeIn = (el: Element, ms: number) => el.animate([{ opacity: 0 }, {}], { duration: ms, easing: EASE });

/** The movements still going, which a new change goes on from. */
const going = new Set<Animation>();
/** Rows or cards are on their way to another place. */
export const isMoving = (): boolean => going.size > 0;
function move(el: Element, frames: Keyframe[], ms: number): Animation {
  const animation = el.animate(frames, { duration: ms, easing: EASE });
  going.add(animation);
  animation.onfinish = animation.oncancel = () => going.delete(animation);
  return animation;
}

/** A row dropped where it was held (useDragOrder.ts): let go once the change it made is drawn, and it settles from there. */
let held: { row: string | undefined; letGo: () => void } | null = null;
export const holdUntilDrawn = (row: HTMLElement, letGo: () => void): void => {
  held?.letGo();
  held = { row: row.dataset.moves, letGo };
};
/** While it settles it stays over the rows it passes. */
export const SETTLING = 'is-settling';
/** Lets go of it where nothing was drawn: it goes back to its place. */
export const settle = (): void => {
  if (held) moving(() => {}, SLIDE_MS);
};

/** Draw a change, and show what it moved going to its new place, what it added coming in, and what it took away going. */
export const drawMoving = (draw: () => void, ms = SLIDE_MS): void => moving(() => flushSync(draw), ms);

function moving(draw: () => void, ms: number): void {
  const still = isStill();
  const before = still ? null : placesNow();
  draw();
  const dropped = held?.row;
  held?.letGo();
  held = null;
  if (!before) return;
  for (const animation of [...going]) animation.cancel();
  const after = placesNow();

  /** How far `key` is from where it was seen; what it is in moves it too, so that part is taken off. */
  const shift = (key: string): [number, number] | null => {
    const [was, is] = [before.get(key), after.get(key)];
    return was && is ? [was.box.left - is.box.left, was.box.top - is.box.top] : null;
  };
  const around = (el: Element | null) => el?.parentElement?.closest<HTMLElement>('[data-moves]')?.dataset.moves;

  for (const [key, { el, box }] of after) {
    const was = before.get(key);
    const outer = around(el);
    if (!was) {
      // In something new itself, it comes in with that.
      if (isNear(box) && (outer === undefined || before.has(outer))) fadeIn(el, ms);
      continue;
    }
    if (!isNear(box) && !isNear(was.box)) continue;
    const [x, y] = shift(key)!;
    const [outerX, outerY] = (outer !== undefined && shift(outer)) || [0, 0];
    const translate = `${x - outerX}px ${y - outerY}px`;
    const grows = Math.abs(was.box.width - box.width) > 1 || Math.abs(was.box.height - box.height) > 1;
    if (el.dataset.grows !== undefined && grows) {
      const scale = `${was.box.width / box.width} ${was.box.height / box.height}`;
      const transformOrigin = '0 0';
      move(el, [{ translate, scale, transformOrigin }, { transformOrigin }], ms);
      for (const inside of el.querySelectorAll(el.dataset.grows + ' > *')) fadeIn(inside, ms);
      continue;
    }
    if (Math.hypot(x - outerX, y - outerY) > 0.5) {
      const settling = move(el, [{ translate }, {}], ms);
      if (key === dropped) {
        el.classList.add(SETTLING);
        whenOver(settling, () => el.classList.remove(SETTLING));
      }
    }
    if (was.box.height - box.height > 1 && el.matches('.surface:has([data-moves])'))
      shrink(el, was.box.height / box.height, ms);
  }
  for (const [key, was] of before) if (!after.has(key) && isNear(was.box)) fadeAway(was, ms);
}

/** The face of a card that lost a row goes up with the rows left in it, which are still over its old end. */
function shrink(card: HTMLElement, from: number, ms: number) {
  const face = document.createElement('i');
  face.className = 'moving-face';
  face.ariaHidden = 'true';
  card.append(face);
  whenOver(move(face, [{ scale: `1 ${from}` }, {}], ms), () => face.remove());
}

/** A picture of what is gone, where it was seen: it fades, takes no press, and says nothing. */
function fadeAway({ el, box, parent }: Place, ms: number) {
  // Taken away by itself: what went with the card around it goes with the picture of that one.
  if (el.parentNode || !parent?.isConnected) return;
  const picture = el.cloneNode(true) as HTMLElement;
  for (const node of [picture, ...picture.querySelectorAll('*')])
    for (const name of ['id', 'name', 'for', 'data-moves', 'data-id', 'data-drag-row', 'data-drag-group'])
      node.removeAttribute(name);
  picture.inert = true;
  picture.ariaHidden = 'true';
  picture.classList.add('moving-away');
  Object.assign(picture.style, { width: box.width + 'px', height: box.height + 'px', left: '0', top: '0' });
  parent.append(picture);
  const at = picture.getBoundingClientRect();
  Object.assign(picture.style, { left: box.left - at.left + 'px', top: box.top - at.top + 'px' });
  whenOver(picture.animate([{}, { opacity: 0 }], { duration: ms, easing: EASE, fill: 'forwards' }), () =>
    picture.remove(),
  );
}

function whenOver(animation: Animation, then: () => void) {
  animation.finished.then(then, then); // finished, or cut short by the next change
}
