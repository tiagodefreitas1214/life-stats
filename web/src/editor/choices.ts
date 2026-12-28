// What a metric's menu and a category's offer (design.md, "Menus"): one place decides each, so the menu is the same
// wherever it opens. Nothing is asked first for what a message can undo; what opens a dialog ends in "…". No DOM, but
// for the way to the category's rows in Settings.
import { activeGroups, DEFS, isOther, isSkippedAlone, type CategoryWithSlot } from '../data';
import { t } from '../i18n';
import { askMetricAgain, skipMetricNow } from '../log/skipping';
import { openInStats } from '../log/toStats';
import type { MetricDef } from '../metrics/defs';
import type { ReadingKind } from '../metrics/reading';
import type { MenuItem } from '../parts/Menu';
import { showMetricsOf } from '../settings/showMetricsOf';
import { askDelete, changeCategoryNow, changeNow } from './lifecycle';
import { openCategory, openCreator, openEditor, openHistory, openPause } from './open';
import { metricsIn, pausedToday, resumeNow, type PauseFor } from './pause';

/** What a day reads as when nothing is logged on it and it is still asked for: what Skip can be offered on. */
const ASKED: ReadonlySet<ReadingKind> = new Set(['default', 'last', 'blank', 'unanswered']);

/** What puts a row one place up or down, in Settings; without one, it can't go further. */
export interface Moves {
  up?: () => void;
  down?: () => void;
}
const moveItems = ({ up, down }: Moves): MenuItem[] => [
  ...(up ? [{ icon: 'arrow-up', text: t('menu.up'), onPick: up } as const] : []),
  ...(down ? [{ icon: 'arrow-down', text: t('menu.down'), onPick: down } as const] : []),
];

/** A metric's pause: one metric, named. */
export const forMetric = (def: MetricDef): PauseFor => ({ scope: { metric: def.metric.id }, name: def.metric.name });

/** "Pause…", or "Resume" at once when `paused`. */
const pauseOr = (f: PauseFor, paused: boolean, text: string, back: () => void): MenuItem =>
  paused
    ? { icon: 'circle-play', text: t('pause.resume'), onPick: () => void resumeNow(f, { focusAfterUndo: back }) }
    : { icon: 'circle-pause', text, onPick: () => openPause({ for: f, options: { focusAfterUndo: back } }) };

/**
 * A metric's choices. On the Log, `on` is the open day and how it reads: skipping, or asking again, is of a day. In
 * Settings there is no day, and its `moves` put it in order. `back` gives the focus back to its menu once an Undo has
 * brought its row back.
 */
export function metricChoices(
  def: MetricDef,
  { on, moves = {} }: { on?: { day: string; kind: ReadingKind }; moves?: Moves },
  back: () => void,
): MenuItem[] {
  const { id, name } = def.metric;
  // A logged value wins over a skip, and a paused day isn't asked for: Skip is offered only on a day still asked for.
  const skip: MenuItem[] = !on
    ? []
    : isSkippedAlone(on.day, id)
      ? [{ icon: 'undo-2', text: t('log.askAgain'), onPick: () => void askMetricAgain(on.day, id, name).then(back) }]
      : ASKED.has(on.kind)
        ? [
            {
              icon: 'skip-forward',
              text: t('log.skip'),
              hint: t('log.skipHint'),
              onPick: () => void skipMetricNow(on.day, id, name).then(back),
            },
          ]
        : [];
  return [
    { icon: 'square-pen', text: t('log.edit'), onPick: () => void openEditor(id) },
    { icon: 'rotate-ccw-clock', text: t('history.open'), onPick: () => void openHistory(id) },
    { icon: 'chart-line', text: t('menu.inStats'), onPick: () => void openInStats(def) },
    ...skip,
    ...moveItems(moves),
    pauseOr(forMetric(def), pausedToday(def), t('pause.menu'), back),
    {
      icon: 'archive',
      text: t('lifecycle.archive'),
      onPick: () => void changeNow(def, 'archive', { focus: true, focusAfterUndo: back }),
    },
    {
      icon: 'trash',
      text: t('menu.delete'),
      danger: true,
      onPick: () => void askDelete({ metric: id }, { focusAfterUndo: back }),
    },
  ];
}

/** How many metrics in use a category holds, as its menu says. */
export const metricsOf = (cat: CategoryWithSlot): number =>
  activeGroups().find((g) => g.cat.key === cat.key)?.metrics.length ?? 0;

/**
 * A category's choices. In Settings its `moves` put it in order, where its metrics already are; from the Log a choice leads
 * there. "Other" is never archived or deleted; one that no row stores (id null) can't be renamed or paused either.
 */
export function categoryChoices(cat: CategoryWithSlot, back: () => void, moves?: Moves): MenuItem[] {
  const row = DEFS?.categories.find((c) => c.id === cat.id);
  const other = !row || isOther(row);
  const add: MenuItem = {
    icon: 'plus',
    text: t('menu.newHere'),
    // A metric in "Other" has no category.
    onPick: () => void openCreator('', { category: other ? null : row.id }),
  };
  const order: MenuItem[] = moves
    ? moveItems(moves)
    : [{ icon: 'layout-list', text: t('menu.order'), onPick: () => void showMetricsOf(cat) }];
  if (!row) return [add, ...order];
  const scope = { category: row.id };
  const metrics = metricsIn(scope);
  const paused = metrics.every(pausedToday);
  return [
    add,
    { icon: 'square-pen', text: t('menu.nameAndColour'), onPick: () => openCategory(row.id) },
    ...order,
    // With no metric in it there is nothing to pause.
    ...(metrics.length ? [pauseOr({ scope, name: cat.label }, paused, t('menu.pauseCategory'), back)] : []),
    ...(other
      ? []
      : ([
          {
            icon: 'archive',
            text: t('menu.archiveCategory'),
            onPick: () => void changeCategoryNow(row.id, 'archive', { focus: true, focusAfterUndo: back }),
          },
          {
            icon: 'trash',
            text: t('menu.delete'),
            danger: true,
            onPick: () => void askDelete({ category: row.id }, { focusAfterUndo: back }),
          },
        ] satisfies MenuItem[])),
  ];
}
