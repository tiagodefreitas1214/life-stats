// What Stats is on, above everything it rules (docs/specs/design/stats.md, "Stats, part by part"): the range by name,
// the arrows to the one before or after, the dates it covers, which open the calendar for any other two
// (DatesWindow.tsx), and how the main chart groups its days.
import { useRef, useState } from 'react';
import { today } from '../data';
import { t } from '../i18n';
import { UiIcon } from '../icons/UiIcon';
import { IconButton } from '../parts/Button';
import { Choice } from '../parts/choices';
import type { Gran } from '../stats';
import type { AmountGran } from './amounts';
import { DatesWindow } from './DatesWindow';
import { chooseGran, chooseRange, goToRange, stepFrom } from './place';
import { RANGES, rangeLabel, type NamedRange, type RangeShown } from './range';

const GRANS: readonly Gran[] = ['day', 'week', 'month'];

interface Props {
  shown: RangeShown;
  /** The grouping of the chart now, and those its range has room for. */
  gran: AmountGran;
  offered: readonly Gran[];
}

export function RangeBar({ shown, gran, offered }: Props) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const label = rangeLabel(shown, today());
  // Two dates that are a month, or another range with a name, are that range here too.
  const named = shown.range === 'custom' ? null : shown.range;
  const arrow = (by: -1 | 1) => {
    const to = stepFrom(shown, by);
    return (
      <IconButton
        icon={by < 0 ? 'chevron-left' : 'chevron-right'}
        label={t(by < 0 ? 'range.earlier' : 'range.later')}
        className="is-plain"
        disabled={!to}
        onClick={() => to && goToRange(to)}
      />
    );
  };
  return (
    <div className="rangebar">
      <Choice<NamedRange>
        label={t('range.label')}
        options={RANGES.map((value) => ({ value, text: t('range.' + value) }))}
        value={named}
        onChange={chooseRange}
        // Pressed again from an earlier one: back to the one still running.
        onAgain={chooseRange}
      />
      <div className="rangebar-when">
        {arrow(-1)}
        <button
          ref={button}
          type="button"
          className="btn rangebar-dates"
          aria-haspopup="dialog"
          aria-expanded={open}
          title={t('range.pick')}
          onClick={() => setOpen(!open)}
        >
          <UiIcon name="calendar-days" />
          <span aria-live="polite">{label}</span>
        </button>
        {arrow(1)}
      </div>
      <Choice<AmountGran>
        label={t('range.groupBy')}
        // By year only where even the months have no room: nobody picks it, but it is what the chart shows.
        options={[...GRANS, ...(gran === 'year' ? [gran] : [])].map((value) => ({
          value,
          text: t('range.by.' + value),
          disabled: value !== gran && !offered.some((g) => g === value),
        }))}
        value={gran}
        onChange={(value) => value !== 'year' && chooseGran(value)}
      />
      {open ? <DatesWindow opener={button} shown={shown} onClose={() => setOpen(false)} /> : null}
    </div>
  );
}
