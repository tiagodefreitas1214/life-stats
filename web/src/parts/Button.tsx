// The app's buttons (design.md, "Parts and movement"): main, for the one thing a screen is for; calm, the same colour
// without its light, for what ends something small (a row's Done); soft; line, for the way back beside the main one;
// text; and danger, for what removes something.
// Every one is at least 44 px high.
import type { ComponentProps, MouseEvent, ReactNode } from 'react';
import { UiIcon } from '../icons/UiIcon';
import type { UiIconName } from '../icons/interface';

export interface ButtonProps extends ComponentProps<'button'> {
  kind?: 'main' | 'calm' | 'soft' | 'line' | 'text' | 'danger';
  icon?: UiIconName;
  /** What it started is still running: a turning circle, and a press does nothing. */
  saving?: boolean;
  children: ReactNode;
}

/** A press that does nothing while the last one is still being saved; the button keeps the focus. */
const pressOf = (saving: boolean, onClick: ComponentProps<'button'>['onClick']) =>
  saving ? (e: MouseEvent) => e.preventDefault() : onClick;

export function Button({ kind = 'soft', icon, saving = false, className, children, onClick, ...rest }: ButtonProps) {
  return (
    <button
      type="button"
      className={'btn btn-' + kind + (className ? ' ' + className : '')}
      aria-disabled={saving || undefined}
      onClick={pressOf(saving, onClick)}
      {...rest}
    >
      {saving ? <UiIcon name="loader-circle" className="turning" /> : icon ? <UiIcon name={icon} /> : null}
      {children}
    </button>
  );
}

export interface IconButtonProps extends Omit<ComponentProps<'button'>, 'children'> {
  icon: UiIconName;
  /** Its name: read out, and shown as a tooltip. */
  label: string;
}

/** A sign alone, round and soft: only the ones everyone knows (design.md, "Icons"), and never without a name. */
export function IconButton({ icon, label, className, ...rest }: IconButtonProps) {
  return (
    <button
      type="button"
      className={'btn btn-soft btn-icon' + (className ? ' ' + className : '')}
      aria-label={label}
      title={label}
      {...rest}
    >
      <UiIcon name={icon} />
    </button>
  );
}
