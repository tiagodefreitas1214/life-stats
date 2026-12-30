// How fast the page is on a long log: five years of the demo's made-up days (playwright.perf.config.ts), which the
// page makes in the test's new database when the address asks for them (?demo-days=1825; PERF_DAYS and PERF_METRICS
// ask for another, as ?demo-days=365&demo-metrics=200, the demo's metrics repeated under numbered names), with 200 year
// goals in it (PERF_GOALS). Each test
// repeats its actions, PERF_RUNS times (default 5), and reports the median: the time from the click, or from the start of
// the load, until the result shows and two frames have passed, and the long tasks (over 50 ms) in that time. test/perf-reporter.mjs prints them
// as one table and saves test-results/perf.json. Run only through `npm run perf`, on this computer: never in CI.
import type { Page, TestInfo } from '@playwright/test';
import { expect, range, test } from './fixtures';
import { useLook } from './views';

const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const RUNS = Number(env.PERF_RUNS) || 5;
/** Five years of the demo; PERF_DAYS and PERF_METRICS ask for another log (365 days of 200 metrics, say). */
const DAYS = Number(env.PERF_DAYS) || 1825;
const METRICS = Number(env.PERF_METRICS) || 0;
const GOALS = Number(env.PERF_GOALS) || 200;

test.use({ demoDays: null }); // its own demo, below

/** What each view shows first, for the time from loading the page to it. */
const FIRST: Record<string, string> = {
  log: '#view-today [id^="card-"]',
  stats: '.statcard',
};

/** An element in the page: the `index`-th match of `css` (modulo their number), with `text` if given; `attr` too. */
interface Target {
  css: string;
  text?: string;
  index?: number;
  attr?: [string, string];
}
interface Sample {
  ms: number;
  longTasks: number;
}
interface Row {
  section: string;
  action: string;
  ms: number;
  longTasks: number | null;
}
type PerfWindow = Window & { perfLongTasks: [number, number][]; perfFirst: Record<string, number> };

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};
const round = (x: number) => Math.round(x * 10) / 10;

/** In the page, before it loads: record long tasks, and when each view first shows something: two frames after it is
 * there, since what is there isn't seen before its styles and layout, and a long page takes seconds over them. */
function watch(first: Record<string, string>) {
  const w = window as unknown as PerfWindow;
  w.perfLongTasks = [];
  w.perfFirst = {};
  const seen = new Set<string>();
  new PerformanceObserver((list) => {
    for (const e of list.getEntries()) w.perfLongTasks.push([e.startTime, e.duration]);
  }).observe({ type: 'longtask', buffered: true });
  new MutationObserver(() => {
    for (const [name, css] of Object.entries(first))
      if (!seen.has(name) && document.querySelector(css)) {
        seen.add(name);
        requestAnimationFrame(() => requestAnimationFrame(() => (w.perfFirst[name] = performance.now())));
      }
  }).observe(document, { childList: true, subtree: true });
}

/** Click `click`, wait until `done` is there (and has its attribute) and two frames have passed. */
async function timed(page: Page, click: Target, done: Target, settleMs = 300): Promise<Sample> {
  const r = await page.evaluate(
    async ({ click, done, settleMs }) => {
      const find = (t: Target) => {
        const all = [...document.querySelectorAll<HTMLElement>(t.css)].filter(
          (e) => t.text === undefined || e.textContent?.trim() === t.text,
        );
        return all.length ? all[(t.index ?? 0) % all.length]! : null;
      };
      const holds = () => {
        const e = find(done);
        return !!e && (!done.attr || e.getAttribute(done.attr[0]) === done.attr[1]);
      };
      const t0 = performance.now();
      find(click)!.click();
      while (!holds() && performance.now() < t0 + 30_000) await new Promise((r) => setTimeout(r, 0));
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const ms = performance.now() - t0;
      await new Promise((r) => setTimeout(r, settleMs)); // long tasks that the change set off
      const w = window as unknown as PerfWindow;
      const longTasks = w.perfLongTasks.filter(([start]) => start >= t0 - 1).reduce((sum, [, d]) => sum + d, 0);
      return { ms, longTasks, ok: holds() };
    },
    { click, done, settleMs },
  );
  expect(r.ok, `${JSON.stringify(done)} after clicking ${JSON.stringify(click)}`).toBe(true);
  return r;
}

/**
 * Load the page at an address and wait for `css`. From an empty page: only changing the address of an open one makes it
 * go there by itself, and a reload would then wait for that drawing and count it too.
 */
async function open(page: Page, hash: string, css: string) {
  await page.goto('about:blank');
  await page.goto('/' + hash);
  await page.locator(css).first().waitFor({ state: 'attached', timeout: 90_000 });
}

/** The median of each action's samples, handed to the reporter. */
async function report(testInfo: TestInfo, section: string, samples: Record<string, Sample[]>) {
  const rows: Row[] = Object.entries(samples)
    .filter(([, list]) => list.length)
    .map(([action, list]) => ({
      section,
      action,
      ms: round(median(list.map((s) => s.ms))),
      longTasks: list.every((s) => s.longTasks < 0) ? null : round(median(list.map((s) => s.longTasks))),
    }));
  const body = JSON.stringify({ runs: RUNS, days: DAYS, metrics: METRICS, rows });
  await testInfo.attach('perf', { body, contentType: 'application/json' });
}

const tab = (view: string): Target => ({ css: '#tab-' + view });
const shown = (view: string): Target => ({ css: `#view-${view}:not([hidden]) > *` });

test.beforeEach(async ({ page }) => {
  // The five years are made on the first load, before anything is timed.
  await page.goto('/?demo-days=' + DAYS + (METRICS ? '&demo-metrics=' + METRICS : '') + '&demo-goals=' + GOALS);
  await page.locator(FIRST.log!).first().waitFor({ state: 'attached', timeout: 120_000 });
  await useLook(page, 'blue-violet', 'light');
  await page.addInitScript(watch, FIRST);
});

test('loading the page', async ({ page }, testInfo) => {
  const loads: Record<string, Sample[]> = { Log: [], 'Stats, all time': [] };
  const views: [string, string, string][] = [
    ['Log', '', 'log'],
    ['Stats, all time', '#stats&range=all', 'stats'],
  ];
  for (let round = 0; round <= RUNS; round++) {
    for (const [name, hash, key] of views) {
      await open(page, hash, FIRST[key]!);
      const first = await page.waitForFunction((key) => (window as unknown as PerfWindow).perfFirst[key], key);
      const ms = (await first.jsonValue())!;
      if (round > 0) loads[name]!.push({ ms, longTasks: -1 }); // round 0 warms the browser's cache
    }
  }
  await report(testInfo, 'Load', loads);
});

test('switching tabs', async ({ page }, testInfo) => {
  await open(page, '', FIRST.log!);
  const order: [string, string][] = [
    ['Stats', 'stats'],
    ['Timeline', 'timeline'],
    ['Settings', 'settings'],
    ['Log', 'today'],
  ];
  const samples: Record<string, Sample[]> = Object.fromEntries(order.map(([name]) => [name, []]));
  for (let i = 0; i < RUNS; i++) {
    for (const [name, view] of order) {
      samples[name]!.push(await timed(page, tab(view), shown(view), 400));
      await page.waitForTimeout(500); // the section has slid in
    }
  }
  await report(testInfo, 'Tab', samples);
});

test('the two sides of Timeline', async ({ page }, testInfo) => {
  await open(page, '#timeline', '.ev-sides label');
  const side = (name: string): Target => ({ css: '.ev-sides label', text: name });
  const samples: Record<string, Sample[]> = {
    'its goals, the first time': [],
    Goals: [],
    Events: [],
    'back on Goals': [],
  };
  for (let i = 0; i < RUNS; i++) {
    await open(page, '#timeline', '.ev-sides label');
    await page.waitForTimeout(700);
    samples['its goals, the first time']!.push(await timed(page, side('Goals'), { css: '.ev-side:not([hidden]) > .goal-active' })); // prettier-ignore
    samples.Events!.push(await timed(page, side('Events'), { css: '.ev-side:not([hidden]) > .ev-month' }));
    samples.Goals!.push(await timed(page, side('Goals'), { css: '.ev-side:not([hidden]) > .goal-active' }));
    await timed(page, tab('today'), shown('today'), 700);
    samples['back on Goals']!.push(await timed(page, tab('timeline'), shown('timeline'), 400));
  }
  await report(testInfo, 'Timeline', samples);
});

test('Stats: ranges and grouping', async ({ page }, testInfo) => {
  await open(page, '#stats&range=3m', FIRST.stats!);
  // A line by day: an amount has no "Day" over a year, its capsules would be too thin.
  await page.getByRole('combobox').first().selectOption({ label: 'Sleep' });
  const steps: [string, string][] = [
    ['Year', 'Range'],
    ['All', 'Range'],
    ['Day', 'Group by'],
    ['Week', 'Group by'],
    ['Month', 'Group by'],
    ['3 months', 'Range'],
  ];
  const samples: Record<string, Sample[]> = Object.fromEntries(steps.map(([label]) => [label, []]));
  for (let i = 0; i < RUNS; i++) {
    for (const [label, scope] of steps) {
      const group = `[role="radiogroup"][aria-label="${scope}"] label`;
      if (await page.locator(group + ':has(:checked)', { hasText: label }).count()) continue;
      samples[label]!.push(
        await timed(page, { css: group, text: label }, { css: group + ':has(:checked)', text: label }),
      );
    }
    if (i === 0) {
      // the later rounds start from all time, so Day, Week and Month are timed on it too
      await range(page, 'All').click();
      await page.waitForTimeout(500);
    }
  }
  await report(testInfo, 'Stats', samples);
});

test('the cards of Stats: turned to their records, and opened with all of them', async ({ page }, testInfo) => {
  await open(page, '#stats&range=all', FIRST.stats!);
  await page.waitForTimeout(1000); // the rest of the page
  const keys = await page.locator('.statcard').evaluateAll((all) => all.map((c) => c.getAttribute('data-key')!));
  const samples: Record<string, Sample[]> = { 'turn a card': [], 'all its records': [] };
  for (let i = 0; i < RUNS; i++) {
    // Another card each time: one that turned already has read its records.
    const card = `.statcard[data-key="${keys[(i * 3) % keys.length]}"]`;
    const done = { css: card + ' .sc-back .sc-actions' };
    samples['turn a card']!.push(await timed(page, { css: card + ' .sc-front .sc-press' }, done, 700));
    const all = { css: card + ' .sc-actions [aria-expanded]' };
    samples['all its records']!.push(await timed(page, all, { ...all, attr: ['aria-expanded', 'true'] }));
  }
  await report(testInfo, 'Cards', samples);
});

test('correlations, all time', async ({ page }, testInfo) => {
  await open(page, '#stats&range=all', '#corr-findings li button');
  const samples: Record<string, Sample[]> = { 'pick a pair': [], 'Next day': [], 'Same day': [], 'all pairs': [] };
  for (let i = 0; i < RUNS; i++) {
    // The first of the list is explained already.
    const link = { css: '#corr-findings li button', index: 1 + (i % 3) };
    samples['pick a pair']!.push(await timed(page, link, { ...link, attr: ['aria-pressed', 'true'] }));
    for (const lag of ['Next day', 'Same day'])
      samples[lag]!.push(
        await timed(page, { css: '#corr-lag label', text: lag }, { css: '#corr-lag label:has(:checked)', text: lag }),
      );
  }
  for (let i = 0; i < RUNS; i++) {
    const fold = { css: 'details.allpairs > summary' };
    samples['all pairs']!.push(await timed(page, fold, { css: '#corr-matrix .corrcell' }, 1000));
    await page.locator(fold.css).click(); // the grid is drawn once it is opened
  }
  await report(testInfo, 'Correlations', samples);
});

test('the screens of Settings, and back', async ({ page }, testInfo) => {
  await open(page, '#settings', '[data-screen]');
  const screens: [string, string, string][] = [
    ['Metrics and categories', 'metrics', '.set-screen [data-drag-row="metric"]'],
    ['Lists', 'lists', '.set-screen'],
    ['Archived', 'archived', '.set-screen'],
  ];
  const samples: Record<string, Sample[]> = Object.fromEntries([...screens.map(([name]) => [name, []]), ['Back', []]]);
  for (let i = 0; i < RUNS; i++) {
    for (const [name, screen, done] of screens) {
      samples[name]!.push(await timed(page, { css: `[data-screen="${screen}"]` }, { css: done }));
      samples.Back!.push(await timed(page, { css: '.set-head button' }, { css: '[data-screen]' }));
    }
  }
  await report(testInfo, 'Settings', samples);
});

test('opening the creator, a metric’s card and the calendar', async ({ page }, testInfo) => {
  await open(page, '', FIRST.log!);
  const samples: Record<string, Sample[]> = { 'New metric': [], 'Edit Coffee': [], 'Pick a day': [], 'its months': [] };
  const closed = () => expect(page.locator('dialog[open], .calendar')).toHaveCount(0);
  for (let i = 0; i < RUNS; i++) {
    samples['New metric']!.push(
      await timed(page, { css: '#view-today button', text: 'New metric' }, { css: 'dialog[open] .cr-body' }),
    );
    await page.keyboard.press('Escape');
    await closed();
    await page.getByRole('button', { name: 'Options for Coffee', exact: true }).click();
    samples['Edit Coffee']!.push(
      await timed(page, { css: '.menu-items button', text: 'Edit' }, { css: 'dialog[open] .cr-body' }),
    );
    await page.keyboard.press('Escape');
    await closed();
    samples['Pick a day']!.push(
      await timed(page, { css: 'button[aria-label="Pick a day"]' }, { css: '.calendar .cal-day' }),
    );
    // Another month, with the dots of its days to fill in.
    samples['its months']!.push(
      await timed(page, { css: '.calendar button[aria-label="Previous month"]' }, { css: '.calendar .cal-day' }),
    );
    await page.keyboard.press('Escape');
    await closed();
  }
  await report(testInfo, 'Open', samples);
});

test('a change on the Log, and its save', async ({ page }, testInfo) => {
  await open(page, '', FIRST.log!);
  const samples: Record<string, Sample[]> = { 'Coffee +1, with the save': [] };
  const total = page.locator('button.tap-total[aria-label*="Coffee"]');
  for (let i = 0; i < RUNS; i++) {
    const before = await total.getAttribute('aria-label');
    // Until the new total is there, as a year goal's below. 1.5 s: the window of long tasks stays the one of the measures before.
    samples['Coffee +1, with the save']!.push(
      await timed(
        page,
        { css: 'button[aria-label="Add 1: Coffee"]' },
        { css: `button.tap-total[aria-label*="Coffee"]:not([aria-label="${before}"])` },
        1500,
      ),
    );
    await page.waitForTimeout(300);
  }
  await report(testInfo, 'Log', samples);
});

test('“+1” on a year goal, and its save', async ({ page }, testInfo) => {
  await open(page, '#timeline&side=goals', 'article.goal');
  const total = page.getByRole('button', { name: /: Visit 30 countries$/ }).first();
  const samples: Record<string, Sample[]> = { 'Countries +1, with the save': [], 'Countries, its box': [] };
  for (let i = 0; i < RUNS; i++) {
    const before = Number(await total.textContent());
    samples['Countries +1, with the save']!.push(
      await timed(
        page,
        { css: 'button[aria-label="Add 1: Visit 30 countries"]' },
        { css: `button[aria-label="${before + 1}, change it: Visit 30 countries"]` },
        1500,
      ),
    );
    await page.waitForTimeout(300);
  }
  for (let i = 0; i < RUNS; i++) {
    const box = { css: '.goal-box input' };
    samples['Countries, its box']!.push(await timed(page, { css: 'button[aria-label$=": Visit 30 countries"]' }, box));
    await page.keyboard.press('Escape');
    await expect(page.locator('.goal-box')).toHaveCount(0);
  }
  await report(testInfo, 'Goals', samples);
});
