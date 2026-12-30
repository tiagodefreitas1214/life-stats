// The confetti of a celebration (docs/specs/design/goals.md, "A reached goal"): what each piece is and where it flies to. Our
// own drawings, with no library. No DOM: Celebration.tsx draws it.

export const CONFETTI = {
  pieces: 70,
  /** From the burst until the last piece is gone. */
  ms: 1900,
} as const;

export const SHAPES = ['dot', 'capsule', 'ring'] as const;
/** The palette's main and second colours, a lighter one of each, and gold. */
export const TINTS = ['main', 'second', 'main-light', 'second-light', 'gold'] as const;

export interface Piece {
  shape: (typeof SHAPES)[number];
  tint: (typeof TINTS)[number];
  isLarge: boolean;
  /** Where it gets to before it falls, in px from where it burst: across, and down (up is below 0). */
  x: number;
  y: number;
  /** How much it has turned there, in degrees. */
  turn: number;
}

/** How far the burst gets, in px: to each side, over it and under it. */
export interface Reach {
  side: number;
  over: number;
  under: number;
}

/** As far as a window has room for, and never so far that a wide one looks empty. */
export const reachOf = (window: { width: number; height: number }): Reach => ({
  side: Math.min(window.width * 0.47, 420),
  over: Math.min(window.height * 0.48, 420),
  under: 40,
});

/** The pieces of one burst: as many of each shape and of each colour, wherever they fly. */
export function burst(random: () => number, { side, over, under }: Reach): Piece[] {
  const between = (from: number, to: number) => Math.round(from + random() * (to - from));
  return Array.from({ length: CONFETTI.pieces }, (_, i) => ({
    shape: SHAPES[i % SHAPES.length]!,
    tint: TINTS[i % TINTS.length]!,
    isLarge: random() < 0.5,
    x: between(-side, side),
    y: between(-over, under),
    turn: between(-180, 180),
  }));
}
