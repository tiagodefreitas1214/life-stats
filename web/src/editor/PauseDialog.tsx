// The pause's sheet (design/creator.md, "History, deleting and pausing"): how long, with one press, or its first and
// last day, both inside it; under them the day it comes back, and what is logged meanwhile. When a metric in it has a
// "None at all" goal, that a slip logged on a paused day still counts. Pause does it at once; the message that says so
// offers Undo.
import { useId, useState } from 'react';
import { today } from '../data';
import { t } from '../i18n';
import { Button } from '../parts/Button';
import { Chip } from '../parts/choices';
import { DateField } from '../parts/DateField';
import { isDay } from '../parts/readDate';
import { Sheet } from '../parts/Sheet';
import { named } from '../shell/notice';
import { closeEditor, type PauseOpen } from './open';
import {
  comesBack,
  hasSlipGoal,
  kindOf,
  lastDayOf,
  metricsIn,
  PAUSE_LENGTHS,
  pauseNow,
  type PauseLength,
} from './pause';
import { Words } from './Words';

export function PauseDialog({ open }: { open: PauseOpen }) {
  const { scope, name } = open.for;
  const now = today();
  const form = useId();
  /** The length chosen, which the last day follows; null once that day was picked by itself. */
  const [length, setLength] = useState<PauseLength | null>('week');
  const [from, setFrom] = useState(now);
  const [to, setTo] = useState<string>(() => lastDayOf('week', now));
  const kind = kindOf(scope);
  const badFrom = !isDay(from) || from > now;
  const badTo = !!to && (!isDay(to) || (!badFrom && to < from));
  const wrong = badFrom || badTo;

  const choose = (next: PauseLength) => {
    // "Today" is today, whatever day was there; the others start on the day that is.
    const first = next === 'today' || badFrom ? now : from;
    setLength(next);
    setFrom(first);
    setTo(lastDayOf(next, first));
  };
  const startOn = (day: string) => {
    setFrom(day);
    if (length === 'today' && day !== now) setLength(null);
    else if (length && isDay(day)) setTo(lastDayOf(length, day));
  };
  const endOn = (day: string) => {
    setTo(day);
    setLength(day ? null : 'open');
  };

  return (
    <Sheet
      title={
        kind === 'everything' ? t('pause.title.everything') : <Words pieces={named('pause.title.' + kind, name)} />
      }
      sub={t('pause.sub')}
      onClose={closeEditor}
      foot={
        <Button kind="main" type="submit" form={form} disabled={wrong}>
          {t('pause.confirm')}
        </Button>
      }
    >
      <form
        id={form}
        className="pausing"
        onSubmit={(e) => {
          e.preventDefault();
          if (wrong) return;
          closeEditor();
          void pauseNow(open.for, from, to || null, open.options);
        }}
      >
        {kind === 'metric' ? null : <p>{t('pause.which', { count: metricsIn(scope).length })}</p>}
        <div className="lengths" role="group" aria-label={t('pause.howLong')}>
          {PAUSE_LENGTHS.map((l) => (
            <Chip key={l} on={length === l} onClick={() => choose(l)}>
              {t('pause.length.' + l)}
            </Chip>
          ))}
        </div>
        <div className="fromto">
          <DateField
            label={t('pause.from')}
            value={from}
            onChange={startOn}
            today={now}
            max={now}
            hint={t('pause.fromHint')}
            problem={from ? null : t('pause.badFrom')}
          />
          <DateField
            label={t('pause.to')}
            value={to}
            onChange={endOn}
            today={now}
            min={badFrom ? undefined : from}
            toCome
            placeholder={t('pause.length.open')}
            hint={t('pause.toHint')}
          />
        </div>
        <p className="hint" aria-live="polite">
          {wrong ? null : comesBack(kind, to || null) + ' ' + t('pause.meanwhile')}
        </p>
        {hasSlipGoal(scope) ? <p className="hint">{t('pause.slips')}</p> : null}
      </form>
    </Sheet>
  );
}
