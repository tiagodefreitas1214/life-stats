// What every screen of the creator and the editor is given: the form, how to change it, the problems at its fields,
// today, how to go on to the next screen, and, editing, the choices the edit needs besides the form.
import type { Day } from '../model/types';
import type { EditChoices } from '../repository/types';
import type { Problems } from './fields';
import type { Form } from './form';

/** Editing a metric: from when, the unit question, the order question; and whether anything is logged for it. */
export interface EditProps {
  choices: EditChoices;
  choose: (patch: Partial<EditChoices>) => void;
  hasValues: boolean;
}

export interface ScreenProps {
  form: Form;
  change: (patch: Partial<Form>) => void;
  problems: Problems;
  today: Day;
  onNext: () => void;
  /** Null for a new metric. */
  edit: EditProps | null;
}
