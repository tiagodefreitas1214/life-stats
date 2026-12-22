// What every screen of the creator is given: the form, how to change it, the problems at its fields, today, and how
// to go on to the next screen.
import type { Day } from '../model/types';
import type { Problems } from './fields';
import type { Form } from './form';

export interface ScreenProps {
  form: Form;
  change: (patch: Partial<Form>) => void;
  problems: Problems;
  today: Day;
  onNext: () => void;
}
