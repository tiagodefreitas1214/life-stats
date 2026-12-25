// The dots of a Stats card (stats/dots.ts): a yes or no, levels or the days fully logged, the same dots whatever the
// range. A dot that is one day has one tone, so a whole layout is a path for each kind of mark and two hundred cards
// stay light; one that is a week or a month is larger and stronger with more days. The words of its rows and columns
// are the page's own text round the picture, so they keep their size however narrow the card is.
import { useState, type CSSProperties } from 'react';
import type { DotDrawing, DotLayout, PlacedDot } from '../stats/dots';
import type { CardWords } from '../stats/label';
import { toneColor } from '../stats/tones';
import { CardLabel, usePointed } from './CardLabel';

/** The picture's own units, one for a pixel: the step between columns and rows, and the largest dot. */
interface Shape {
  across: number;
  down: number;
  most: number;
}

/** For a laptop's card, about 320 wide, and for a phone's, about 140: half as wide, but never half as tall. */
function shapeOf({ layout, columns, rows }: DotDrawing, narrow: boolean): Shape {
  switch (layout) {
    case 'week':
      return narrow ? { across: 20, down: 22, most: 8.4 } : { across: 45.6, down: 40, most: 17 };
    case 'calendar':
      return narrow ? { across: 20, down: 17, most: 6.6 } : { across: 45.6, down: 25, most: 9.5 };
    case 'weeks': {
      const across = (narrow ? 126 : 312) / columns;
      return narrow
        ? { across, down: Math.max(8, Math.min(11, across)), most: Math.min(4.4, across * 0.44) }
        : { across, down: 18, most: Math.min(6.8, across * 0.41) };
    }
    case 'months':
      return narrow ? { across: 11.6, down: 12, most: 5.4 } : { across: 26.5, down: 24, most: 11 };
    case 'years':
      if (narrow) return { across: 9.8, down: rows <= 3 ? 16 : 12, most: 4.7 };
      return { across: 26.5, down: rows <= 3 ? 36 : 25, most: 11.5 };
  }
}

/** Where a week's or a month's dot starts, as a share of the largest: one day done is already more than none. */
const LEAST = 0.26;

const round = (n: number) => +n.toFixed(2);
const circle = (x: number, y: number, r: number) =>
  `M${round(x - r)} ${round(y)}a${round(r)} ${round(r)} 0 1 0 ${round(2 * r)} 0a${round(r)} ${round(r)} 0 1 0 ${round(-2 * r)} 0`;

/** Under this size a ring has no room for anything inside it. */
const SMALL = 3.4;

const strokeOf = (most: number) => Math.min(1.4, most * 0.45);
const tinyOf = (most: number) => Math.max(most < 6 ? 0.8 : 1.6, most * 0.22);

/** The marks a day's dot is made of: which path each circle goes in, and how large it is. */
function marksOf(d: PlacedDot, layout: DotLayout, most: number): [string, number][] {
  const week = layout === 'week';
  const ring = most - strokeOf(most) / 2; // its stroke is drawn half outside
  // What is inside a ring is never so small that it reads as an empty one.
  const inner = Math.max(most * 0.28, (most - (week ? most * 0.24 : 1.9)) * d.size);
  switch (d.dot) {
    case 'full':
    case 'amount':
      return [['full', most * (d.dot === 'full' ? 1 : Math.max(d.size, 0.4))]];
    case 'level':
      if (most < SMALL) return [['full', most * Math.max(0.55, Math.sqrt(d.size))]];
      return d.size >= 1 ? [['full', most]] : [['level', ring], ['full', inner]]; // prettier-ignore
    case 'slip':
      return most < SMALL ? [['slip', ring]] : [['slip', ring], ['slipped', inner]]; // prettier-ignore
    case 'tiny':
      return [week ? ['no', ring] : ['tiny', tinyOf(most)]];
    case 'notAsked':
      return [['tiny', tinyOf(most)]];
    case 'today':
      return [['today', ring]];
    case 'coming':
      return [['coming', most * 0.18]];
    default:
      return [];
  }
}

interface Props {
  drawing: DotDrawing;
  narrow: boolean;
  /** What a dot says when the mouse is on it. */
  words?: (d: PlacedDot) => CardWords;
}

export function DotCard({ drawing, narrow, words: wordsOf }: Props) {
  const { layout, columns, rows, dots, across, down } = drawing;
  const [root, setRoot] = useState<HTMLDivElement | null>(null);
  const pointed = usePointed(root, (_, x, y) => {
    const [column, row] = [Math.floor(x * columns), Math.floor(y * rows)];
    const i = dots.findIndex((d) => d.column === column && d.row === row && d.dot !== 'coming');
    return i < 0 ? null : i;
  });
  const here = pointed && dots[pointed.i];
  const shape = shapeOf(drawing, narrow);
  const at = (d: PlacedDot) => [(d.column + 0.5) * shape.across, (d.row + 0.5) * shape.down] as const;
  const paths = new Map<string, string>();
  const add = (kind: string, d: PlacedDot, r: number) => paths.set(kind, (paths.get(kind) ?? '') + circle(...at(d), r));
  for (const d of dots) {
    if (d.tone === null) for (const [kind, r] of marksOf(d, layout, shape.most)) add(kind, d, r);
    else if (d.dot === 'tiny') add('tiny', d, tinyOf(shape.most));
    else if (d.dot === 'slip') add('slip', d, shape.most - strokeOf(shape.most) / 2);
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
      style={{ '--columns': columns, '--rows': rows } as CSSProperties}
    >
      {down.length ? (
        <div className="dc-down">
          {down.map((w) => (
            <span key={w.at}>{narrow ? w.short : w.text}</span>
          ))}
        </div>
      ) : null}
      <svg
        data-plot="dots"
        viewBox={`0 0 ${round(columns * shape.across)} ${round(rows * shape.down)}`}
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
      <div className="dc-across">{words}</div>
      {here && wordsOf ? <CardLabel root={root} plot="dots" words={wordsOf(here)} /> : null}
    </div>
  );
}
