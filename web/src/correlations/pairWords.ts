// One pair in words, with no DOM: what its days say in one sentence, its two halves and the difference between them, the
// groups along the first metric, what the axes measure, and how sure the link is. Every kind of metric has its own way
// to be said; the next day, the second metric is said with it. The numbers come from maths.ts and groups.ts.
import { t } from '../i18n';
import { levelNameOf, type Shown } from '../stats';
import { fmt, isHM, numText, plural } from '../util';
import { answersOf, type Group, type Half, type Halves, type Measure } from './groups';
import { MIN_PAIR_DAYS, spearman, strength, type Confidence } from './maths';
import { isClear, type PairFacts } from './pairs';
import { calledOf, confText, fmtR, isNeutral, isState, nameOf, pairSentence, strengthText } from './words';

/** A sentence with words of the user's in it, in the order it has them. */
export interface Said {
  text: string;
  names: string[];
}

const quoted = (word: string) => t('corr.quoted', { word });

/** The second metric, with the day it is read on. */
const thenOf = ({ b, lag }: PairFacts): string => (lag ? t('corr.nextDayOf', { name: nameOf(b) }) : nameOf(b));

/** What the days say: the link in one sentence, that there is none clear, or why it can't be told yet. */
export function sentenceOf(f: PairFacts, conf: Confidence | null): Said {
  const { a, b, n, r, xs, lag } = f;
  const names = [calledOf(a), calledOf(b)];
  if (n < MIN_PAIR_DAYS) return { text: t('corr.onlyDays', { days: plural(n, 'day'), n: MIN_PAIR_DAYS }), names: [] };
  if (r === null) {
    const { name } = new Set(xs).size === 1 ? a : b;
    return { text: t('corr.sameEvery', { name }), names: [name] };
  }
  if (!isClear(r, conf)) return { text: t('corr.noClear', { a: nameOf(a), b: thenOf(f) }), names };
  return { text: pairSentence(f, r, lag) + '.', names };
}

// ------------------------------------------------------------ the first metric: which days

/** "7.5 h", "7", "“Medium”": a value of the metric as its days are named by it. */
const valueOf = (s: Shown, v: number): string =>
  s.summary === 'level' ? quoted(levelNameOf(s, v)) : numText(s.version, v);
/** "7.5 h of Sleep", but "Weight at 72 kg", "Energy at 7": only an amount of something is of it. */
const isOf = (s: Shown): boolean => !!s.version.unit && s.version.type === 'number' && !isState(s);
const namesAt = (s: Shown, v: number): string[] =>
  s.summary === 'level' ? [calledOf(s), levelNameOf(s, v)] : [calledOf(s)];

/** "Days with Gym", "Days without Gym"; two neutral words of the maker's are each its own answer. */
function answerDays(s: Shown, yes: boolean): Said {
  if (isNeutral(s)) {
    const word = yes ? s.version.yes_label! : s.version.no_label!;
    return { text: t('corr.when.with', { name: quoted(word) }), names: [word] };
  }
  return { text: t(yes ? 'corr.when.with' : 'corr.when.without', { name: s.name }), names: [s.name] };
}

/** Whether no level is above this one. */
const isHighest = (s: Shown, score: number): boolean => answersOf(s, [])!.every((x) => x <= score);

/** The two halves: "Days with 7.5 h or more of Sleep" and "Days with less Sleep". */
export function halvesSaid(s: Shown, h: Halves): { more: Said; less: Said } {
  if (s.summary === 'yes' || h.none) return { more: answerDays(s, true), less: answerDays(s, false) };
  const said = (key: string, v = h.from): Said => ({
    text: t('corr.when.' + key, { name: s.name, v: valueOf(s, v) }),
    names: namesAt(s, v),
  });
  if (isOf(s)) return { more: said('ofMore'), less: said('less') };
  if (s.summary === 'level') {
    // Only the highest is on one side, or only the lowest on the other: that one is named.
    const [lowest, second] = answersOf(s, [h.from])!;
    const less = h.from === second ? said('at', lowest) : said('below');
    return { more: said(isHighest(s, h.from) ? 'at' : 'orAbove'), less };
  }
  return { more: said(h.from >= (s.version.max ?? Infinity) ? 'at' : 'orMore'), less: said('below') };
}

/** One group: "Days with Gym", "Days with Stress at “Medium”", "Days with about 7.5 h of Sleep". */
export function groupSaid(s: Shown, g: Group, answers: boolean): Said {
  if (s.summary === 'yes') return answerDays(s, g.at === 1);
  if (s.summary === 'total' && g.hi === 0) return answerDays(s, false);
  const same = answers || numText(s.version, g.lo) === numText(s.version, g.hi);
  const key = isOf(s) ? (same ? 'of' : 'ofAbout') : same ? 'at' : 'around';
  return { text: t('corr.when.' + key, { name: s.name, v: valueOf(s, g.at) }), names: namesAt(s, g.at) };
}

/** What a column of answers is called under it: "with Gym", "Office", "Medium", "3". */
export function answerSaid(s: Shown, value: number): { text: string; user: boolean } {
  if (s.summary === 'level') return { text: levelNameOf(s, value), user: true };
  if (s.summary !== 'yes') return { text: numText({ ...s.version, unit: null }, value), user: false };
  if (isNeutral(s)) return { text: value ? s.version.yes_label! : s.version.no_label!, user: true };
  return { text: t(value ? 'corr.answer.with' : 'corr.answer.without', { name: s.name }), user: true };
}

// ------------------------------------------------------------ the second metric: what they had

/** "45%", "6.8", "7.4 h". */
export const measured = (f: PairFacts, m: Measure, value: number): string =>
  m.kind === 'share' ? percent(value) : numText(f.b.version, value);
const percent = (share: number) => Math.round(share * 100) + '%';

/** What that number is: "with Gym", "with Stress at “Medium” or above", "Energy the next day on average". */
export function whatSaid(f: PairFacts, m: Measure): Said {
  const { b } = f;
  if (m.kind === 'average') return { text: t('corr.read.average', { name: thenOf(f) }), names: [calledOf(b)] };
  if (m.from === null) return { text: t('corr.read.with', { name: thenOf(f) }), names: [calledOf(b)] };
  const level = levelNameOf(b, m.from);
  const names = [b.name, level];
  const key = isHighest(b, m.from) ? 'corr.read.at' : 'corr.read.orAbove';
  return { text: t(key, { name: thenOf(f), v: quoted(level) }), names };
}

/** A number as it is written, back as a number: what a difference is worked out from, so it always adds up. */
function written(f: PairFacts, m: Measure, value: number): number {
  const { version } = f.b;
  const unit = m.kind === 'share' ? 100 : isHM(version) ? 60 : Math.abs(value) >= 1000 ? 1 : version.decimals === 3 ? 1000 : 100; // prettier-ignore
  return Math.round(value * unit) / unit;
}

/** Between the two halves, from the numbers beside it: "0.8 points", "more"; "None" where they are the same. */
export function differenceSaid(f: PairFacts, m: Measure, h: Halves): { value: string; way: string } {
  const { b } = f;
  const off = written(f, m, h.more.value) - written(f, m, h.less.value);
  if (Math.abs(off) < 1e-9) return { value: t('corr.gap.none'), way: '' };
  const [size, up] = [Math.abs(off), off > 0];
  if (m.kind === 'share') {
    const points = Math.round(size * 100);
    return { value: t('corr.points', { count: points, v: fmt(points) }), way: t('corr.gap.' + (up ? 'often' : 'seldom')) }; // prettier-ignore
  }
  const rounded = Math.round(size * 1000) / 1000;
  const value = b.version.type === 'scale' && !b.version.unit ? t('corr.points', { count: rounded, v: fmt(rounded) }) : numText(b.version, rounded); // prettier-ignore
  return { value, way: t('corr.gap.' + (isState(b) ? (up ? 'higher' : 'lower') : up ? 'more' : 'less')) };
}

/** The halves going against a clear link: the numbers of a few days weigh more in it than the number of days. */
export const goesAgainst = ({ r }: PairFacts, { more, less }: Halves, conf: Confidence): boolean =>
  r !== null && isClear(r, conf) && (more.value - less.value) * r < 0;

// ------------------------------------------------------------ the drawing

/** What an axis measures: "Energy, 0 to 10", "Sleep, hours", "Days with Gym", "Stress, level". */
export function axisSaid(s: Shown, next = false): Said {
  const name = next ? t('corr.nextDayOf', { name: nameOf(s) }) : nameOf(s);
  const v = s.version;
  const unit = v.unit === 'h' ? t('axis.hours') : (v.unit ?? '');
  const words =
    s.summary === 'yes'
      ? ''
      : s.summary === 'level'
        ? t('axis.level')
        : v.type === 'scale'
          ? t('axis.rating', { min: fmt(v.min ?? 0), max: fmt(v.max ?? 0) })
          : s.summary === 'total'
            ? t('axis.perDay', { unit: unit || t('axis.times') })
            : unit;
  return { text: words ? name + ', ' + words : name, names: [calledOf(s)] };
}
/** What the height measures: the second metric itself, or on how many of the days it was. */
export function heightSaid(f: PairFacts, m: Measure): Said {
  if (m.kind === 'average') return axisSaid(f.b, !!f.lag);
  const { text, names } = whatSaid(f, m);
  return { text: t('corr.shareOf', { what: text }), names };
}

/** How to read the average of each group. */
export function howAverage(f: PairFacts, m: Measure, groups: readonly Group[], answers: boolean): Said {
  const share = m.kind === 'share' ? 'Share' : '';
  const said = m.kind === 'share' ? whatSaid(f, m) : { text: thenOf(f), names: [calledOf(f.b)] };
  if (answers) return { text: t('corr.how.answers' + share, { b: said.text }), names: said.names };
  const o = { count: groups.length, a: f.a.name, b: said.text };
  return { text: t('corr.how.line' + share, o), names: [f.a.name, ...said.names] };
}

/** One group read out: its value, what it is, and what is around it. */
export function groupLines(f: PairFacts, g: Group, few: boolean): string[] {
  const out = [plural(g.n, 'day') + (few ? ', ' + t('corr.few') : '')];
  if (g.half) out.push(t('corr.half', { lo: numText(f.b.version, g.half.lo), hi: numText(f.b.version, g.half.hi) }));
  return out;
}

/** "with Gym, 34 days", under the number of a half. */
export function halfSaid(f: PairFacts, m: Measure, h: Half): Said {
  const { text, names } = whatSaid(f, m);
  return { text: text + ', ' + plural(h.n, 'day'), names };
}

// ------------------------------------------------------------ how sure

/** "Fairly consistent", or that nothing is while no link is clear. */
export const sureHead = (r: number, conf: Confidence): string =>
  t('corr.sure.head', { conf: isClear(r, conf) ? confText(conf) : t('corr.sure.nothing') });

/** How far the link can be trusted: how many days, how strong, where it plausibly is, and what unusual days do to it. */
export function sureLines(f: PairFacts, ci: [number, number] | null, conf: Confidence): string[] {
  const { a, b, xs, ys, n } = f;
  const r = f.r!;
  const out = [
    t('corr.sure.based', { days: plural(n, 'day') }),
    t('corr.sure.r', {
      link: strength(r) === 'no' ? t('corr.sure.none') : t('corr.sure.link', { strength: strengthText(r) }),
      r: fmtR(r),
    }),
  ];
  if (ci) {
    out.push(t('corr.sure.range', { lo: fmtR(ci[0]), hi: fmtR(ci[1]) }));
    if (conf === 'chance') out.push(t('corr.sure.chance'));
    else {
      out.push(t(r > 0 ? 'corr.sure.positive' : 'corr.sure.negative'));
      if (conf === 'tentative') out.push(t('corr.sure.tentative'));
    }
  }
  if (a.summary !== 'yes' && b.summary !== 'yes') {
    const ranked = spearman(xs, ys);
    if (ranked !== null && Math.abs(ranked - r) > 0.2) out.push(t('corr.sure.ranked', { r: fmtR(ranked) }));
  }
  return out;
}
