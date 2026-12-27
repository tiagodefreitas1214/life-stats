// The form's numbers, held as typed ("7," on the way to "7,5") and read once each when the draft is made: a problem
// where one isn't a number, or is missing.
import { inputNumber } from '../util';
import type { Form } from './form';

/** A problem the form finds itself: the field it shows at, and the key of its words. */
export interface Problem {
  field: string;
  key: string;
  values?: Record<string, string | number>;
}

/** A number as the form shows it: as typed in this language ("7,5"); blank for none. */
export const shownNumber = (n: number | null | undefined): string =>
  n === null || n === undefined ? '' : inputNumber(n);

/** A typed number ("7,5" or "7.5"): undefined when blank, NaN when it isn't one. */
export function typed(text: string): number | undefined {
  const raw = text.trim().replace(',', '.');
  if (raw === '') return undefined;
  return /^[-+]?(\d+\.?\d*|\.\d+)$/.test(raw) ? Number(raw) : NaN;
}

/** The form's numbers, each read once, with a problem where one isn't a number or is missing. */
export class Numbers {
  readonly problems: Problem[] = [];
  /** An optional number: null when blank. */
  optional(field: keyof Form & string, text: string): number | null {
    const n = typed(text);
    if (n === undefined) return null;
    if (Number.isNaN(n)) {
      this.problems.push({ field, key: 'editor.problem.number' });
      return null;
    }
    return n;
  }
  /** A number the answer or the goal needs. */
  needed(field: keyof Form & string, text: string): number | null {
    if (typed(text) === undefined) {
      this.problems.push({ field, key: 'editor.problem.needed' });
      return null;
    }
    return this.optional(field, text);
  }
  /** A whole number of days. */
  whole(field: keyof Form & string, text: string): number | null {
    const n = this.needed(field, text);
    if (n !== null && !Number.isInteger(n)) {
      this.problems.push({ field, key: 'editor.problem.whole' });
      return null;
    }
    return n;
  }
}
