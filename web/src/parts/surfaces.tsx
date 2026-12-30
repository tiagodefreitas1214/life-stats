// What holds content: a card, a message in its four tones, and the frame every chart is drawn in.
import type { ComponentProps, ReactNode } from 'react';
import { UiIcon } from '../icons/UiIcon';
import type { UiIconName } from '../icons/interface';

/** A surface with a 1 px edge. Never one inside another. */
export function Card({ className, ...rest }: ComponentProps<'section'>) {
  return <section className={'surface' + (className ? ' ' + className : '')} {...rest} />;
}

/** What a message is: something waiting, all done, something just done (with its Undo), or something wrong. */
export type Tone = 'notice' | 'done' | 'undo' | 'wrong';
const TONE_ICONS: Record<Tone, UiIconName> = {
  notice: 'info',
  done: 'check',
  undo: 'undo-2',
  wrong: 'triangle-exclamation-point',
};

interface MessageProps {
  tone: Tone;
  icon?: UiIconName;
  children: ReactNode;
  /** Its buttons, at the end. */
  actions?: ReactNode;
}

export function Message({ tone, icon = TONE_ICONS[tone], children, actions }: MessageProps) {
  return (
    <div className={'message message-' + tone}>
      <UiIcon name={icon} />
      <div className="message-words">{children}</div>
      {actions ? <div className="message-actions">{actions}</div> : null}
    </div>
  );
}

interface EmptyProps {
  icon: UiIconName;
  /** What it asks or says first, larger, where one line isn't enough. */
  title?: string;
  children: ReactNode;
  /** What to do about it, where that is done from here: the main button, and at most one more before it. */
  actions?: ReactNode;
}

/** In place of a whole screen that has nothing in it: one line, and the button that gets it going. Not a warning. */
export function Empty({ icon, title, children, actions }: EmptyProps) {
  return (
    <div className={'surface nothingyet' + (title ? ' has-title' : '')}>
      <UiIcon name={icon} />
      {title ? <h3>{title}</h3> : null}
      <p>{children}</p>
      {actions ? <div className="nothingyet-actions">{actions}</div> : null}
    </div>
  );
}

interface ChartFrameProps {
  title: ReactNode;
  /** The number the chart is about, large, and what it says under it. */
  figure?: ReactNode;
  about?: ReactNode;
  /** What chooses what is drawn, beside the title. */
  controls?: ReactNode;
  /** The drawing: it stays inside the frame's padding. */
  children: ReactNode;
  legend?: ReactNode;
  foot?: ReactNode;
}

/** Title and number, then the drawing, then what its marks mean. */
export function ChartFrame({ title, figure, about, controls, children, legend, foot }: ChartFrameProps) {
  return (
    <figure className="surface chartframe">
      <div className="chartframe-head">
        <figcaption>{title}</figcaption>
        {controls}
      </div>
      {figure ? <div className="chartframe-figure">{figure}</div> : null}
      {about ? <div className="chartframe-about">{about}</div> : null}
      <div className="chartframe-chart">{children}</div>
      {legend ? <div className="chartframe-legend">{legend}</div> : null}
      {foot}
    </figure>
  );
}
