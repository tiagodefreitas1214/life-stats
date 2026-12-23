// A colour chosen among the set (colors.ts): a first choice for "no colour of its own" (the category's colour, or one
// by its place), then the colours as native radio buttons, each a swatch named for a screen reader, so Tab reaches the
// group once and the arrow keys move between them. Screen 4's colour, a new category's, and a category's in Settings.
import type { CSSProperties, ReactNode } from 'react';
import { COLORS, colorLabel, colorVar } from '../colors';

interface ColorChoiceProps {
  /** The radio group's name: one per group on the page. */
  name: string;
  legend: string;
  value: string | null;
  onChange: (color: string | null) => void;
  /** The first choice, for no colour of its own: its words, and the colour it gives as CSS. */
  none: { label: string; color: string };
  /** What is said under it: the field's problems. */
  children?: ReactNode;
  className?: string;
}

const swatch = (color: string) => ({ '--swatch': color }) as CSSProperties;

export function ColorChoice({ name, legend, value, onChange, none, children, className = '' }: ColorChoiceProps) {
  return (
    <fieldset className={'ed-field ed-colors ' + className}>
      <legend>{legend}</legend>
      <div className="ed-colorgrid">
        <label className="ed-color none" style={swatch(none.color)}>
          <input type="radio" name={name} checked={value === null} onChange={() => onChange(null)} />
          <i aria-hidden="true" />
          <span>{none.label}</span>
        </label>
        {COLORS.map((c) => (
          <label key={c} className="ed-color" title={colorLabel(c)} style={swatch(colorVar(c))}>
            <input type="radio" name={name} checked={value === c} onChange={() => onChange(c)} />
            <i aria-hidden="true" />
            <span className="vh">{colorLabel(c)}</span>
          </label>
        ))}
      </div>
      {children}
    </fieldset>
  );
}
