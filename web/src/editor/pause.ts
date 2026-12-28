// Pausing and resuming from the page (step 5.11a): through the repository (one transaction, a History entry for each
// metric it changes, repository/pauses.ts), the Log's day saved first, and the definitions read again. Each is done
// at once once asked; the message says what was done, how many were left as they were, and offers Undo, which puts the
// pause rows back as they were. The pause's questions (from, until) are PauseDialog.tsx. No DOM.
import { DEFS, repository, setDefinitions, today } from '../data';
import { t } from '../i18n';
import { flushSave } from '../log/session';
import { goalOn, type MetricDef } from '../metrics/defs';
import type { Day, MetricPauseRow } from '../model/types';
import type { PauseResult, PauseScope } from '../repository/types';
import { named, showNotice } from '../shell/notice';
import { addMonths } from '../parts/month';
import { addDays, dayDate, shortDate } from '../util';
import type { Piece } from './entries';

/** What a pause or a resume is for, as the page names it: a metric's or a category's name, or none for everything. */
export interface PauseFor {
  scope: PauseScope;
  name: string;
}

const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e));
const said = (text: string): Piece[] => [{ text }];

/** The live pause of `def` that covers `day`, or null. */
export function pauseOn(def: MetricDef, day: Day): MetricPauseRow | null {
  return (
    def.pauses.find((p) => p.deleted_at === null && p.from_day <= day && (p.to_day === null || p.to_day >= day)) ?? null
  );
}

/** True when a live pause covers today: Resume is offered. */
export const pausedToday = (def: MetricDef): boolean => pauseOn(def, today()) !== null;

/** The active metrics a scope is for, as the repository counts them (repository/pauses.ts). */
export function metricsIn(scope: PauseScope): MetricDef[] {
  const active = (DEFS?.metrics ?? []).filter((d) => d.metric.state !== 'archived');
  if ('metric' in scope) return active.filter((d) => d.metric.id === scope.metric);
  if ('everything' in scope) return active;
  const row = DEFS?.categories.find((c) => c.id === scope.category);
  if (!row) return [];
  const live = new Set(DEFS?.categories.map((c) => c.id));
  return active.filter((d) =>
    row.key === 'other'
      ? d.metric.category_id === null || d.metric.category_id === row.id || !live.has(d.metric.category_id)
      : d.metric.category_id === row.id,
  );
}

/** True when a metric in scope has a "none at all" goal today: the pause's question says how its slips count. */
export const hasSlipGoal = (scope: PauseScope): boolean =>
  metricsIn(scope).some((d) => goalOn(d, today())?.direction === 'none');

/** How long a pause can be with one press. The first and the last day are inside it. */
export const PAUSE_LENGTHS = ['today', 'week', 'month', 'open'] as const;
export type PauseLength = (typeof PAUSE_LENGTHS)[number];

/** The last day of a pause of that length from `from`; '' for one with no end. */
export function lastDayOf(length: PauseLength, from: Day): Day | '' {
  if (length === 'open') return '';
  if (length === 'today') return from;
  return addDays(length === 'week' ? addDays(from, 7) : addMonths(from, 1), -1);
}

/** What happens after a pause up to `to` (null: with no end): the day it comes back, unless that is over already. */
export function comesBack(kind: PauseKind, to: Day | null): string {
  if (to === null) return t('pause.back.open');
  const now = today();
  if (to < now) return t('pause.back.over');
  return t('pause.back.' + (kind === 'metric' ? 'one' : 'several'), { day: dayDate(addDays(to, 1), now) });
}

/** The days of a pause in words: "until 5 Jan", "until you resume it", "from 1 Dec to 5 Dec"… */
export function spanWords(from: Day, to: Day | null): string {
  const past = from < today();
  if (to === null) return past ? t('pause.span.fromOpen', { from: shortDate(from) }) : t('pause.span.open');
  return past
    ? t('pause.span.fromTo', { from: shortDate(from), to: shortDate(to) })
    : t('pause.span.until', { to: shortDate(to) });
}

export type PauseKind = 'metric' | 'category' | 'everything';
export const kindOf = (scope: PauseScope): PauseKind =>
  'metric' in scope ? 'metric' : 'category' in scope ? 'category' : 'everything';

/** The words of what was done, by what it was for and how many it changed or left. */
function doneWords(f: PauseFor, action: 'pause' | 'resume', r: PauseResult, span: string): Piece[] {
  const kind = kindOf(f.scope);
  if (!r.changed.length) {
    const key = 'pause.nothing.' + action + '.' + kind;
    return kind === 'everything' ? said(t(key)) : named(key, f.name);
  }
  const key = 'pause.did.' + action + '.' + kind;
  const words =
    kind === 'everything'
      ? said(t(key, { count: r.changed.length, span }))
      : named(key, f.name, {
          count: r.changed.length,
          span,
        });
  if (!r.already.length || kind === 'metric') return words;
  return [...words, { text: ' ' + t('pause.already.' + action, { count: r.already.length }) }];
}

/** Carry out a pause, a resume or an undo, then read the definitions again. */
async function run(job: () => Promise<PauseResult>): Promise<PauseResult> {
  await flushSave();
  const result = await job();
  setDefinitions(await repository().getDefinitions());
  return result;
}

/** Undo in the message: the pause rows back as they were, said once done. */
function undoOf(result: PauseResult, action: 'pause' | 'resume', focusAfterUndo?: () => void) {
  return {
    label: t('pause.undo.' + action),
    run: async () => {
      try {
        await run(() => repository().undoPause(result));
        showNotice(said(t('pause.undone.' + action)));
        if (focusAfterUndo) requestAnimationFrame(focusAfterUndo);
      } catch (e) {
        showNotice(said(t('lifecycle.notChanged', { message: messageOf(e) })));
      }
    },
  };
}

/**
 * Pause what `f` is for, from `from` to `to` (null: until resumed), and say so, with Undo. Answers false when the
 * repository refused it, with the reason in the message.
 */
export async function pauseNow(
  f: PauseFor,
  from: Day,
  to: Day | null,
  options: { focusAfterUndo?: () => void } = {},
): Promise<boolean> {
  let result: PauseResult;
  try {
    result = await run(() => repository().pause(f.scope, from, to));
  } catch (e) {
    showNotice(said(t('lifecycle.notChanged', { message: messageOf(e) })));
    return false;
  }
  const words = doneWords(f, 'pause', result, spanWords(from, to));
  showNotice(words, result.changed.length ? undoOf(result, 'pause', options.focusAfterUndo) : null, true);
  return true;
}

/** Resume what `f` is for, from today, and say so, with Undo. */
export async function resumeNow(f: PauseFor, options: { focusAfterUndo?: () => void } = {}): Promise<boolean> {
  let result: PauseResult;
  try {
    result = await run(() => repository().resume(f.scope));
  } catch (e) {
    showNotice(said(t('lifecycle.notChanged', { message: messageOf(e) })));
    return false;
  }
  const words = doneWords(f, 'resume', result, '');
  showNotice(words, result.changed.length ? undoOf(result, 'resume', options.focusAfterUndo) : null, true);
  return true;
}
