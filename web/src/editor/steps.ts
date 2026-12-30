// The steps of a creator, whatever it makes: which one is on screen, how far the user got, and which were checked. A step's
// problems show once "Next" or "Create" was pressed on it, and the focus goes to the first of them.
import { useState } from 'react';
import { inputId, type Problems } from './fields';

export type Step = 1 | 2 | 3 | 4;
export const STEPS: readonly Step[] = [1, 2, 3, 4];

export interface Steps {
  /** The one on screen, and the furthest the user has been: up to it, its name goes to it. */
  at: Step;
  reached: Step;
  go: (step: Step) => void;
  /** Shows the problems of the one on screen and, with none, goes on. */
  next: () => void;
  /** Shows the problems of every step and, with some, goes to the first that has them. True with none. */
  checkAll: () => boolean;
  /** Nothing is checked again: the form was filled in anew. */
  uncheck: () => void;
  /** The problems of the steps that were checked. */
  shown: Problems;
  /** The fields of a step that have something wrong. */
  wrongIn: (step: Step) => string[];
}

/** `problems`: every one of the form, by field; `stepOf`: the step a field is on. */
export function useSteps(problems: Problems, stepOf: (field: string) => Step, first: Step = 1): Steps {
  const [at, setAt] = useState(first);
  const [reached, setReached] = useState(first);
  const [checked, setChecked] = useState<ReadonlySet<Step>>(new Set());
  const wrongIn = (step: Step) => [...problems.keys()].filter((field) => stepOf(field) === step);

  const go = (step: Step) => {
    setAt(step);
    setReached((r) => (step > r ? step : r));
  };
  const focusOn = (field: string) => requestAnimationFrame(() => document.getElementById(inputId(field))?.focus());
  return {
    at,
    reached,
    go,
    next: () => {
      setChecked((c) => new Set([...c, at]));
      const [wrong] = wrongIn(at);
      if (wrong !== undefined) focusOn(wrong);
      else if (at < STEPS.length) go((at + 1) as Step);
    },
    checkAll: () => {
      setChecked(new Set(STEPS));
      const step = STEPS.find((n) => wrongIn(n).length);
      if (step === undefined) return true;
      if (step === at) focusOn(wrongIn(step)[0]!);
      else go(step);
      return false;
    },
    uncheck: () => setChecked(new Set()),
    shown: new Map([...problems].filter(([field]) => checked.has(stepOf(field)))),
    wrongIn,
  };
}
