// What the Log says once a row closed without storing what it held, or once an answer was cleared, each in the message
// bar with the way back: "Recover" opens the day and the row again with the number in it, still not stored; Undo brings
// back exactly what was cleared. The session tells the page (App.tsx hands these to setDayUi). No DOM but the focus.
import { DEFS, isArchived, shownList } from '../data';
import { t } from '../i18n';
import { versionOn } from '../metrics/defs';
import { isOpenView, showView } from '../nav';
import { ALL_LISTS } from '../repository/rules';
import { checkAnswer } from '../repository/save';
import type { Cleared } from '../repository/types';
import { closeNotice, named, showNotice } from '../shell/notice';
import { chooseList } from './lists';
import { cardOf, howAnswered } from './model';
import { goDay, openRow, undoClear, type Unsaved } from './session';
import { showCard } from './showCard';

const nameOf = (metric: string): string => DEFS?.metrics.find((d) => d.metric.id === metric)?.metric.name ?? '';

/** "6.25 wasn't saved in Diet · Recover". */
export function sayUnsaved(lost: Unsaved) {
  const name = nameOf(lost.metric);
  const values = { answer: lost.said };
  showNotice(named(lost.answer === null ? 'log.notCleared' : 'log.notKept', name, values), {
    word: t('log.recover'),
    label: t('log.recoverLabel', { ...values, name }),
    run: () => recover(lost),
  });
}

/**
 * Whether the row can hold the answer again: its metric may have been archived or measured another way since, and a yes
 * or no that is only a tick has no row to open.
 */
function fits({ day, metric, answer }: Unsaved): boolean {
  const def = DEFS?.metrics.find((d) => d.metric.id === metric);
  const card = def && !isArchived(def) ? cardOf(def, day) : null;
  if (!def || !card || howAnswered(card) === 'tick') return false;
  if (answer === null) return true;
  try {
    checkAnswer(def, versionOn(def, day)!, day, answer);
    return true;
  } catch {
    return false;
  }
}

/** Back to the Log, on that day, with the row open and the answer in it as it was left: not stored. */
async function recover(lost: Unsaved): Promise<void> {
  const { day, metric, answer, said } = lost;
  if (!fits(lost)) {
    showNotice(named('log.cantRecover', nameOf(metric), { answer: said }));
    return;
  }
  closeNotice();
  if (!isOpenView('today')) await showView('today');
  if (!(await goDay(day))) return;
  // A list that hides it gives way to "All", as "Next" does.
  const list = shownList();
  if (list && !list.metrics.includes(metric)) chooseList(ALL_LISTS);
  openRow(metric, answer);
  showCard(metric);
}

/** "7.5 was cleared in Diet · Undo". */
export function sayCleared(cleared: Cleared, said: string) {
  const name = nameOf(cleared.metric);
  showNotice(named('log.cleared', name, { answer: said }), {
    label: t('log.undoClear', { answer: said, name }),
    run: async () => {
      try {
        await undoClear(cleared);
        showNotice(named('log.clearUndone', name, { answer: said }));
      } catch (e) {
        showNotice([{ text: t('lifecycle.notChanged', { message: e instanceof Error ? e.message : String(e) }) }]);
      }
    },
  });
}
