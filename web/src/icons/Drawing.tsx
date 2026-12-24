// A Lucide icon drawn inline from its shapes, in the text's colour (`currentColor`) and hidden from screen readers:
// what stands beside it, or the name of its button, says what it is. Used by Icon.tsx and UiIcon.tsx.
import type { Shape } from './icons';

/** The SVG attributes every Lucide file has on its root (icons.test.ts checks it), in React's spelling. */
const ROOT = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const;

export function Drawing({ shapes, className, name }: { shapes: Shape[]; className: string; name?: string }) {
  return (
    <svg className={className} data-icon={name} aria-hidden="true" focusable="false" {...ROOT}>
      {shapes.map(({ tag: Tag, attrs }, k) => (
        <Tag key={k} {...attrs} />
      ))}
    </svg>
  );
}
