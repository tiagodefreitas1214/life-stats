// The room a chart has, in real pixels, so its text is never scaled.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';

/** A width a chart can be drawn at before it is measured, and where nothing measures it. */
const WIDTH = 720;

/** The real width of a box, and the text size in force there; both change while the page is open. */
export function useSize() {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, text: 1 });
  const measure = () => {
    const node = box.current;
    if (!node) return;
    const width = node.clientWidth || WIDTH;
    const text = Number(getComputedStyle(node).getPropertyValue('--text-scale')) || 1;
    setSize((was) => (was.width === width && was.text === text ? was : { width, text }));
  };
  // Before the browser paints, so nothing jumps as the chart comes in; the text size can change with any drawing.
  useLayoutEffect(measure);
  useEffect(() => {
    if (typeof ResizeObserver !== 'function' || !box.current) return;
    const watch = new ResizeObserver(() => {
      if (box.current?.clientWidth) measure(); // nothing to measure while the tab is hidden
    });
    watch.observe(box.current);
    return () => watch.disconnect();
  }, []);
  return { box, ...size };
}
