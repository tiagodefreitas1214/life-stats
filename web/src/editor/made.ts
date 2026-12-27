// What the creator's or the edit card's form makes, with no DOM: the metric as the planner would leave it, and every
// problem in words, each at its field.
import { DEFS } from '../data';
import { t } from '../i18n';
import type { Issue } from '../metrics/validate';
import { newCategoryIssues } from '../repository/categories';
import type { MetricDraft } from '../repository/types';
import { draftOfForm, fieldOfIssue, type Form } from './form';
import type { Problem } from './numbers';
import type { Preview } from './preview';
import { issueText } from './say';

export interface Made {
  /** What a save would send; null while something typed isn't right. */
  draft: MetricDraft | null;
  preview: Preview | null;
  /** The metric to draw: without its goal while that is half filled in; null while something else is wrong. */
  def: Preview['def'];
  problems: Map<string, string[]>;
}

export function madeOf(form: Form, plan: (draft: MetricDraft) => Preview): Made {
  const { draft, problems } = draftOfForm(form);
  const preview = draft && plan(draft);
  // While the goal is half filled in, the answer is still checked: the metric without its goal.
  const withoutGoal = draft ? null : draftOfForm({ ...form, goal: null }).draft;
  const plain = withoutGoal && plan(withoutGoal);
  const issues = [
    ...((preview ?? plain)?.issues ?? []),
    // A category made here is checked as the repository will before writing it with the metric.
    ...(draft ? newCategoryIssues(draft, DEFS?.categories ?? []) : []),
  ];
  return { draft, preview, def: (preview ?? plain)?.def ?? null, problems: problemsOf(form, problems, issues) };
}

/** Every problem of the form, in words, at its field. */
function problemsOf(form: Form, problems: readonly Problem[], issues: readonly Issue[]): Map<string, string[]> {
  const out = new Map<string, string[]>();
  const add = (field: string, text: string) => {
    const list = out.get(field) ?? [];
    if (!list.includes(text)) list.push(text);
    out.set(field, list);
  };
  for (const p of problems) add(p.field, t(p.key, p.values));
  for (const i of issues) add(fieldOfIssue(i, form), issueText(i));
  return out;
}
