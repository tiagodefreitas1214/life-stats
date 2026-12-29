// Reading a card with the mouse (docs/specs/design/charts.md, "Reading a chart with the mouse"): what a card's drawing
// says of the day, week or month under the pointer. A finger has it on the main chart, where the keys and a screen
// reader read too: a tap on a card turns it. The whole card is one button, so it is the card that hears the mouse.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { GoalHow } from '../stats/GoalHow';
import type { CardWords } from '../stats/label';
import { placeLabel, type Spot } from './labelPlace';

/** A place of a drawing: which picture of it, by its `data-plot`, and which of its marks. */
export interface Pointed {
  plot: string;
  i: number;
}

/** The pictures of a drawing: the drawing itself, or those in it. */
const plotsIn = (root: HTMLElement): HTMLElement[] =>
  root.dataset.plot ? [root] : [...root.querySelectorAll<HTMLElement>('[data-plot]')];

/** The place under the mouse; `find` gives the one at a share of a picture's width and height, or null for none. */
export function usePointed(
  root: HTMLElement | null,
  find: (plot: string, x: number, y: number) => number | null,
): Pointed | null {
  const [at, setAt] = useState<Pointed | null>(null);
  const finder = useRef(find);
  useEffect(() => {
    finder.current = find;
  });
  useEffect(() => {
    const face = root?.closest<HTMLElement>('.sc-face');
    if (!root || !face) return;
    const put = (next: Pointed | null) => setAt((was) => (was?.plot === next?.plot && was?.i === next?.i ? was : next));
    const move = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      for (const plot of plotsIn(root)) {
        const r = plot.getBoundingClientRect();
        const [x, y] = [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
        if (!(x >= 0 && x < 1 && y >= 0 && y < 1)) continue;
        const i = finder.current(plot.dataset.plot!, x, y);
        return put(i === null ? null : { plot: plot.dataset.plot!, i });
      }
      put(null);
    };
    const leave = () => put(null);
    face.addEventListener('pointermove', move);
    face.addEventListener('pointerleave', leave);
    // A press turns the card: its label doesn't go round with it.
    face.addEventListener('click', leave);
    return () => {
      face.removeEventListener('pointermove', move);
      face.removeEventListener('pointerleave', leave);
      face.removeEventListener('click', leave);
    };
  }, [root]);
  return at;
}

/** The label itself, beside the marks that are `data-pointed`; the one in `plot` is the one under the mouse. */
export function CardLabel({ root, plot, words }: { root: HTMLElement | null; plot: string; words: CardWords }) {
  const face = root?.closest<HTMLElement>('.sc-face');
  if (!root || !face) return null;
  const marks = () =>
    plotsIn(root)
      .sort((a, b) => Number(b.dataset.plot === plot) - Number(a.dataset.plot === plot))
      .flatMap((within) => [...within.querySelectorAll('[data-pointed]')]);
  return <LabelBeside within={face} marks={marks} words={words} />;
}

/** A label beside what it is about, over none of it and never out of the card: the first of the marks counts most. */
export function LabelBeside(p: { within: HTMLElement; marks: () => Element[]; words: CardWords }) {
  const { within, marks, words } = p;
  const label = useRef<HTMLDivElement>(null);
  // Placed once its size is known, before the browser paints.
  useLayoutEffect(() => {
    const box = label.current;
    if (!box) return;
    const card = within.getBoundingClientRect();
    const spots = marks().map((mark): Spot => {
      const { left, top, width, height } = mark.getBoundingClientRect();
      return { left: left - card.left - within.clientLeft, top: top - card.top - within.clientTop, width, height };
    });
    const size = { width: box.offsetWidth, height: box.offsetHeight };
    const { left, top } = placeLabel(spots, size, { width: within.clientWidth, height: within.clientHeight });
    box.style.left = left + 'px';
    box.style.top = top + 'px';
  });
  const { title, value, lines, goal } = words;
  return (
    <div className="card-label" ref={label} aria-hidden="true">
      <div className="read-title">{title}</div>
      <div className="read-value" data-user-text={value.user || undefined}>
        {value.text}
      </div>
      {lines.map((line) => (
        <div key={line}>{line}</div>
      ))}
      {goal ? (
        <div>
          <GoalHow goal={goal} running={null} />
        </div>
      ) : null}
    </div>
  );
}
