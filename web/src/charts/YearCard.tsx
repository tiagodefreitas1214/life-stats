// A year of a yes or no, or of the days fully logged, on its card (docs/specs/design.md, "A year"): twelve circles, one
// a month, with its number of days inside, filled by its share of the days that count. "None at all" says its slips, in
// amber, and is empty without one. A month to come, and one with nothing logged, is a faint empty circle with no number.
import { useState, type CSSProperties } from 'react';
import { glassPath } from '../components/glass';
import type { PlacedDot } from '../stats/dots';
import { CardLabel, usePointed } from './CardLabel';
import type { DotCardProps } from './DotCard';

/** A circle's place, one unit for a pixel at the narrowest a laptop's card gets, and its radius to the outside. */
const PLACE = 46;
const RADIUS = 20.5;
const STROKE = 1.5;

const round = (n: number) => +n.toFixed(2);

/** The number inside: the days done, or the slips of "none at all"; none where nothing counts. */
const numberOf = (d: PlacedDot): number | null =>
  !d.counted ? null : d.dot === 'clean' || d.dot === 'slip' ? d.counted - d.done : d.done;

export function YearCard({ drawing: { dots, across }, narrow, words }: DotCardProps) {
  const [root, setRoot] = useState<HTMLDivElement | null>(null);
  const columns = narrow ? 4 : 6;
  const rows = Array.from({ length: Math.ceil(dots.length / columns) }, (_, r) => r * columns);
  const pointed = usePointed(root, (plot, x) => {
    const i = Number(plot) + Math.floor(x * columns);
    return dots[i] && dots[i].dot !== 'coming' ? i : null;
  });
  const here = pointed && dots[pointed.i];
  return (
    <div className="yearcard" ref={setRoot} aria-hidden="true" style={{ '--columns': columns } as CSSProperties}>
      {rows.map((start) => (
        <div key={start} className="yc-row">
          <Circles
            start={start}
            dots={dots.slice(start, start + columns)}
            columns={columns}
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
      {here && words ? <CardLabel root={root} plot={pointed.plot} words={words(here)} /> : null}
    </div>
  );
}

interface CirclesProps {
  /** The place of the first of them in the year, which is also what the mouse knows this row by. */
  start: number;
  dots: readonly PlacedDot[];
  columns: number;
  here: number | null;
}

/** A row of circles: one path for each kind of outline and of what is in them. */
function Circles({ start, dots, columns, here }: CirclesProps) {
  const paths = new Map<string, string>();
  const add = (kind: string, path: string) => path && paths.set(kind, (paths.get(kind) ?? '') + path);
  const ring = RADIUS - STROKE / 2;
  dots.forEach((d, i) => {
    const x = (i + 0.5) * PLACE;
    const slip = d.dot === 'slip';
    add(slip ? 'slipped' : 'filled', glassPath(x, PLACE / 2, ring, d.size));
    add(d.counted ? (slip ? 'slip' : 'level') : 'faint', glassPath(x, PLACE / 2, ring, 1));
  });
  return (
    <svg data-plot={start} viewBox={`0 0 ${columns * PLACE} ${PLACE}`} strokeWidth={STROKE} focusable="false">
      {['filled', 'slipped', 'faint', 'level', 'slip'].map((kind) =>
        paths.has(kind) ? <path key={kind} data-dot={kind} d={paths.get(kind)} /> : null,
      )}
      {here !== null && dots[here] ? (
        <circle
          className="am-pointed"
          data-pointed
          cx={round((here + 0.5) * PLACE)}
          cy={PLACE / 2}
          r={round(RADIUS + 1.6)}
        />
      ) : null}
    </svg>
  );
}
