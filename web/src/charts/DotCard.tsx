// The dots of a Stats card (stats/dots.ts): a yes or no, levels or the days fully logged, the same dots whatever the
// range. A dot that is one day has one tone, so a whole layout is a path for each kind of mark and two hundred cards
// stay light; one that is a month is larger and stronger with more days. The words of its rows and columns are the
// page's own text round the picture, so they keep their size however narrow the card is. Beside a taller card the dots
// grow, as far as the card's width lets them, and stand in the middle of what is left.
import { useState, type CSSProperties } from 'react';
import { glassPath } from '../components/glass';
import type { DotDrawing, DotLayout, PlacedDot } from '../stats/dots';
import type { CardWords } from '../stats/label';
import { toneColor } from '../stats/tones';
import { CardLabel, usePointed } from './CardLabel';
import { useRoom } from './useRoom';
import { YearCard } from './YearCard';

/** The picture's own units, one for a pixel: the step between columns and rows, and the largest dot. */
interface Shape {
  across: number;
  down: number;
  most: number;
}

/** The least there is of it: for a laptop's card, about 320 wide, and for a phone's, about 140, half as wide but never
    half as tall. */
function leastOf({ layout, columns, rows }: DotDrawing, narrow: boolean): Omit<Shape, 'most'> {
  switch (layout) {
    case 'week':
      return narrow ? { across: 20, down: 20 } : { across: 45.6, down: 45.6 };
    case 'calendar':
      return narrow ? { across: 20, down: 17 } : { across: 45.6, down: 25 };
    case 'weeks': {
      const across = (narrow ? 126 : 312) / columns;
      return { across, down: narrow ? Math.max(8, Math.min(11, across)) : 18 };
    }
    default:
      return narrow ? { across: 9.8, down: rows <= 3 ? 16 : 12 } : { across: 26.5, down: rows <= 3 ? 36 : 25 };
  }
}

/** How much of its place a dot takes: a week's are large, and nearly touch. */
const PART: Partial<Record<DotLayout, number>> = { week: 0.46 };

/** Its shape in `height`, and what is left of it: rows are never further apart than the columns are. */
function shapeOf(drawing: DotDrawing, narrow: boolean, height: number | null): Shape & { left: number } {
  const { across, down: least } = leastOf(drawing, narrow);
  const { rows, layout } = drawing;
  const down = height === null ? least : Math.min(Math.max(least, across), height / rows);
  const most = Math.min(across, down) * (PART[layout] ?? 0.42);
  return { across, down, most, left: height === null ? 0 : height - rows * down };
}

/** Where a month's dot starts, as a share of the largest: one day done is already more than none. */
const LEAST = 0.26;

const round = (n: number) => +n.toFixed(2);
const circle = (x: number, y: number, r: number) =>
  `M${round(x - r)} ${round(y)}a${round(r)} ${round(r)} 0 1 0 ${round(2 * r)} 0a${round(r)} ${round(r)} 0 1 0 ${round(-2 * r)} 0`;

const strokeOf = (most: number) => Math.min(1.4, most * 0.45);
const tinyOf = (most: number) => Math.max(most < 6 ? 0.8 : 1.6, most * 0.22);

/** The marks a dot at (x, y) is made of: which path each one goes in, and its shape. */
function marksOf(d: PlacedDot, layout: DotLayout, most: number, x: number, y: number): [string, string][] {
  const ring = most - strokeOf(most) / 2; // its stroke is drawn half outside
  // A glass: its ring, and what is in it up to the middle of the ring's stroke.
  const glass = (outline: string, inside: string): [string, string][] => [
    [outline, circle(x, y, ring)],
    [inside, glassPath(round(x), round(y), ring, d.size)],
  ];
  switch (d.dot) {
    case 'full':
      return [['full', circle(x, y, most)]];
    case 'level':
      return glass('level', 'full');
    case 'clean':
      return [['clean', circle(x, y, ring)]];
    case 'slip':
      return glass('slip', 'slipped');
    case 'tiny':
      return [layout === 'week' ? ['no', circle(x, y, ring)] : ['tiny', circle(x, y, tinyOf(most))]];
    case 'notAsked':
      return [['tiny', circle(x, y, tinyOf(most))]];
    case 'today':
      return [['today', circle(x, y, ring)]];
    case 'coming':
      return [['coming', circle(x, y, most * 0.18)]];
    default:
      return [];
  }
}

export interface DotCardProps {
  drawing: DotDrawing;
  narrow: boolean;
  /** What a dot says when the mouse is on it. */
  words?: (d: PlacedDot) => CardWords;
}

export const DotCard = (p: DotCardProps) => (p.drawing.layout === 'year' ? <YearCard {...p} /> : <Dots {...p} />);

function Dots({ drawing, narrow, words: wordsOf }: DotCardProps) {
  const { layout, columns, rows, dots, across, down } = drawing;
  const [root, setRoot] = useState<HTMLDivElement | null>(null);
  const { place, room } = useRoom();
  const least = leastOf(drawing, narrow);
  const width = columns * least.across;
  const shape = shapeOf(drawing, narrow, room && (width * room.height) / room.width);
  const height = rows * shape.down + shape.left;
  const pointed = usePointed(root, (_, x, y) => {
    const [column, row] = [Math.floor(x * columns), Math.floor((y * height - shape.left / 2) / shape.down)];
    const i = dots.findIndex((d) => d.column === column && d.row === row && d.dot !== 'coming');
    return i < 0 ? null : i;
  });
  const here = pointed && dots[pointed.i];
  const at = (d: PlacedDot) => [(d.column + 0.5) * shape.across, (d.row + 0.5) * shape.down] as const;
  const paths = new Map<string, string>();
  for (const d of dots) {
    // A month that is done on some of its days has a circle of its own, below: its tone is its own too.
    if (d.tone !== null && d.dot === 'full') continue;
    for (const [kind, path] of marksOf(d, layout, shape.most, ...at(d)))
      if (path) paths.set(kind, (paths.get(kind) ?? '') + path);
  }
  const words = across.map((w) => (
    <span key={w.at} style={{ gridColumn: w.at + 1 }}>
      <span>{narrow ? w.short : w.text}</span>
    </span>
  ));
  return (
    <div
      className="dotcard"
      ref={setRoot}
      data-layout={layout}
      aria-hidden="true"
      style={
        {
          '--columns': columns,
          '--rows': rows,
          '--least': round((rows * least.down) / width),
          // Half of what is left over, which its words close in by.
          '--left': room ? round(((shape.left / 2) * room.width) / width) + 'px' : '0px',
        } as CSSProperties
      }
    >
      {down.length ? (
        <div className="dc-down">
          {down.map((w) => (
            <span key={w.at}>{narrow ? w.short : w.text}</span>
          ))}
        </div>
      ) : null}
      <div className="dc-plot" ref={place}>
        <svg
          data-plot="dots"
          viewBox={`0 ${round(-shape.left / 2)} ${round(width)} ${round(height)}`}
          strokeWidth={round(strokeOf(shape.most))}
          focusable="false"
        >
          {[...paths].map(([kind, path]) => (
            <path key={kind} data-dot={kind} d={path} />
          ))}
          {dots.map((d) => {
            if (d.tone === null || d.dot !== 'full') return null;
            const [x, y] = at(d);
            return (
              <circle
                key={d.from}
                cx={round(x)}
                cy={round(y)}
                r={round(shape.most * (LEAST + (1 - LEAST) * d.size))}
                style={{ fill: toneColor(d.tone) }}
              />
            );
          })}
          {here ? (
            <circle className="am-pointed" data-pointed cx={at(here)[0]} cy={at(here)[1]} r={round(shape.most + 2)} />
          ) : null}
        </svg>
      </div>
      <div className="dc-across">{words}</div>
      {here && wordsOf ? <CardLabel root={root} plot="dots" words={wordsOf(here)} /> : null}
    </div>
  );
}
