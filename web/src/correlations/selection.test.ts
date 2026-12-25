// The picked pair and its lag: read from the address only for metrics there are, and a pair whose metric was deleted
// while the page is open is no longer picked, nor written in the address.
import { beforeEach, expect, test } from 'vitest';
import { putMetric } from '../data';
import { defOf, seedStore } from '../testing/fixtures';
import { metricId } from '../testing/local';
import { NOW } from '../testing/model';
import { chooseOnly, corrHashParts, forgetPairMetric, getCorr, pickPair, startCorr } from './selection';

const id = metricId;

beforeEach(() => {
  seedStore();
  startCorr({ view: 'stats' });
});

test('the address brings back a pair of metrics there are, and the lag', () => {
  startCorr({ view: 'stats', pair: id('sleep') + ',' + id('happy'), lag: '1' });
  expect(getCorr()).toEqual({ pair: [id('sleep'), id('happy')], lag: 1, only: null });
  startCorr({ view: 'stats', pair: id('sleep') + ',nope' });
  expect(getCorr()).toEqual({ pair: null, lag: 0, only: null });
});

test('a pair whose metric is deleted is left out of the address, then forgotten', () => {
  pickPair(id('sleep'), id('happy'));
  expect(corrHashParts()).toEqual(['pair=' + id('sleep') + ',' + id('happy')]);
  putMetric({ ...defOf('happy'), metric: { ...defOf('happy').metric, deleted_at: NOW } });
  expect(corrHashParts()).toEqual([]);
  forgetPairMetric(id('sleep'));
  expect(getCorr().pair).toBeNull();
  // Neither are its links listed any more; another metric's are.
  chooseOnly(id('gym'));
  forgetPairMetric(id('sleep'));
  expect(getCorr().only).toBe(id('gym'));
  forgetPairMetric(id('gym'));
  expect(getCorr().only).toBeNull();
});
