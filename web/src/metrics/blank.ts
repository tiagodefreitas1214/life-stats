// What a day with nothing logged is, as the one question the creator asks (ADR 0023). It is stored in two columns of a
// version, `required` and `when_blank`; here they are read together, and the choices of each answer are in the order the
// creator shows them.
import type { Better, MetricVersionRow, WhenBlank } from '../model/types';
import { WHEN_BLANK } from './validate';

/** It counts as no, 0 or the first level; it stays blank; it repeats the last value; or every day needs an answer. */
export type BlankRule = WhenBlank | 'required';

export const blankDayOf = (v: Pick<MetricVersionRow, 'required' | 'when_blank'>): BlankRule =>
  v.required ? 'required' : v.when_blank;

/**
 * What an answer offers, in its order: the first is where a new metric starts. Levels where more is better start blank,
 * so a forgotten night doesn't count as the worst one.
 */
export function blankDays(answer: keyof typeof WHEN_BLANK, better: Better): readonly BlankRule[] {
  const { values } = WHEN_BLANK[answer];
  return [...(answer === 'level' && better === 'higher' ? [...values].reverse() : values), 'required'];
}
