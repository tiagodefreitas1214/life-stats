// Skipping from the Log (step 5.11b): a whole day, one mark for the day, or one metric's day; and asking for either
// again. Skip means "it wasn't due, or I couldn't"; No or 0 means "I didn't do it". The open day's answers are saved
// first, each change goes through the repository, and the message that says so offers Undo. A logged value always
// wins over a skip. No DOM.
import { repository, setSkipped } from '../data';
import { t } from '../i18n';
import type { Piece } from '../editor/entries';
import type { Skip } from '../repository/types';
import { named, showNotice } from '../shell/notice';
import { longDate } from '../util';
import { flushSave } from './session';

const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** One change of the skips, said with Undo (the opposite change); false when the repository refused it. */
async function change(
  send: () => Promise<Skip[]>,
  words: Piece[],
  undo: { label: string; send: () => Promise<Skip[]>; words: Piece[] },
): Promise<boolean> {
  await flushSave();
  try {
    setSkipped(await send());
  } catch (e) {
    showNotice([{ text: t('lifecycle.notChanged', { message: messageOf(e) }) }]);
    return false;
  }
  showNotice(words, {
    label: undo.label,
    run: async () => {
      try {
        setSkipped(await undo.send());
        showNotice(undo.words);
      } catch (e) {
        showNotice([{ text: t('lifecycle.notChanged', { message: messageOf(e) }) }]);
      }
    },
  });
  return true;
}

const said = (text: string): Piece[] => [{ text }];

/** Skip the whole day: every metric with nothing logged on it reads skipped. */
export function skipDayNow(day: string) {
  const date = longDate(day);
  return change(() => repository().skipDays([day]), said(t('log.skippedDay', { date })), {
    label: t('log.undoSkip'),
    send: () => repository().unskipDay(day),
    words: said(t('log.unskippedDay', { date })),
  });
}

/** Ask for the whole day again. */
export function askDayAgain(day: string) {
  const date = longDate(day);
  return change(() => repository().unskipDay(day), said(t('log.unskippedDay', { date })), {
    label: t('log.undoAskAgain'),
    send: () => repository().skipDays([day]),
    words: said(t('log.skippedDay', { date })),
  });
}

/** Skip one metric's day. */
export function skipMetricNow(day: string, id: string, name: string) {
  const date = longDate(day);
  return change(() => repository().skip(day, [id]), named('log.skippedOne', name, { date }), {
    label: t('log.undoSkip'),
    send: () => repository().unskip(day, id),
    words: named('log.unskippedOne', name, { date }),
  });
}

/** Ask for one metric's day again. */
export function askMetricAgain(day: string, id: string, name: string) {
  const date = longDate(day);
  return change(() => repository().unskip(day, id), named('log.unskippedOne', name, { date }), {
    label: t('log.undoAskAgain'),
    send: () => repository().skip(day, [id]),
    words: named('log.skippedOne', name, { date }),
  });
}
