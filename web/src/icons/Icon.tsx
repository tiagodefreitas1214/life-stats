// A metric's icon, in the metric's colour. Hidden from screen readers: the metric's name always sits beside it and
// says what it is. A name this version doesn't offer draws nothing.
import { Drawing } from './Drawing';
import { iconShapes } from './icons';

export function Icon({ name, className }: { name: string | null | undefined; className?: string }) {
  const shapes = iconShapes(name);
  return shapes ? <Drawing shapes={shapes} className={'icon' + (className ? ' ' + className : '')} /> : null;
}
