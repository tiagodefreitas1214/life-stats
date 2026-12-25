// Reading a chart, one place at a time (docs/specs/design.md, "Reading a day"): the mouse, a finger or the arrow keys
// choose a place, and a label beside it says what it is. The place never jumps: it is always the nearest one, and the
// label keeps to one side of it. A press holds it still, so the button in the label can be reached; another press on
// the chart moves it, and Escape or a press outside lets it go.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';

export interface Anchor {
  /** The middle of the place, and how far the label keeps from it, in pixels of the chart. */
  x: number;
  half: number;
  /** Where the label's top would be, before it is kept inside. */
  y: number;
}

interface Props {
  /** What the chart shows, for a screen reader: it is a slider over its places. */
  name: string;
  count: number;
  /** The place under a point of the chart, or null for none near. */
  at: (box: HTMLElement, x: number, y: number) => number | null;
  anchor: (box: HTMLElement, i: number) => Anchor | null;
  /** The place an arrow key goes to from `i`. */
  step?: (i: number, key: string) => number | null;
  spoken: (i: number) => string;
  label: (i: number) => ReactNode;
  /** Enter on a place. */
  onOpen?: (i: number) => void;
  className?: string;
  children: (i: number | null) => ReactNode;
}

const ACROSS: Record<string, number> = {
  ArrowLeft: -1,
  ArrowRight: 1,
  ArrowDown: -1,
  ArrowUp: 1,
  PageDown: -7,
  PageUp: 7,
};

export function Reading(p: Props) {
  const box = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const [i, setI] = useState<number | null>(null);
  const [held, setHeld] = useState(false);
  const { count, anchor } = p;
  const here = i !== null && i < count ? i : null;

  const letGo = useCallback(() => {
    setI(null);
    setHeld(false);
  }, []);
  useEffect(() => {
    if (here === null) return;
    const outside = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) letGo();
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [here, letGo]);

  // Placed once its size is known, before the browser paints: on the side with more room, inside the chart.
  useLayoutEffect(() => {
    const [area, label] = [box.current, card.current];
    const a = area && label && here !== null ? anchor(area, here) : null;
    if (!area || !label || !a) return;
    const right = a.x < area.clientWidth / 2;
    const left = right ? a.x + a.half : a.x - a.half - label.offsetWidth;
    label.style.left = Math.max(0, Math.min(area.clientWidth - label.offsetWidth, left)) + 'px';
    label.style.top = Math.max(0, Math.min(area.clientHeight - label.offsetHeight, a.y)) + 'px';
  });

  const nearest = (e: { clientX: number; clientY: number }): number | null => {
    const r = box.current!.getBoundingClientRect();
    return p.at(box.current!, e.clientX - r.left, e.clientY - r.top);
  };
  const onLabel = (target: EventTarget) => !!card.current?.contains(target as Node);

  function keyDown(e: KeyboardEvent) {
    if (e.key === 'Escape' && here !== null) {
      e.stopPropagation();
      letGo();
    } else if (e.key === 'Enter' && here !== null && p.onOpen) {
      e.preventDefault();
      p.onOpen(here);
    } else {
      const from = here ?? count - 1;
      const by = ACROSS[e.key];
      const next =
        e.key === 'Home' ? 0 : e.key === 'End' ? count - 1 : (p.step?.(from, e.key) ?? (by ? from + by : null));
      if (next === null) return;
      e.preventDefault();
      // The first key shows where it is: the last place, unless another was read before.
      setI(here === null && by ? from : Math.max(0, Math.min(count - 1, next)));
      setHeld(true);
    }
  }

  return (
    <div
      className={'reading' + (p.className ? ' ' + p.className : '')}
      ref={box}
      onPointerMove={(e) => {
        if (onLabel(e.target) || (e.pointerType === 'mouse' && held)) return;
        const at = nearest(e);
        if (at !== null) setI(at);
      }}
      onPointerDown={(e) => {
        if (onLabel(e.target)) return;
        const at = nearest(e);
        // The same place pressed again with the mouse lets it go.
        if (at === null || (e.pointerType === 'mouse' && held && at === here)) letGo();
        else {
          setI(at);
          setHeld(true);
        }
      }}
      onPointerCancel={letGo}
      onPointerLeave={(e) => {
        if (e.pointerType === 'mouse' && !held) setI(null);
      }}
      onBlur={(e) => {
        if (!box.current?.contains(e.relatedTarget as Node | null)) letGo();
      }}
    >
      <div
        className="reading-chart"
        role="slider"
        tabIndex={0}
        aria-label={p.name}
        aria-valuemin={1}
        aria-valuemax={count}
        aria-valuenow={(here ?? count - 1) + 1}
        aria-valuetext={count ? p.spoken(here ?? count - 1) : undefined}
        onKeyDown={keyDown}
      >
        {p.children(here)}
      </div>
      {here !== null ? (
        <div className={'reading-label' + (held ? ' is-held' : '')} ref={card}>
          {p.label(here)}
        </div>
      ) : null}
    </div>
  );
}
