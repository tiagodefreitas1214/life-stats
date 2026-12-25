// The goal ring as arcs, with no DOM: where each one starts, how long it is, and which colour it takes. Everything is
// in turns, 0 to 1 clockwise from the top, so Ring.tsx only draws. The design's picture: docs/specs/design/goal-states.png.
import type { RingDrawing } from '../metrics/ring';

/** The place every ring and small drawing has, and the ring inside it, in the drawing's own units (px at 100%). */
export const PLACE = 44;
export const MAIN = { radius: 17, width: 4 };
/** The ideal's ring, round the first. */
export const SECOND = { radius: 21.1, width: 1.6 };
/** What was missed is drawn thinner too, so grey is never the only difference from a day still to come. */
export const THIN = 1.8;

const ROUND = 2 * Math.PI * MAIN.radius;
/** A rounded end goes past its arc by half the width. */
const CAP = MAIN.width / 2 / ROUND;
/** The space between two parts, and the one an unfinished ring always leaves open. */
const SPACE = 3 / ROUND;
/** An arc with nothing in it still shows its colour, as a dot. */
const DOT = 1e-4;
/** The part of the turn a needle's arc covers: three quarters, open at the bottom. */
const GAUGE = { from: 0.625, length: 0.75 };

/** 'state': the ring's own state; with none, the palette's main colour. */
export type Tone = 'track' | 'state' | 'met' | 'ideal' | 'missed';
export interface Arc {
  from: number;
  /** 1 is a whole circle, with no ends. */
  length: number;
  tone: Tone;
  thin?: boolean;
}
export interface Arcs {
  main: Arc[];
  second: Arc[];
  /** Where the needle points, in turns; null without one. */
  needle: number | null;
}

export function ringArcs(ring: RingDrawing): Arcs {
  if (ring.shape === 'needle') {
    return {
      main: [
        { ...GAUGE, tone: 'track' },
        { from: GAUGE.from + GAUGE.length / 3, length: GAUGE.length / 3, tone: 'met' },
      ],
      second: [],
      needle: ring.needle === null ? null : (GAUGE.from + GAUGE.length * ring.needle) % 1,
    };
  }
  const main = ring.shape === 'parts' ? partArcs(ring) : [WHOLE_TRACK, ...oneArc(ring)];
  return { main, second: secondRing(ring), needle: null };
}

const WHOLE_TRACK: Arc = { from: 0, length: 1, tone: 'track' };

/** One arc from the top; a limit's is what is left of it, which ends at the top, so it opens as it is used. */
function oneArc(ring: RingDrawing): Arc[] {
  const { fill, closed, shape, state } = ring;
  if (closed || (shape === 'drain' && fill === 1)) return [{ from: 0, length: 1, tone: 'state' }];
  // Past a limit there is nothing left to draw: a thin grey ring says it is over.
  if (shape === 'drain' && state === 'missed') return [{ from: 0, length: 1, tone: 'missed', thin: true }];
  if (fill === 0) return state === null || state === 'going' ? [] : [{ from: 0, length: DOT, tone: 'state' }];
  // Not closed yet: it always leaves an opening that can be seen.
  const length = Math.min(fill, 1 - SPACE - 2 * CAP);
  return [{ from: shape === 'drain' ? 1 - length : 0, length, tone: 'state' }];
}

/** One part a day, from the top, with a space between them. */
function partArcs(ring: RingDrawing): Arc[] {
  const n = ring.parts.length;
  if (n === 0) return [WHOLE_TRACK];
  const each = 1 / n;
  const trim = n === 1 ? 0 : CAP + SPACE / 2;
  return ring.parts.flatMap((part, i): Arc[] => {
    const from = i * each + trim;
    const length = each - 2 * trim;
    const track: Arc = { from, length, tone: 'track' };
    if (part.state)
      return [track, { from, length, tone: part.state, ...(part.state === 'missed' ? { thin: true } : {}) }];
    if (part.fill === 0) return [track];
    return [
      track,
      { from, length: Math.min(part.fill * length, n === 1 ? 1 - SPACE - 2 * CAP : length), tone: 'state' },
    ];
  });
}

/**
 * The second ring: once the goal is met, how far the ideal is. Before that it would only be one more thing to read, and
 * a limit's says nothing until it is over.
 */
function secondRing({ closed, ideal, shape }: RingDrawing): Arc[] {
  if (!closed || !ideal) return [];
  if (ideal.closed) return [{ from: 0, length: 1, tone: 'ideal' }];
  if (shape === 'drain') return [];
  const arcs: Arc[] = [WHOLE_TRACK];
  if (ideal.fill > 0) arcs.push({ from: 0, length: Math.min(ideal.fill, 1 - SPACE), tone: 'ideal' });
  return arcs;
}
