// The six ideas a goal can start from: each has its kind, its icon and its tag, and never a number or a unit of ours
// (docs/specs/design/goals.md, "Making a goal"). Their words are `goalMaker.idea.<key>`.
import type { IconName } from '../../../icons/icons';
import type { YearGoalKind } from '../../../model/types';

interface Idea {
  kind: YearGoalKind;
  icon: IconName;
  /** A built-in tag's key. */
  tag: string;
}

export const IDEAS = {
  save: { kind: 'sum', icon: 'piggy-bank', tag: 'money' },
  race: { kind: 'once', icon: 'person-running', tag: 'sport' },
  places: { kind: 'checklist', icon: 'plane', tag: 'travel' },
  weight: { kind: 'value', icon: 'weight', tag: 'body' },
  language: { kind: 'once', icon: 'languages', tag: 'languages' },
  mark: { kind: 'average', icon: 'graduation-cap', tag: 'study' },
} as const satisfies Record<string, Idea>;
export type IdeaKey = keyof typeof IDEAS;
export const IDEA_KEYS = Object.keys(IDEAS) as IdeaKey[];
