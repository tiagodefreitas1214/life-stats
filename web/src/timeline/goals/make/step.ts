// What every step of making a year goal is given: the form, how to change it, the problems at its fields, today and how to
// go on to the next step.
import type { Problems } from '../../../editor/fields';
import type { Day } from '../../../model/types';
import type { YearGoal } from '../../../repository/types';
import type { GoalForm } from './form';

export interface StepProps {
  form: GoalForm;
  /** A part of the form, or the form after a change that brings others. */
  change: (to: Partial<GoalForm> | ((form: GoalForm) => GoalForm)) => void;
  problems: Problems;
  today: Day;
  /** The goal as it would be saved; null while something in it is wrong. */
  goal: YearGoal | null;
  onNext: () => void;
}
