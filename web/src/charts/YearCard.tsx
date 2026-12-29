// A year of a yes or no, or of the days fully logged, on its card (docs/specs/design/charts.md, "A year"): twelve
// circles, one a month, with its number of days inside, filled by its share of the days that count. "None at all" says
// its slips, in amber, and is empty without one. A month to come, and one with nothing logged, is a faint empty circle
// with no number. Beside a taller card they are three rows of four in place of two of six, whenever that makes them
// larger.
import { useState, type CSSProperties } from 'react';
import { glassPath } from '../components/glass';
import type { PlacedDot } from '../stats/dots';
import { CardLabel, usePointed } from './CardLabel';
import type { DotCardProps } from './DotCard';
import { useRoom, type Room } from './useRoom';

/** A circle's place at the narrowest a laptop's card gets, in pixels, and how much of it the circle takes. */
const PLACE = 46;
const PART = 20.5 / 46;
const STROKE = 1.5;
/** Under each row its months' letters, and between two rows a gap, in pixels: as in styles/stats-cards.css (.yearcard). */
const LETTERS = { above: 3, high: 12.1 };
const GAP = { laptop: 8, phone: 5 };

const round = (n: number) => +n.toFixed(2);

interface Shape {
  columns: number;
  /** The width of all of a row, and the side of a circle's place in it. */
  width: number;
  side: number;
}

/** The rows that make the circles largest in this room: they are never smaller than in the first of them. */
export function shapeIn(count: number, narrow: boolean, room: Room | null): Shape {
  const [first, ...others] = narrow ? [4] : [6, 4];
  if (!room) return { columns: first!, width: first! * PLACE, side: PLACE };
  const shape = (columns: number): Shape => {
    const rows = Math.ceil(count / columns);
    const words = rows * (LETTERS.above + LETTERS.high * room.text) + (rows - 1) * (narrow ? GAP.phone : GAP.laptop);
    return { columns, width: room.width, side: Math.min(room.width / columns, (room.height - words) / rows) };
  };
  // The room is made for the first: what it lacks of it is a rounding.
  const least = { ...shape(first!), side: room.width / first! };
  return others.map(shape).reduce((best, x) => (x.side > best.side ? x : best), least);
}

/** The number inside: the days done, or the slips of "none at all"; none where nothing counts. */
const numberOf = (d: PlacedDot): number | null =>
  !d.counted ? null : d.dot === 'clean' || d.dot === 'slip' ? d.counted - d.done : d.done;

export function YearCard({ drawing: { dots, across }, narrow, words }: DotCardProps) {
  const [root, setRoot] = useState<HTMLDivElement | null>(null);
  const { place, room } = useRoom();
  const { columns, width, side } = shapeIn(dots.length, narrow, room);
  const rows = Array.from({ length: Math.ceil(dots.length / columns) }, (_, r) => r * columns);
  const pointed = usePointed(root, (plot, x) => {
    const i = Number(plot) + Math.floor(x * columns);
    return dots[i] && dots[i].dot !== 'coming' ? i : null;
  });
  const here = pointed && dots[pointed.i];
  return (
    <div className="yearcard" ref={setRoot} aria-hidden="true" style={{ '--columns': columns } as CSSProperties}>
      <div className="yc-place">
        <div className="yc-rows" ref={place}>
          {rows.map((start) => (
            <div key={start} className="yc-row">
              <Circles
                start={start}
                dots={dots.slice(start, start + columns)}
                shape={{ columns, width, side }}
                here={pointed && pointed.i >= start ? pointed.i - start : null}
              />
              {dots.slice(start, start + columns).map((d, i) => (
                <b key={d.from} style={{ gridColumn: i + 1 }}>
                  {numberOf(d)}
                </b>
              ))}
              {across.slice(start, start + columns).map((w, i) => (
                <span key={w.at} style={{ gridColumn: i + 1 }}>
                  {w.text}
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>
      {here && words ? <CardLabel root={root} plot={pointed.plot} words={words(here)} /> : null}
    </div>
  );
}

interface CirclesProps {
  /** The place of the first of them in the year, which is also what the mouse knows this row by. */
  start: number;
  dots: readonly PlacedDot[];
  shape: Shape;
  here: number | null;
}

/** A row of circles: one path for each kind of outline and of what is in them. */
function Circles({ start, dots, shape: { columns, width, side }, here }: CirclesProps) {
  const paths = new Map<string, string>();
  const add = (kind: string, path: string) => path && paths.set(kind, (paths.get(kind) ?? '') + path);
  const radius = side * PART;
  const ring = radius - STROKE / 2;
  const step = width / columns;
  dots.forEach((d, i) => {
    const x = round((i + 0.5) * step);
    const slip = d.dot === 'slip';
    add(slip ? 'slipped' : 'filled', glassPath(x, round(side / 2), ring, d.size));
    add(d.counted ? (slip ? 'slip' : 'level') : 'faint', glassPath(x, round(side / 2), ring, 1));
  });
  return (
    <svg data-plot={start} viewBox={`0 0 ${round(width)} ${round(side)}`} strokeWidth={STROKE} focusable="false">
      {['filled', 'slipped', 'faint', 'level', 'slip'].map((kind) =>
        paths.has(kind) ? <path key={kind} data-dot={kind} d={paths.get(kind)} /> : null,
      )}
      {here !== null && dots[here] ? (
        <circle
          className="am-pointed"
          data-pointed
          cx={round((here + 0.5) * step)}
          cy={round(side / 2)}
          r={round(radius + 1.6)}
        />
      ) : null}
    </svg>
  );
}
