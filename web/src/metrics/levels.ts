// How far a level stands from the first one, with no DOM: its place among the levels in use that day, by their score,
// not by their order on screen (the "none" level is the lowest one, ADR 0015). One rule for every drawing of a level:
// the tiles of the Log, its small drawing, the circles of Stats and the tones of its columns.
import type { Day } from '../model/types';
import { levelsOn, type MetricDef } from './defs';

/** What a level between the first and the last fills of its circle: its place, to this power, so the low ones stay low. */
export const FILL_POWER = 1.3;

export interface LevelPlace {
  /** How many levels stand below it that day: 0 is the first one. */
  at: number;
  /** How many there are, itself included. */
  of: number;
}

/**
 * The place of a score among the levels in use on `day`. A level retired since, or from that very day, that the day was
 * logged with keeps its place between its neighbours.
 */
export function levelPlace(def: MetricDef, day: Day, score: number): LevelPlace {
  const scores = new Set(levelsOn(def, day).map((l) => l.score));
  scores.add(score);
  let at = 0;
  for (const s of scores) if (s < score) at++;
  return { at, of: scores.size };
}

/** How full a level's circle is, 0 (the first level) to 1 (the last). The only level there is counts as the first. */
export function levelFill(def: MetricDef, day: Day, score: number): number {
  const { at, of } = levelPlace(def, day, score);
  return of > 1 ? (at / (of - 1)) ** FILL_POWER : 0;
}
