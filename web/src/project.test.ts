// The rules the project keeps outside the page's own code: the desktop app's config, one version everywhere, the
// pinned tools and their ADRs, the workflows and the icon. The old server's tests held them until step 4.4a; they
// outlive the server, so they live here, in the suite CI always runs. The files are read through Vite (?raw, ?inline), as the page's tests read style.css.
import { expect, test } from 'vitest';
import changelog from '../../CHANGELOG.md?raw';
import desktopLockText from '../../desktop/package-lock.json?raw';
import desktopPackageText from '../../desktop/package.json?raw';
import cargoLock from '../../desktop/src-tauri/Cargo.lock?raw';
import cargoToml from '../../desktop/src-tauri/Cargo.toml?raw';
import buildRs from '../../desktop/src-tauri/build.rs?raw';
import capabilityText from '../../desktop/src-tauri/capabilities/default.json?raw';
import appIcon from '../../desktop/src-tauri/icons/icon.ico?inline';
import tauriConfText from '../../desktop/src-tauri/tauri.conf.json?raw';
import tauriDevConfText from '../../desktop/src-tauri/tauri.dev.conf.json?raw';
import mainRs from '../../desktop/src-tauri/src/main.rs?raw';
import pageHtml from '../index.html?raw';
import webLockText from '../package-lock.json?raw';
import webPackageText from '../package.json?raw';
import pageIcon from '../public/icon.ico?inline';
import viteConfig, { WHOLE_PAGE_TESTS } from '../vite.config';

interface Package {
  version: string;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
}
interface Lock {
  version: string;
  packages: Record<string, { version?: string }>;
}
interface TauriConf {
  productName: string;
  version: string;
  identifier: string;
  build: {
    frontendDist: string;
    devUrl: string;
    beforeDevCommand: { script: string; cwd: string };
    beforeBuildCommand: { script: string; cwd: string };
  };
  app: { security: { csp: string } };
  bundle: { active: boolean; targets: string[]; windows: { nsis: Record<string, unknown> } };
}

const tauriConf = JSON.parse(tauriConfText) as TauriConf;
const desktopPackage = JSON.parse(desktopPackageText) as Package;
const webPackage = JSON.parse(webPackageText) as Package;
const desktopLock = JSON.parse(desktopLockText) as Lock;
const webLock = JSON.parse(webLockText) as Lock;
const workflows = import.meta.glob<string>('../../.github/workflows/*.yml', {
  query: '?raw',
  import: 'default',
  eager: true,
});
const adrs = Object.values(
  import.meta.glob<string>('../../docs/adr/[0-9]*.md', { query: '?raw', import: 'default', eager: true }),
).join('\n');
const capabilities = import.meta.glob('../../desktop/src-tauri/capabilities/*', { query: '?raw', eager: true });

/** Line endings as \n, so a file checked out with CRLF reads the same. */
const lf = (text: string) => text.replace(/\r\n/g, '\n');

/** [name, version] for every dependency in Cargo.toml's [dependencies] and [build-dependencies]. */
function cargoDependencies(): [string, string][] {
  const deps: [string, string][] = [];
  let section = '';
  for (const raw of lf(cargoToml).split('\n')) {
    const line = raw.trim();
    if (line.startsWith('[')) {
      section = line;
      continue;
    }
    if (!['[dependencies]', '[build-dependencies]'].includes(section) || !line || line.startsWith('#')) continue;
    const m = /^([\w-]+)\s*=\s*(?:"([^"]*)"|\{.*?\bversion\s*=\s*"([^"]*)")/.exec(line);
    if (!m) throw new Error(`can't read this dependency line: ${line}`);
    deps.push([m[1]!, m[2] ?? m[3] ?? '']);
  }
  return deps;
}

test('the app identifier is a reverse domain, and never the data folder’s name', () => {
  // The uninstaller's "Delete application data" box removes %APPDATA%\<identifier>: it must never be LifeStats.
  const id = tauriConf.identifier;
  expect(id).toMatch(/^[a-z][a-z0-9]*(\.[a-z][a-z0-9-]*){2,}$/);
  expect(id.toLowerCase().replace(/[-\s]/g, '')).not.toBe('lifestats');
  expect(tauriConf.productName).toBe('Life Stats');
});

test('every Rust dependency is pinned to one version, and Cargo.lock is committed', () => {
  const deps = cargoDependencies();
  expect(deps.map(([name]) => name)).toContain('tauri');
  for (const [name, version] of deps) expect(version, `${name}: pin it with =x.y.z`).toMatch(/^=\d+\.\d+\.\d+$/);
  expect(cargoLock).toContain('name = "life-stats"');
});

test('the Tauri crate and CLI move together, the CLI pinned to one 2.x version', () => {
  const crate = new Map(cargoDependencies()).get('tauri')!.replace(/^=/, '');
  const cli = desktopPackage.devDependencies?.['@tauri-apps/cli'] ?? '';
  expect(cli).toMatch(/^2\.\d+\.\d+$/);
  expect(desktopLock.packages['node_modules/@tauri-apps/cli']?.version).toBe(cli);
  expect(crate.split('.').slice(0, 2), 'the same minor version').toEqual(cli.split('.').slice(0, 2));
});

test('one version everywhere, and the changelog’s newest release is that version', () => {
  const version = tauriConf.version;
  expect(version).toMatch(/^\d+\.\d+\.\d+$/);
  const found = {
    'Cargo.toml': /^version\s*=\s*"([^"]+)"/m.exec(cargoToml)?.[1],
    'Cargo.lock': /name = "life-stats"\nversion = "([^"]+)"/.exec(lf(cargoLock))?.[1],
    'desktop/package.json': desktopPackage.version,
    'desktop/package-lock.json': desktopLock.version,
    'desktop/package-lock.json (packages)': desktopLock.packages['']?.version,
    'web/package.json': webPackage.version,
    'web/package-lock.json': webLock.version,
    'web/package-lock.json (packages)': webLock.packages['']?.version,
  };
  expect(found).toEqual(Object.fromEntries(Object.keys(found).map((name) => [name, version])));

  const log = lf(changelog);
  const released = [...log.matchAll(/^## \[(\d+\.\d+\.\d+)\] - \d{4}-\d{2}-\d{2}$/gm)].map((m) => m[1]);
  expect(released[0], "CHANGELOG.md's newest '## [x.y.z] - YYYY-MM-DD'").toBe(version);
  expect(log).toContain('## [Unreleased]');
  expect(log, 'each version links to its release').toContain(`[${version}]: https://github.com/`);
});

test('the installer is NSIS, per user, with Tauri’s own script and nothing run at install', () => {
  // Per user, as chosen for Phase 2: no admin prompt, the app goes into the user's profile.
  const { bundle } = tauriConf;
  expect(bundle.targets).toEqual(['nsis']);
  expect(bundle.windows.nsis.installMode).toBe('currentUser');
  expect(bundle.windows.nsis).not.toHaveProperty('template');
  expect(bundle.windows.nsis).not.toHaveProperty('installerHooks');
});

test('the app shows the built page, which loads no script from elsewhere', () => {
  // Tauri adds the hash of the page's one inline script (the look for the first frame) to this CSP when it builds.
  // Every path here is relative to src-tauri/: the CLI runs the commands from there, not from desktop/.
  const { build } = tauriConf;
  expect(build.frontendDist).toBe('../../web/dist');
  expect(build.beforeBuildCommand).toEqual({ script: 'npm run build', cwd: '../../web' });
  expect(build.beforeDevCommand).toEqual({ script: 'npm run dev', cwd: '../../web' });
  expect(build.devUrl).toBe('http://localhost:5173'); // vite.config.ts: port 5173, strictPort
  const csp = tauriConf.app.security.csp;
  expect(csp).toContain("default-src 'self'");
  expect(csp).toContain("script-src 'self'");
  expect(csp).not.toMatch(/unsafe-inline|unsafe-eval|https?:\/\/(?!ipc\.localhost)/);
  expect(pageHtml).not.toMatch(/<script[^>]+src="(https?:)?\/\//);
  expect(pageHtml).not.toMatch(/<link[^>]+href="(https?:)?\/\//);
  expect([...pageHtml.matchAll(/<script>/g)].length, 'one inline script: the look').toBe(1);
});

test('a debug build runs as Life Stats (dev), with an identifier of its own', () => {
  // Its single instance and its WebView folder never meet the installed app's (ADR 0012). main.rs refuses to start a
  // debug build without it.
  const dev = JSON.parse(tauriDevConfText) as Partial<TauriConf>;
  expect(dev.identifier).toBe(tauriConf.identifier + '.dev');
  expect(dev.identifier!.toLowerCase().replace(/[-\s]/g, '')).not.toBe('lifestats');
  expect(dev.productName).toBe('Life Stats (dev)');
  expect(Object.keys(dev).sort()).toEqual(['$schema', 'identifier', 'productName']);
  expect((JSON.parse(desktopPackageText) as { scripts: Record<string, string> }).scripts.dev).toBe(
    'tauri dev --config src-tauri/tauri.dev.conf.json',
  );
  expect(mainRs).toContain('identifier.ends_with(".dev")');
});

test('the page may call the two storage commands and nothing else', () => {
  // ADR 0012: db_query and db_batch, declared in build.rs, registered in main.rs, allowed by the one capability.
  const capability = JSON.parse(capabilityText) as { windows: string[]; permissions: string[]; remote?: unknown };
  expect(Object.keys(capabilities)).toHaveLength(1);
  expect(capability.windows).toEqual(['main']);
  expect(capability.permissions).toEqual(['core:default', 'allow-db-query', 'allow-db-batch']);
  expect(capability).not.toHaveProperty('remote');
  expect(lf(buildRs)).toContain('.commands(&["db_query", "db_batch"])');
  expect(mainRs).toContain('generate_handler![db_query, db_batch]');
  expect(mainRs.match(/#\[tauri::command/g)).toHaveLength(2);
});

test('the page’s Tauri API moves with the tauri crate', () => {
  const crate = new Map(cargoDependencies()).get('tauri')!.replace(/^=/, '');
  const api = webPackage.dependencies?.['@tauri-apps/api'] ?? '';
  expect(api.split('.').slice(0, 2), 'the same minor version').toEqual(crate.split('.').slice(0, 2));
});

test('the workflows use actions that run on Node 24', () => {
  // GitHub is retiring Node 20 for actions. These are the first major versions of each action we use that run on
  // Node 24, so a copied old snippet can't bring Node 20 back.
  const firstOnNode24: Record<string, number> = {
    'actions/checkout': 5,
    'actions/setup-node': 5,
    'actions/cache': 5,
    'actions/upload-artifact': 6,
    'actions/download-artifact': 7,
  };
  let found = 0;
  for (const [name, text] of Object.entries(workflows)) {
    for (const [, action = '', major = ''] of text.matchAll(/uses:\s*(actions\/[\w-]+)@v(\d+)/g)) {
      found++;
      expect(firstOnNode24, `${name}: check which version of ${action} runs on Node 24`).toHaveProperty([action]);
      expect(Number(major), `${name}: ${action}@v${major} runs on Node 20`).toBeGreaterThanOrEqual(
        firstOnNode24[action]!,
      );
    }
  }
  expect(found).toBeGreaterThan(0);
});

test('the release workflow only runs when started by hand, until the first usable version', () => {
  // Rebuild mode: no release, so neither a pull request nor a tag (v0-python) may start it.
  const release = lf(Object.entries(workflows).find(([name]) => name.endsWith('/release.yml'))![1]);
  const on = /^on:\n((?: .*\n)*)/m.exec(release)?.[1] ?? '';
  expect(on.trim()).toBe('workflow_dispatch:');
  expect(release).toMatch(/^permissions:\n {2}contents: read$/m);
});

test('the page and the app use the same icon', () => {
  expect(pageIcon, 'draw both with tools/draw-icon.ps1').toBe(appIcon);
});

test('the page’s tools are pinned, the lockfile agrees, and an ADR lists each', () => {
  // ADR 0010 for the tools of Phase 3, 0012 for the storage packages.
  const wanted = { ...webPackage.dependencies, ...webPackage.devDependencies };
  expect(Object.keys(wanted).length).toBeGreaterThan(0);
  for (const [name, version] of Object.entries(wanted)) {
    // One exact version, a pre-release such as 3.55.0-build1 included, with no ^ or ~.
    expect(version, `${name}: pin one exact version`).toMatch(/^\d+\.\d+\.\d+(-[0-9A-Za-z.]+)?$/);
    expect(webLock.packages[`node_modules/${name}`]?.version, name).toBe(version);
    expect(adrs, `${name} ${version} needs its line in an ADR`).toContain(`\`${name}\` | ${version}`);
  }
});

/** Whether Playwright would run `file` in a project: its own testMatch and testIgnore replace the config's. */
function runs(config: PlaywrightConfig, project: PlaywrightProject, file: string): boolean {
  const list = (x: unknown): string[] => (x === undefined ? [] : Array.isArray(x) ? x.map(String) : [String(x)]);
  const named = (patterns: string[]) => patterns.some((p) => p === file || p === '**/' + file);
  const match = list(project.testMatch ?? config.testMatch);
  const ignore = list(project.testIgnore ?? config.testIgnore);
  const matched = match.length === 0 ? /\.(spec|test)\.ts$/.test(file) : named(match);
  return matched && !named(ignore);
}
type PlaywrightConfig = { testMatch?: unknown; testIgnore?: unknown; projects?: PlaywrightProject[] };
type PlaywrightProject = { name?: string; testMatch?: unknown; testIgnore?: unknown };

test('npm run perf runs the speed test and nothing else; npm run e2e never runs it', async () => {
  const perf = (await import('../playwright.perf.config')).default as PlaywrightConfig;
  const e2e = (await import('../playwright.config')).default as PlaywrightConfig;
  const projects = (c: PlaywrightConfig) => c.projects ?? [{}];
  for (const p of projects(perf)) {
    expect(runs(perf, p, 'perf.spec.ts'), `perf config, project ${p.name}`).toBe(true);
    for (const other of ['log.spec.ts', 'dev.spec.ts']) {
      expect(runs(perf, p, other), `perf config, project ${p.name}, ${other}`).toBe(false);
    }
  }
  for (const p of projects(e2e)) expect(runs(e2e, p, 'perf.spec.ts'), `e2e config, project ${p.name}`).toBe(false);
});

test('the speed table says which made-up log it measured, as does its perf.json', async () => {
  const { logIn } = await import('../test/perf-reporter.mjs');
  expect(logIn({ days: 1825, metrics: 0 })).toBe('five years of made-up days');
  expect(logIn({ days: 365, metrics: 200 })).toBe('365 made-up days of 200 metrics');
  expect(logIn({ days: 90, metrics: 0 })).toBe('90 made-up days');
});

const testFiles = import.meta.glob<string>('./**/*.test.{ts,tsx}', { query: '?raw', import: 'default', eager: true });

test('every test file that draws the whole page runs on fresh modules, and only those', () => {
  // App.tsx starts the page once per module load: two files drawing <App> on shared modules would start it once.
  const drawing = Object.entries(testFiles)
    .filter(([path, text]) => path !== './project.test.ts' && /<App[\s/>]|createElement\(App\b/.test(text))
    .map(([path]) => 'src/' + path.slice(2));
  expect(drawing.length).toBeGreaterThan(0);
  expect(drawing.sort(), 'vite.config.ts, WHOLE_PAGE_TESTS').toEqual([...WHOLE_PAGE_TESTS].sort());
  const projects = (viteConfig.test?.projects ?? []).map((p) => (typeof p === 'object' && 'test' in p ? p.test : {}));
  const wholePage = projects.find((p) => p?.name === 'whole-page');
  expect(wholePage).toMatchObject({ isolate: true, include: WHOLE_PAGE_TESTS });
  // The other project runs the rest, on shared modules, and never these.
  expect(projects.find((p) => p?.name === 'shared')).toMatchObject({ isolate: false, exclude: WHOLE_PAGE_TESTS });
  expect(projects).toHaveLength(2);
});
