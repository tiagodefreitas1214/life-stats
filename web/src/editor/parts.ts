// The parts of a form that a card edits line by line (CardFrame.tsx): which of them say something else than they did as it opened,
// and the form with some of them as they were, so the others still say what changes while those have a mistake. No DOM.

/** Whether two values of a form's are the same, however deep. */
export const isAsWas = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/** `fields`: what each part holds of the form. */
export function partsOfForm<P extends string, F extends object>(fields: Readonly<Record<P, readonly (keyof F)[]>>) {
  const parts = Object.keys(fields) as P[];
  return {
    /** Those that are no longer as they were; one typed back isn't there. */
    touched: (form: F, opened: F): P[] =>
      parts.filter((part) => !fields[part].every((key) => isAsWas(form[key], opened[key]))),
    without: (form: F, opened: F, out: Iterable<P>): F => {
      const keys = [...out].flatMap((part) => fields[part]);
      return { ...form, ...Object.fromEntries(keys.map((key) => [key, opened[key]])) };
    },
  };
}
