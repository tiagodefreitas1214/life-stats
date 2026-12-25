// How two metrics move together, in words, with no DOM: r and its strength, the confidence, a link as a short sentence,
// and a square of the grid. The numbers come from maths.ts; the chosen pair's own words are in pairWords.ts.
import { today } from '../data';
import { t } from '../i18n';
import { goalOn } from '../metrics/defs';
import { isAverage, type Shown } from '../stats';
import { numberFormat, plural } from '../util';
import { MIN_PAIR_DAYS, strength, type Confidence } from './maths';
import type { Cell, Pair } from './pairs';

/** "+0.42", "−0.08": a correlation with its sign, on a formatter kept per language (the grid writes hundreds). */
export const fmtR = (r: number): string =>
  (r < 0 ? '−' : r > 0 ? '+' : '') +
  numberFormat('correlation', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Math.abs(r));
/** "moderate", "very strong": a strength in words. */
export const strengthText = (r: number): string => t('corr.strength.' + strength(r));
/** A link's strength and direction in a sentence: "a moderate positive link", "no clear link". */
export const linkWords = (r: number): string =>
  strength(r) === 'no'
    ? t('corr.link.none')
    : t(r > 0 ? 'corr.link.positive' : 'corr.link.negative', { strength: strengthText(r) });
/** "Fairly consistent", "Tentative", "Could easily be chance". */
export const confText = (c: Confidence): string => t('corr.conf.' + c);

// ------------------------------------------------------------ a link as a short sentence

/** A yes or no whose two words are the maker's and that has no goal: neither is good, so it is said by its word. */
export const isNeutral = ({ def, version }: Shown): boolean =>
  !!(version.yes_label && version.no_label) && goalOn(def, today()) === null;

/** What a metric is called in a sentence, always words of the user's: its name, or the yes of two neutral words. */
export const calledOf = (s: Shown): string => (s.summary === 'yes' && isNeutral(s) ? s.version.yes_label! : s.name);
/** The same as the sentence writes it: a word that isn't the metric's name goes between quotes. */
export const nameOf = (s: Shown): string => {
  const called = calledOf(s);
  return called === s.name ? called : t('corr.quoted', { word: called });
};

/** An average in one of these is a state, higher or lower: a weight, a heart rate. Anything else is more or less. */
const STATES = ['kg', 'lb', 'lbs', 'cm', 'bpm', '%', '°C', '°F', 'mmHg'];
export const isState = (s: Shown): boolean => isAverage(s) && STATES.includes(s.version.unit ?? '');
const sayOf = (s: Shown): 'yes' | 'more' | 'higher' => (s.summary === 'yes' ? 'yes' : isState(s) ? 'higher' : 'more');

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
