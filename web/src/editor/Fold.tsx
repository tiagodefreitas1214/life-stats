// What most metrics never change, behind a button: "Limits and step", "Colour, first day and more". It opens by itself
// while something in it is wrong or the edit does something there, and then stays open: what is being fixed never
// closes under the user.
import { useContext, useId, useState, type ReactNode } from 'react';
import { UiIcon } from '../icons/UiIcon';
import { Button } from '../parts/Button';
import { NotesContext, type Problems } from './fields';

interface FoldProps {
  /** The fields in it. */
  fields: readonly string[];
  label: string;
  problems: Problems;
  /** Its own card, when it isn't inside one. */
  card?: boolean;
  children: ReactNode;
}

export function Fold({ fields, label, children, problems, card = false }: FoldProps) {
  const notes = useContext(NotesContext);
  const wrong = fields.some((f) => problems.get(f)?.length);
  const [open, setOpen] = useState(() => fields.some((f) => notes.get(f)?.length));
  const id = useId();
  if (wrong && !open) setOpen(true);
  return (
    <>
      <Button kind="text" className="cr-limits" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        {label}
        <UiIcon name="chevron-down" />
      </Button>
      <div id={id} className={card ? 'surface cr-details cr-limits-body' : 'cr-limits-body'} hidden={!open}>
        {children}
      </div>
    </>
  );
}
