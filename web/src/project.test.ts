// The rules the project keeps outside the page's own code: the desktop app's config, one version everywhere, the
// pinned tools and their ADRs, the workflows and the icon. Python's tests (tests/test_desktop.py, test_release.py,
// test_build_tools.py) held them until step 4.4a; they outlive the server, so they live here, in the suite CI always
// runs. The files are read through Vite (?raw, ?inline), as the page's tests read style.css.
import { expect, test } from 'vitest';
import changelog from '../../CHANGELOG.md?raw';
import desktopLockText from '../../desktop/package-lock.json?raw';
import desktopPackageText from '../../desktop/package.json?raw';
import cargoLock from '../../desktop/src-tauri/Cargo.lock?raw';
import cargoToml from '../../desktop/src-tauri/Cargo.toml?raw';
import appIcon from '../../desktop/src-tauri/icons/icon.ico?inline';
import tauriConfText from '../../desktop/src-tauri/tauri.conf.json?raw';
import webLockText from '../package-lock.json?raw';
import webPackageText from '../package.json?raw';
import pageIcon from '../public/icon.ico?inline';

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
const desktopPages = import.meta.glob<string>('../../desktop/src/*.html', {
  query: '?raw',
  import: 'default',
  eager: true,
});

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

test('the app’s own pages load no script from elsewhere', () => {
  expect(tauriConf.app.security.csp).toContain("default-src 'self'");
  expect(Object.keys(desktopPages).length).toBeGreaterThan(0);
  for (const [name, page] of Object.entries(desktopPages)) {
    expect(page, `${name}: an inline script breaks the CSP`).not.toMatch(/<script>(?!<\/script>)/);
    const outside = page.replace(/href="[^"]*\.css"/g, '').replace(/http-equiv/g, '');
    expect(outside, name).not.toContain('http');
  }
});

test('the workflows use actions that run on Node 24', () => {
  // GitHub is retiring Node 20 for actions. These are the first major versions of each action we use that run on
  // Node 24, so a copied old snippet can't bring Node 20 back.
  const firstOnNode24: Record<string, number> = {
    'actions/checkout': 5,
    'actions/setup-python': 6,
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
