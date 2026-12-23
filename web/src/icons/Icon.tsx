// A metric's icon, drawn inline from its Lucide file in the text's colour (`currentColor`). Hidden from screen
// readers: the metric's name always sits beside it and says what it is. A name this version doesn't offer draws
// nothing.
import { iconShapes } from './icons';

/** The SVG attributes every Lucide file has on its root (icons.test.ts checks it), in React's spelling. */
const ROOT = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const;

export function Icon({ name, className }: { name: string | null | undefined; className?: string }) {
  const shapes = iconShapes(name);
  if (!shapes) return null;
  return (
    <svg className={'icon' + (className ? ' ' + className : '')} aria-hidden="true" focusable="false" {...ROOT}>
      {shapes.map(({ tag: Tag, attrs }, k) => (
        <Tag key={k} {...attrs} />
      ))}
    </svg>
  );
}
