// What a link could mean, never stated as fact, and what the checks for a shared drift over the weeks and for
// weekends found.
import { t } from '../i18n';
import { isWeekend, plural } from '../util';
import { partial, pearson, strength, type Confidence } from './maths';
import type { PairFacts } from './pairs';
import { fmtR, linkWords } from './words';

/** One line of "What it could mean"; a check is what the trend and weekend checks found. */
export interface Meaning {
  text: string;
  check?: boolean;
}

/** Possible readings of a link, never stated as fact, plus what the trend and weekend checks found. */
export function meaningsOf(f: PairFacts, conf: Confidence): Meaning[] {
  const { xs, ys, n, lag, ds, ts } = f;
  const r = f.r ?? 0;
  const A = f.first.label,
    B = f.second.label;
  const days = plural(n, 'day');
  if (strength(r) === 'no' || conf === 'chance') {
    return [{ text: t('corr.meaning.nothing', { a: A, b: B, days }) }, { text: t('corr.meaning.keepLogging') }];
  }
  const items = lag
    ? [t('corr.meaning.cameFirst', { a: A, b: B }), t('corr.meaning.lasting')]
    : [
        t('corr.meaning.affects', { a: A, b: B }),
        t('corr.meaning.affects', { a: B, b: A }),
        t('corr.meaning.somethingElse'),
      ];
  items.push(t('corr.meaning.coincidence', { days }));
  const out: Meaning[] = items.map((text) => ({ text }));

  // Check 1: did both simply drift over the weeks?
  const rxt = pearson(xs, ts),
    ryt = pearson(ys, ts);
  if (rxt !== null && ryt !== null && Math.abs(rxt) >= 0.4 && Math.abs(ryt) >= 0.4) {
    const rp = partial(r, rxt, ryt);
    if (rp !== null) {
      out.push({
        check: true,
        text: t('corr.meaning.drift', { rp: fmtR(rp), link: linkWords(rp), r: fmtR(r) }),
      });
    }
  }
  // Check 2: is it just weekends against weekdays?
  const w = ds.map((d) => (isWeekend(d) ? 1 : 0));
  const rxw = pearson(xs, w),
    ryw = pearson(ys, w);
  if (rxw !== null && ryw !== null && n >= 14) {
    const rp = partial(r, rxw, ryw);
    if (rp !== null) {
      out.push({
        check: true,
        text: t(Math.abs(rp) < Math.abs(r) / 2 ? 'corr.meaning.weekendDrop' : 'corr.meaning.weekendNot', {
          rp: fmtR(rp),
        }),
      });
    }
  }
  return out;
}
