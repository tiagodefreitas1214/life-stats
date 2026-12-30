// The Timeline and its two sides (side.ts): what was going on in your life, so the numbers can be read in context years
// later, and the year goals (goals/). This is what they share: the title, the switch, the search behind its button and one
// row of tags, each side with its own. The form of an event is kept while the other side or another section is open.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { DEFS, events, yearGoals } from '../data';
import { t } from '../i18n';
import { UiIcon } from '../icons/UiIcon';
import type { UiIconName } from '../icons/interface';
import { useSlide } from '../motion';
import { Button, IconButton } from '../parts/Button';
import { Choice } from '../parts/choices';
import { useStore } from '../useStore';
import { showEvent } from './EventCard';
import { countText, shownEvents } from './events';
import { EventsSide } from './EventsSide';
import { pageGoals } from './goals/desk';
import { useGoalDialogs } from './goals/edit/useGoalDialogs';
import { GoalsSide } from './goals/GoalsSide';
import { useGoalMaker } from './goals/make/useGoalMaker';
import { closeGoal, useOpened } from './goals/open';
import { OpenGoal } from './goals/OpenGoal';
import { shownGoals } from './goals/shown';
import { showSide, SIDES, useSide, type Side } from './side';
import { TagFilter, tagsUsed } from './tags';
import { shown as shownEvent, useAskedEvent } from './toEvent';
import { useEventForm } from './useEventForm';
import { useFilter } from './useFilter';

const SIDE_ICONS: Record<Side, UiIconName> = { events: 'milestone', goals: 'flag' };

export function TimelineView({ open }: { open: boolean }) {
  useStore();
  const side = useSide();
  const filters = { events: useFilter(), goals: useFilter() };
  const form = useEventForm(filters.events);
  const maker = useGoalMaker(filters.goals);
  const dialog = useGoalDialogs(filters.goals);
  const search = useRef<HTMLButtonElement>(null);
  const body = useRef<HTMLDivElement>(null);
  useSlide(body, SIDES.indexOf(side));
  // The goals are drawn from the first time they are looked at.
  const [seen, setSeen] = useState(false);
  if (open && side === 'goals' && DEFS && !seen) setSeen(true);
  // Going elsewhere closes the box of a goal, and what was just reached goes to its group.
  const away = !open || side !== 'goals';
  useEffect(() => {
    if (away) pageGoals.leave();
  }, [away]);
  const opened = useOpened();
  const goal = opened ? yearGoals().find((g) => g.goal.id === opened.id) : undefined;
  // An address of a goal that isn't there any more is Timeline's.
  const isGone = DEFS !== null && opened !== null && !goal;
  useEffect(() => {
    if (isGone) void closeGoal();
  }, [isGone]);
  const boxOf = useSyncExternalStore(pageGoals.subscribe, () => pageGoals.get().open?.goal);
  // An event asked for from its goal: every event is shown, and then it comes into view.
  const asksEvent = useAskedEvent();
  const { showAll } = filters.events;
  useEffect(() => {
    if (asksEvent === null || !open) return;
    if (!shownEvents(events, filters.events.query, filters.events.tags).some((e) => e.id === asksEvent)) showAll();
    showEvent(asksEvent);
    shownEvent();
  });
  // Only its button takes the focus to the search: coming to a side where it was left open doesn't.
  const [asked, setAsked] = useState(false);

  if (!DEFS) return null;
  const { searching, query, tags, setQuery, setTags, toggleSearch } = filters[side];
  const goals = yearGoals();
  const shown = {
    events: shownEvents(events, filters.events.query, filters.events.tags),
    goals: shownGoals(goals, filters.goals.query, filters.goals.tags),
  };
  // A box that opens on a goal the filter hides ("Recover") brings every goal back.
  const hidden = boxOf !== undefined && boxOf !== opened?.id && !shown.goals.some((g) => g.goal.id === boxOf);
  if (hidden && shown.goals.length < goals.length) filters.goals.showAll();
  const words =
    side === 'events'
      ? {
          total: events.length,
          shown: shown.events.length,
          used: tagsUsed(events.flatMap((e) => e.tags)),
          count: countText,
          all: t('timeline.all'),
          filter: t('timeline.filter'),
          searchOpen: t('timeline.searchOpen'),
          search: t('timeline.search'),
        }
      : {
          total: goals.length,
          shown: shown.goals.length,
          used: tagsUsed(goals.flatMap((g) => g.tag ?? [])),
          count: (count: number, total: number) => t('yearGoals.countOf', { count, total }),
          all: t('yearGoals.all'),
          filter: t('yearGoals.filter'),
          searchOpen: t('yearGoals.searchOpen'),
          search: t('yearGoals.search'),
        };

  return (
    <div className={'timeline' + (form.isOpen && side === 'events' ? ' has-form' : '')}>
      <div className="ev-main">
        <div className="ev-top">
          <div className="ev-words">
            <h2>{t('timeline.heading')}</h2>
            <span role="status">{words.shown < words.total ? words.count(words.shown, words.total) : null}</span>
          </div>
          <div className="ev-sides">
            <Choice
              label={t('yearGoals.sides')}
              value={side}
              onChange={(to) => {
                setAsked(false);
                showSide(to);
              }}
              options={SIDES.map((value) => ({
                value,
                text: (
                  <>
                    <UiIcon name={SIDE_ICONS[value]} />
                    {t('yearGoals.side.' + value)}
                  </>
                ),
              }))}
            />
          </div>
          {words.total ? (
            <IconButton
              ref={search}
              icon={searching ? 'x' : 'search'}
              label={searching ? t('timeline.searchClose') : words.searchOpen}
              aria-expanded={searching}
              onClick={() => {
                setAsked(true);
                toggleSearch();
              }}
            />
          ) : null}
          {side === 'events' && events.length ? (
            <Button kind="main" icon="plus" className="ev-new" title={t('timeline.new')} onClick={form.openNew}>
              <span>{t('timeline.new')}</span>
            </Button>
          ) : null}
          {side === 'goals' && goals.length ? (
            <Button kind="main" icon="plus" className="ev-new" title={t('goalMaker.new')} onClick={maker.open}>
              <span>{t('goalMaker.new')}</span>
            </Button>
          ) : null}
        </div>
        {searching ? (
          <div className="field ev-search">
            <input
              type="search"
              autoFocus={asked}
              placeholder={words.search}
              aria-label={t('timeline.searchLabel')}
              value={query}
              onChange={(e) => setQuery(e.currentTarget.value)}
              onKeyDown={(e) => {
                if (e.key !== 'Escape') return;
                e.preventDefault();
                toggleSearch();
                search.current?.focus();
              }}
            />
          </div>
        ) : null}
        {words.used.length || tags.length ? (
          <TagFilter label={words.filter} tags={words.used} selected={tags} onChange={setTags} all={words.all} />
        ) : null}
        <div className="ev-side" ref={body}>
          <div className="ev-side" hidden={side !== 'events'}>
            <EventsSide shown={shown.events} acts={form.acts} onNew={form.openNew} skip={open && side === 'goals'} />
          </div>
          {seen ? (
            <div className="ev-side" hidden={side !== 'goals'}>
              <GoalsSide shown={shown.goals} onNew={maker.open} skip={!open || side !== 'goals'} />
            </div>
          ) : null}
        </div>
      </div>
      {form.draw(open && side === 'events')}
      {open ? maker.draw() : null}
      {open ? dialog : null}
      {open && goal ? <OpenGoal key={goal.goal.id} goal={goal} atDone={opened!.atDone} /> : null}
    </div>
  );
}
