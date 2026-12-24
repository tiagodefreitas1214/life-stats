// How a rating or a typed amount is answered on the Log (design.md, "In the creator"; ADR 0021): a bar, a number
// typed or moved by − and +, or a button per value. The maker's choice is stored with the metric (`log_control`) and
// only changes how the question looks; none stored, or one that doesn't fit the version it is drawn with, means the
// automatic one. Every other answer (yes or no, levels, +1) has one way only.
import type { LogControl, MetricVersionRow } from '../model/types';

/** The most values that show as buttons, one each. */
export const MAX_BUTTONS = 7;
/** The most values a rating starts with the bar for (0 to 10 in 0.25s has 41); one with more starts as a number. */
export const MAX_BAR = 41;

type Measured = Pick<MetricVersionRow, 'type' | 'input' | 'min' | 'max' | 'step'>;

/** How many values a rating can take: (highest − lowest) ÷ step + 1 (0 to 3 in halves: 7). */
export const ratingCount = (v: Pick<MetricVersionRow, 'min' | 'max' | 'step'>): number => {
  const lo = v.min ?? 0;
  const hi = v.max ?? 10;
  const step = v.step || 1;
  return hi > lo ? Math.floor((hi - lo) / step + 1e-9) + 1 : 1;
};

/**
 * The ways its maker can choose from: a bar or a number for a rating, and buttons up to 7 values; a bar or a number
 * for a typed amount with both limits, since a bar needs two ends. None where there is nothing to choose.
 */
export function controlChoices(v: Measured): readonly LogControl[] {
  if (v.type === 'scale') return ratingCount(v) <= MAX_BUTTONS ? ['bar', 'number', 'buttons'] : ['bar', 'number'];
  if (v.type === 'number' && v.input === 'value' && v.min !== null && v.max !== null) return ['bar', 'number'];
  return [];
}

/** The way that comes already picked: for a rating, by how many values it has; for an amount, the number. */
export function automaticControl(v: Measured): LogControl {
  if (v.type !== 'scale') return 'number';
  const count = ratingCount(v);
  return count <= MAX_BUTTONS ? 'buttons' : count <= MAX_BAR ? 'bar' : 'number';
}

/** How a rating or a typed amount is answered on a day with this version in force. */
export const controlOf = (v: Measured & Pick<MetricVersionRow, 'log_control'>): LogControl =>
  v.log_control !== null && controlChoices(v).includes(v.log_control) ? v.log_control : automaticControl(v);
