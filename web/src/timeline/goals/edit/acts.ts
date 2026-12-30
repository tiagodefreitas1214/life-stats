// What the choices of a year goal's menu do (docs/specs/design/goals.md, "Changing a goal, and its end"), wherever they are:
// goals/acts.ts says which ones each goal has. Edit and History open their dialog; abandoning a goal and taking it up are done
// at once, and so is a delete once its one question is answered. Each says so with Undo, which is its opposite. No DOM.
import { events, goalReading, putYearGoal, repository, setEvents, setYearGoals, yearGoals } from '../../../data';
import { dayErased } from '../../../editor/lifecycle';
import { problemOf } from '../../../editor/say';
import type { GoalAct } from '../../../goals/acts';
import { t } from '../../../i18n';
import type { UiIconName } from '../../../icons/interface';
import { ask } from '../../../parts/ask';
import { ERASE_WAIT_DAYS } from '../../../repository/erase';
import type { YearGoal } from '../../../repository/types';
import type { Piece } from '../../../editor/entries';
import { named, showNotice } from '../../../shell/notice';
import { shortDate } from '../../../util';
import { pageGoals } from '../desk';
import { closeGoal, openedGoal } from '../open';
import { showGoalCard } from '../showCard';
import { openDialog } from './open';

export const ACT_ICONS: Readonly<Record<GoalAct, UiIconName>> = {
  edit: 'square-pen',
  history: 'rotate-ccw-clock',
  abandon: 'circle-pause',
  take_up: 'circle-play',
  delete: 'trash',
};

const find = (id: string) => yearGoals().find((g) => g.goal.id === id);

export async function doAct(act: GoalAct, id: string): Promise<void> {
  // A box left open closes, and what was pressed before is written first.
  pageGoals.closeBox();
  await pageGoals.settled();
  if (act === 'delete') return askDelete(id);
  if (act !== 'edit' && act !== 'history') return changeNow(id, act);
  if (openedGoal() === id) await closeGoal();
  await openDialog(act, id);
}

// ------------------------------------------------------------ done at once

/** What is done at once to a goal: each is undone by its opposite. */
export type AtOnce = 'abandon' | 'take_up' | 'delete' | 'restore';
const OPPOSITE: Readonly<Record<AtOnce, AtOnce>> = {
  abandon: 'take_up',
  take_up: 'abandon',
  delete: 'restore',
  restore: 'delete',
};

/** A goal as the Repository left it, with the events read again: its own can have come, gone or moved. */
export async function putChanged(goal: YearGoal): Promise<void> {
  setEvents(await repository().listEvents());
  putYearGoal(goal);
}

async function carryOut(id: string, act: AtOnce): Promise<void> {
  const repo = repository();
  if (act === 'abandon' || act === 'take_up') return putChanged(await repo.setYearGoalAbandoned(id, act === 'abandon'));
  if (act === 'delete') await repo.deleteYearGoal(id);
  else await repo.restoreYearGoal(id);
  setEvents(await repo.listEvents());
  setYearGoals(await repo.getYearGoals());
}

/** What was done, in words. One taken up when its term is already over says how it is now. */
function didSaid(id: string, name: string, act: AtOnce): Piece[] {
  if (act !== 'take_up')
    return named('goalEdit.did.' + act, name, act === 'delete' ? { day: shortDate(dayErased()) } : {});
  const now = find(id);
  return named('goalEdit.did.takeUp.' + (now ? goalReading(now).group : 'active'), name);
}

/** Does it and says so, with Undo in reach of the keyboard: what was pressed is gone, or says something else. */
export async function changeNow(id: string, act: AtOnce, name = find(id)?.goal.name ?? ''): Promise<void> {
  const failed = (e: unknown) => showNotice([{ text: t('lifecycle.notChanged', { message: problemOf(e) }) }]);
  try {
    await carryOut(id, act);
  } catch (e) {
    return failed(e);
  }
  const back = OPPOSITE[act];
  const undo = async () => {
    try {
      await carryOut(id, back);
      showNotice(didSaid(id, name, back));
      if (openedGoal() !== id) showGoalCard(id);
    } catch (e) {
      failed(e);
    }
  };
  showNotice(didSaid(id, name, act), { label: t('lifecycle.undoLabel', { name }), run: undo }, true);
}

/** The one question before a delete: no name to type, since abandoning or reaching it was already a step before. */
async function askDelete(id: string): Promise<void> {
  const { name } = find(id)!.goal;
  const hasEvent = events.some((e) => e.goal === id);
  const yes = await ask({
    title: t('goalEdit.delete.title'),
    text: t(hasEvent ? 'goalEdit.delete.textEvent' : 'goalEdit.delete.text', { name, days: ERASE_WAIT_DAYS }),
    names: [name],
    action: t('goalEdit.delete.action'),
  });
  if (yes) await changeNow(id, 'delete', name);
}
