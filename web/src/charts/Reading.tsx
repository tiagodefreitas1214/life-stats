// Reading a chart, one place at a time (docs/specs/design/stats.md, "Reading a day"): the mouse, a finger or the arrow
// keys choose a place, and a label beside it says what it is. The place never jumps: it is always the nearest one, and
// the label never covers its mark nor leaves the card. A press holds it still, so the button in the label can be
// reached; another press on the chart moves it, and Escape or a press outside lets it go.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { placeLabel, type Spot } from './labelPlace';

interface Props {
  /** What the chart shows, for a screen reader: it is a slider over its places. */
  name: string;
  count: number;
  /** The place under a point of the chart, or null for none near. */
  at: (box: HTMLElement, x: number, y: number) => number | null;
  /** How far down the label is while it is beside its place; where the place's own mark is, without it. */
  labelTop?: number;
  /** The place an arrow key goes to from `i`. */
  step?: (i: number, key: string) => number | null;
  spoken: (i: number) => string;
  label: (i: number) => ReactNode;
  /** Enter on a place. */
  onOpen?: (i: number) => void;
  /** There are buttons in the drawing. What is inside a slider can't be one, so it lies under the drawing. */
  under?: boolean;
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
  const { count, labelTop } = p;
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

  // Placed once its size is known, before the browser paints: beside the marks of the place (`data-pointed`), or over or
  // under them where there is no room, up to the edges of the card round the chart.
  useLayoutEffect(() => {
    const [area, label] = [box.current, card.current];
    if (!area || !label || here === null) return;
    const at = area.getBoundingClientRect();
    const round = (area.closest('.mainchart') ?? area).getBoundingClientRect();
    const marks = [...area.querySelectorAll('[data-pointed]')].map((mark): Spot => {
      const { left, top, width, height } = mark.getBoundingClientRect();
      return { left: left - at.left, top: top - round.top, width, height };
    });
    const room = { width: area.clientWidth, height: round.height };
    const beside = labelTop === undefined ? undefined : labelTop + at.top - round.top;
    const { left, top } = placeLabel(marks, { width: label.offsetWidth, height: label.offsetHeight }, room, beside);
    label.style.left = left + 'px';
    label.style.top = top - (at.top - round.top) + 'px';
  });

  const nearest = (e: { clientX: number; clientY: number }): number | null => {
    const r = box.current!.getBoundingClientRect();
    return p.at(box.current!, e.clientX - r.left, e.clientY - r.top);
  };
  /** On the label, or on a button of the drawing's own: nothing is read there. */
  const elsewhere = (target: EventTarget) =>
    !!card.current?.contains(target as Node) || !!(target as Element).closest('button');
  const slider = useRef<HTMLDivElement>(null);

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
      data-under={p.under || undefined}
      ref={box}
      onPointerMove={(e) => {
        if (elsewhere(e.target) || (e.pointerType === 'mouse' && held)) return;
        const at = nearest(e);
        if (at !== null) setI(at);
      }}
      onPointerDown={(e) => {
        if (elsewhere(e.target)) return;
        const at = nearest(e);
        // The same place pressed again with the mouse lets it go.
        if (at === null || (e.pointerType === 'mouse' && held && at === here)) letGo();
        else {
          setI(at);
          setHeld(true);
        }
      }}
      onMouseDown={(e) => {
        // The keys go on from the place that was pressed, as where the slider holds the drawing.
        if (!p.under || elsewhere(e.target)) return;
        e.preventDefault();
        slider.current?.focus({ preventScroll: true });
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
        ref={slider}
        role="slider"
        tabIndex={0}
        aria-label={p.name}
        aria-valuemin={1}
        aria-valuemax={count}
        aria-valuenow={(here ?? count - 1) + 1}
        aria-valuetext={count ? p.spoken(here ?? count - 1) : undefined}
        onKeyDown={keyDown}
      >
        {p.under ? null : p.children(here)}
      </div>
      {p.under ? p.children(here) : null}
      {here !== null ? (
        <div className={'reading-label' + (held ? ' is-held' : '')} ref={card}>
          {p.label(here)}
        </div>
      ) : null}
    </div>
  );
}
