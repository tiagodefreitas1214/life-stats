// How two metrics move together, in words, with no DOM: r and its strength, the confidence, one pair's headline,
// direction, how big and how sure it is, a yes/no habit's two groups, and a square of the grid. The numbers come from
// maths.ts.
import { today } from '../data';
import { t } from '../i18n';
import { goalOn } from '../metrics/defs';
import { isAverage, type Shown } from '../stats';
import { mean, numberFormat, numText, plural } from '../util';
import { MIN_PAIR_DAYS, medianSplit, spearman, strength, type Confidence } from './maths';
import type { Cell, Pair, PairFacts } from './pairs';

/** "+0.42", "−0.08": a correlation with its sign, on a formatter kept per language (the grid writes hundreds). */
export const fmtR = (r: number): string =>
  (r < 0 ? '−' : r > 0 ? '+' : '') +
  numberFormat('correlation', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Math.abs(r));
/** "moderate", "very strong": a strength in words. */
export const strengthText = (r: number): string => t('corr.strength.' + strength(r));
/**
 * A link's strength and direction: in a sentence "a moderate positive link", on a label "moderate positive"; "no
 * clear link" either way.
 */
export function linkWords(r: number, form: 'sentence' | 'label' = 'sentence'): string {
  if (strength(r) === 'no') return t('corr.link.none');
  const direction = r > 0 ? 'positive' : 'negative';
  return t((form === 'label' ? 'corr.' : 'corr.link.') + direction, { strength: strengthText(r) });
}
/** "Fairly consistent", "Tentative", "Could easily be chance". */
export const confText = (c: Confidence): string => t('corr.conf.' + c);

/** "above 7 h", "at least 7 h": where medianSplit divided the days. */
const splitRule = (a: Shown, split: { med: number; atLeast: boolean }) =>
  t(split.atLeast ? 'corr.rule.atLeast' : 'corr.rule.above', { v: numText(a.version, split.med) });

/** The link in concrete numbers from the log, by metric type. */
export function headline(f: PairFacts): string {
  const { a, b, xs, ys } = f;
  if (a.version.type === 'bool' && b.version.type === 'bool') {
    const share = (x: number) => {
      const on = ys.filter((_, i) => xs[i] === x);
      return on.length ? Math.round((100 * on.filter((v) => v === 1).length) / on.length) + '%' : t('corr.shareNone');
    };
    return t('corr.headline.bothBool', { a: a.name, b: b.name, yes: share(1), no: share(0) });
  }
  if (a.version.type === 'bool') {
    const yes = ys.filter((_, i) => xs[i] === 1),
      no = ys.filter((_, i) => xs[i] === 0);
    if (!yes.length || !no.length) return t('corr.headline.boolSame', { a: a.name });
    return t('corr.headline.bool', {
      a: a.name,
      b: b.name,
      yes: numText(b.version, mean(yes)!),
      no: numText(b.version, mean(no)!),
    });
  }
  const sp = medianSplit(xs, ys);
  if (!sp.hi.length || !sp.lo.length) return t('corr.headline.barely', { a: a.name });
  return t('corr.headline.numbers', {
    a: a.name,
    b: b.name,
    rule: splitRule(a, sp),
    hi: numText(b.version, mean(sp.hi)!),
    lo: numText(b.version, mean(sp.lo)!),
  });
}

/** What the sign of the link means for this particular pair. */
export function directionText(f: PairFacts): string {
  const { a, b } = f;
  const r = f.r!;
  if (strength(r) === 'no') return t('corr.direction.none');
  const lead = t(r > 0 ? 'corr.direction.positive' : 'corr.direction.negative', { strength: strengthText(r) }) + ' ';
  const names = { a: a.name, b: b.name };
  if (a.version.type === 'bool' && b.version.type === 'bool')
    return lead + t(r > 0 ? 'corr.direction.sameDays' : 'corr.direction.notTogether');
  if (a.version.type === 'bool')
    return lead + t(r > 0 ? 'corr.direction.boolHigher' : 'corr.direction.boolLower', names);
  return lead + t(r > 0 ? 'corr.direction.together' : 'corr.direction.opposite', names);
}

/** How much to trust the number: days, plausible range, and whether a few unusual days drive it. */
export function sureText(f: PairFacts, ci: [number, number] | null, conf: Confidence): string {
  const { a, b, xs, ys, n } = f;
  const r = f.r!;
  let s = t('corr.sure.based', { days: plural(n, 'day') }) + ' ';
  if (ci) {
    s += t('corr.sure.range', { lo: fmtR(ci[0]), hi: fmtR(ci[1]) }) + ' ';
    s +=
      conf === 'chance'
        ? t('corr.sure.chance')
        : t(r > 0 ? 'corr.sure.positive' : 'corr.sure.negative') +
          (conf === 'tentative' ? ' ' + t('corr.sure.tentative') : '');
  }
  if (a.version.type !== 'bool' && b.version.type !== 'bool') {
    const rs = spearman(xs, ys);
    if (rs !== null && Math.abs(rs - r) > 0.2) s += ' ' + t('corr.sure.ranked', { r: fmtR(rs) });
  }
  return s;
}

// ------------------------------------------------------------ a link as a short sentence

/** A yes or no whose two words are the maker's and that has no goal: neither is good, so it is said by its word. */
const isNeutral = ({ def, version }: Shown): boolean =>
  !!(version.yes_label && version.no_label) && goalOn(def, today()) === null;

/** What a metric is called in a sentence, always words of the user's: its name, or the yes of two neutral words. */
export const calledOf = (s: Shown): string => (s.summary === 'yes' && isNeutral(s) ? s.version.yes_label! : s.name);
const nameOf = (s: Shown): string => {
  const called = calledOf(s);
  return called === s.name ? called : t('corr.quoted', { word: called });
};

/** An average in one of these is a state, higher or lower: a weight, a heart rate. Anything else is more or less. */
const STATES = ['kg', 'lb', 'lbs', 'cm', 'bpm', '%', '°C', '°F', 'mmHg'];
function sayOf(s: Shown): 'yes' | 'more' | 'higher' {
  if (s.summary === 'yes') return 'yes';
  return isAverage(s) && STATES.includes(s.version.unit ?? '') ? 'higher' : 'more';
}

/** "More Sleep, more Energy", "Days with Exercise: less Stress the next day", "Higher Weight, Exercise less often". */
export function pairSentence({ a, b }: Pair, r: number, lag: number): string {
  const first = t('corr.say.' + sayOf(a) + '.first', { name: nameOf(a) });
  const then = t('corr.say.' + sayOf(b) + (r > 0 ? '.up' : '.down'), { name: nameOf(b) });
  return t(sayOf(a) === 'yes' ? 'corr.say.days' : 'corr.say.both', {
    first,
    then: lag ? t('corr.say.nextDay', { then }) : then,
  });
}

/** What a link of the list could be, when it isn't sure: "Could easily be chance, 40 days"; '' for a sure one. */
export const doubtText = (c: Cell): string =>
  c.conf === 'solid' ? '' : t('corr.doubt', { conf: confText(c.conf!), days: plural(c.n, 'day') });

/** A square of the All pairs grid, in words. */
export function cellTitle(c: Cell, lag: number): string {
  const rest =
    c.n < MIN_PAIR_DAYS
      ? t('corr.cellOnly', { days: plural(c.n, 'day') })
      : c.r === null
        ? t('corr.cellConstant')
        : t('corr.cellMeasured', {
            r: fmtR(c.r),
            link: linkWords(c.r),
            days: plural(c.n, 'day'),
            conf: confText(c.conf!).toLowerCase(),
          });
  return t(lag ? 'corr.cellNextDay' : 'corr.cellSameDay', { a: c.a.short, b: c.b.short, rest });
}

/** "How big": the direction, r, and for two numbers how much more of one went with one more of the other. */
export function sizeText(f: PairFacts, direction: string, slope: number): string {
  const { a, b } = f;
  const r = f.r ?? 0;
  let size = direction + ' ' + t('corr.size.r', { r: fmtR(r) });
  if (a.version.type !== 'bool' && b.version.type !== 'bool' && strength(r) !== 'no') {
    const one = a.version.unit ? '1 ' + a.version.unit : a.version.type === 'scale' ? t('corr.size.onePoint') : '1';
    size +=
      ' ' +
      t(slope > 0 ? 'corr.size.more' : 'corr.size.less', {
        one,
        a: a.name,
        v: numText(b.version, Math.abs(slope)),
        b: b.name,
      });
  }
  return size;
}

/** "Days with Gym ✓: Happiness averages 7.6 (12 days). Days without: 6.9 (6 days)." */
export function groupSentence(g: Shown, v: Shown, gs: number[], vs: number[]): string {
  const yes = vs.filter((_, i) => gs[i] === 1),
    no = vs.filter((_, i) => gs[i] === 0);
  const part = (arr: number[]) =>
    arr.length
      ? t('corr.group.part', { v: numText(v.version, mean(arr)!), days: plural(arr.length, 'day') })
      : t('corr.group.noDays');
  const gap =
    yes.length && no.length
      ? ' ' + t('corr.group.gap', { v: numText(v.version, Math.abs(mean(yes)! - mean(no)!)) })
      : '';
  return t('corr.group.sentence', { g: g.name, v: v.name, yes: part(yes), no: part(no) }) + gap;
}
