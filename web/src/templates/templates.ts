// The templates of the creator's first screen (step 5.13a): sixteen common things to track, in four groups, each a
// metric as the creator would make it, with no goal and not required, and no judgement or advice in its words. Their
// words are in the locales (`templates.<key>.name`, `.hint`, `.words`, `.unit`, `.levels.<level>`, and
// `templates.group.<group>`): a metric made from one keeps its `template_key`, and its name, hint and levels show the
// template's words in the page's language until the user changes them (ADR 0018). A unit is written once, in the
// language of the day it was made, and is the user's from then on: its text decides whether two versions measure the
// same way (Decision 4). No I/O and no DOM: the repository reads the same words (names.ts).
import type { IconName } from '../icons/icons';
import type { Better } from '../model/types';
import type { AnswerFields } from '../repository/types';

/** The four groups, in screen 1's order; a template's group becomes its category (one with the group's key). */
export const TEMPLATE_GROUPS = ['body', 'mind', 'habits', 'cutDown'] as const;
export type TemplateGroup = (typeof TEMPLATE_GROUPS)[number];
export const isTemplateGroup = (key: string | null | undefined): key is TemplateGroup =>
  !!key && (TEMPLATE_GROUPS as readonly string[]).includes(key);

export interface Template {
  key: string;
  group: TemplateGroup;
  icon: IconName;
  better: Better;
  /** An amount's summary; null for the other answers. */
  summary: 'total' | 'average' | null;
  /** The answer as the creator would write it, but its unit (from the words, `unit`). */
  answer: Partial<AnswerFields> & Pick<AnswerFields, 'type'>;
  /** True when it has a unit in the words (`templates.<key>.unit`). */
  unit?: boolean;
  /** A levels answer's levels, lowest first, by key (`templates.<key>.levels.<key>`). */
  levels?: readonly string[];
}

/** A day with nothing logged reads as No or 0: what a habit not done that day is. */
const ZERO = { when_blank: 'default', empty_value: 0 } as const;

export const TEMPLATES: readonly Template[] = [
  // Body
  {
    key: 'sleep',
    group: 'body',
    icon: 'moon',
    better: 'higher',
    summary: 'average',
    unit: true,
    answer: { type: 'number', step: 0.5, min: 0, max: 14, decimals: null, when_blank: 'blank' },
  },
  {
    key: 'exercise',
    group: 'body',
    icon: 'dumbbell',
    better: 'higher',
    summary: null,
    answer: { type: 'bool', ...ZERO },
  },
  {
    key: 'steps',
    group: 'body',
    icon: 'footprints',
    better: 'higher',
    summary: 'average',
    unit: true,
    answer: { type: 'number', step: 500, min: 0, max: 100000, decimals: 0, when_blank: 'blank' },
  },
  {
    key: 'water',
    group: 'body',
    icon: 'glass-water',
    better: 'higher',
    summary: 'average',
    unit: true,
    answer: { type: 'number', step: 0.25, min: 0, max: 6, decimals: null, when_blank: 'blank' },
  },
  {
    key: 'weight',
    group: 'body',
    icon: 'weight',
    better: 'neither',
    summary: 'average',
    unit: true,
    answer: { type: 'number', step: 0.1, decimals: 1, min: 30, max: 250, when_blank: 'last' },
  },
  // Mind
  {
    key: 'mood',
    group: 'mind',
    icon: 'face-slightly-smiling',
    better: 'higher',
    summary: null,
    answer: { type: 'scale', min: 1, max: 10, step: 0.25, when_blank: 'blank' },
  },
  {
    key: 'energy',
    group: 'mind',
    icon: 'zap',
    better: 'higher',
    summary: null,
    answer: { type: 'scale', min: 1, max: 10, step: 0.25, when_blank: 'blank' },
  },
  {
    key: 'stress',
    group: 'mind',
    icon: 'brain',
    better: 'lower',
    summary: null,
    answer: { type: 'scale', min: 1, max: 10, step: 0.25, when_blank: 'blank' },
  },
  {
    key: 'meditation',
    group: 'mind',
    icon: 'leaf',
    better: 'higher',
    summary: 'average',
    unit: true,
    answer: { type: 'number', step: 5, min: 0, max: 240, decimals: 0, ...ZERO },
  },
  // Habits
  {
    key: 'reading',
    group: 'habits',
    icon: 'book-open',
    better: 'higher',
    summary: null,
    answer: { type: 'bool', ...ZERO },
  },
  {
    key: 'study',
    group: 'habits',
    icon: 'graduation-cap',
    better: 'higher',
    summary: 'total',
    unit: true,
    answer: { type: 'number', step: 0.5, min: 0, max: 16, decimals: null, ...ZERO },
  },
  {
    key: 'outdoors',
    group: 'habits',
    icon: 'tree-pine',
    better: 'higher',
    summary: 'average',
    unit: true,
    answer: { type: 'number', time_format: 'hm', step: 0.25, min: 0, max: 16, decimals: null, ...ZERO },
  },
  {
    key: 'screenTime',
    group: 'habits',
    icon: 'smartphone',
    better: 'lower',
    summary: 'average',
    unit: true,
    answer: { type: 'number', time_format: 'hm', step: 0.25, min: 0, max: 24, decimals: null, when_blank: 'blank' },
  },
  // Cut down
  {
    key: 'alcohol',
    group: 'cutDown',
    icon: 'wine',
    better: 'lower',
    summary: null,
    levels: ['none', 'low', 'moderate', 'high'],
    answer: { type: 'level', when_blank: 'default' },
  },
  {
    key: 'smoking',
    group: 'cutDown',
    icon: 'cigarette',
    better: 'lower',
    summary: 'total',
    unit: true,
    answer: { type: 'number', input: 'increment', increment: 1, step: 1, min: 0, max: 100, decimals: 0, ...ZERO },
  },
  {
    key: 'coffee',
    group: 'cutDown',
    icon: 'coffee',
    better: 'lower',
    summary: 'total',
    unit: true,
    answer: { type: 'number', input: 'increment', increment: 1, step: 1, min: 0, max: 20, decimals: 0, ...ZERO },
  },
];

/** A template by its key; undefined for one this version doesn't have (a newer version's). */
export const templateOf = (key: string | null | undefined): Template | undefined =>
  key ? TEMPLATES.find((t) => t.key === key) : undefined;
