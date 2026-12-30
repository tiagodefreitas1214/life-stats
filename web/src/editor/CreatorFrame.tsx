// The frame every creator has, a metric's and a year goal's (FormFrame.tsx): a bar for each step under what is being made, which
// goes back to it, so "Back" and "Next" are always in one place.
import type { ReactNode } from 'react';
import { t } from '../i18n';
import { inputId } from './fields';
import { FormFrame, type FramePage } from './FormFrame';
import { STEPS, type Step, type Steps } from './steps';

interface CreatorFrameProps {
  /** What is being made: its name, once it has one. */
  title: string;
  /** The user wrote it. */
  own: boolean;
  /** Said whole, however long it is. */
  whole?: boolean;
  steps: Pick<Steps, 'at' | 'reached' | 'go'>;
  nameOf: (step: Step) => string;
  heading: string;
  /** The heading only says what is under it. */
  quiet?: boolean;
  onClose: () => void;
  onEscape: () => void;
  foot: ReactNode;
  children: ReactNode;
  over?: FramePage | null;
  message?: ReactNode;
}

export function CreatorFrame({ steps, nameOf, quiet, ...frame }: CreatorFrameProps) {
  const { at, reached, go } = steps;
  return (
    <FormFrame
      {...frame}
      place={at}
      headingClass={quiet ? 'is-quiet' : undefined}
      first={inputId('name')}
      nav={
        <nav aria-label={t('editor.steps')}>
          <ol className="cr-steps">
            {STEPS.map((n) => (
              <li key={n} data-done={n <= at || undefined}>
                <button
                  type="button"
                  aria-current={n === at ? 'step' : undefined}
                  aria-label={t('editor.stepN', { n, name: nameOf(n) })}
                  disabled={n > reached}
                  onClick={() => go(n)}
                >
                  {nameOf(n)}
                </button>
              </li>
            ))}
          </ol>
        </nav>
      }
    />
  );
}
