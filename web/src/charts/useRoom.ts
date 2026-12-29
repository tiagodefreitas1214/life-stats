// The room a drawing has in its card, in real pixels: beside a taller card it grows into it
// (docs/specs/design/charts.md, "Yes or no in each range"). The place itself is as high as its CSS lets it be, and
// nothing drawn in it can make it taller.
import { useCallback, useState } from 'react';
import { flushSync } from 'react-dom';

export interface Room {
  width: number;
  height: number;
  /** The page's text size, for a drawing that leaves its words their room. */
  text: number;
}

const heard = new Map<Element, (room: Room) => void>();
let watch: ResizeObserver | null = null;

/** One observer for them all, and one drawing of the page, before it is painted: no card is seen to jump. */
function hear(node: Element, tell: (room: Room) => void): () => void {
  if (typeof ResizeObserver !== 'function') return () => {};
  watch ??= new ResizeObserver((entries) => {
    flushSync(() => {
      for (const { target, contentRect } of entries) {
        const { width, height } = contentRect;
        if (!width || !height) continue; // nothing to measure while the tab is hidden
        const text = Number(getComputedStyle(target).getPropertyValue('--text-scale')) || 1;
        heard.get(target)?.({ width, height, text });
      }
    });
  });
  heard.set(node, tell);
  watch.observe(node);
  return () => {
    heard.delete(node);
    watch?.unobserve(node);
  };
}

const near = (a: number, b: number) => Math.abs(a - b) < 0.5;

/** For the place a drawing is in: what to give it as its `ref`, and its room once it is known. */
export function useRoom() {
  const [room, setRoom] = useState<Room | null>(null);
  const place = useCallback((node: HTMLElement | null) => {
    if (!node) return;
    return hear(node, (next) =>
      setRoom((was) =>
        was && near(was.width, next.width) && near(was.height, next.height) && was.text === next.text ? was : next,
      ),
    );
  }, []);
  return { place, room };
}
