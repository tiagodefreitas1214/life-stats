// What a day with nothing logged is, in words: the same in the history, in what an edit will do and on screen 4. No DOM.
import { t } from '../i18n';
import type { BlankRule } from '../metrics/blank';
import { noneLevelOn, versionOn, type MetricDef } from '../metrics/defs';
import type { Day } from '../model/types';
import { numText } from '../util';

/**
 * What a default counts as on `day`: “no”, 0 (an imported file can hold another number, `empty`) or the first level,
 * the one with the lowest score then, by its name.
 */
export function countsAs(def: MetricDef, day: Day, empty = versionOn(def, day)?.empty_value ?? null): string {
  const v = versionOn(def, day);
  if (v?.type === 'level') return t('blankDay.quoted', { name: noneLevelOn(def, day)?.name ?? '' });
  if (v?.type === 'bool' || !v) return t('blankDay.no');
  return empty ? numText(v, empty) : '0';
}

/** "stays blank", "counts as 0", "required". */
export const blankDayWords = (is: BlankRule, def: MetricDef, day: Day, empty?: number | null): string =>
  t('blankDay.is.' + is, { as: is === 'default' ? countsAs(def, day, empty) : '' });
