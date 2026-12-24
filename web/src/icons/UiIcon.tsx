// One of the interface's icons, in the colour of the text around it. Alone in a button, the button has a name of its
// own (`aria-label`); only the signs everyone knows stand alone (design.md, "Icons"). `lead`: it comes before a word.
import { Drawing } from './Drawing';
import { uiIconShapes, type UiIconName } from './interface';

export function UiIcon({ name, lead, className }: { name: UiIconName; lead?: boolean; className?: string }) {
  const classes = 'ui-icon' + (lead ? ' lead' : '') + (className ? ' ' + className : '');
  return <Drawing shapes={uiIconShapes(name)} className={classes} name={name} />;
}
