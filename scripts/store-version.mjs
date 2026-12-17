// evomedia.net evo.polaris-app — https://github.com/evomedia-net/evo.polaris-app
// Created by Kelly Michels · dev@evomedia.net
// Licensed under the MIT License. See LICENSE.

// THE STORE VERSION NUMBERS, FROM THE POLARIS VERSION THE APP CARRIES.
//
// polaris has a five-part version, v{major}.{rc}.{beta}.{alpha}.{build},
// compared left to right. The stores want less:
//
//   Android  versionName  any text      -> the polaris version as written,
//                                          then "-{shell}" for a shell revision
//            versionCode  one integer   -> the five parts as digits, then the
//                                          shell revision as one more digit
//   iOS      MARKETING_VERSION  at most three numbers
//                           -> {major}.{rc*10 + beta}.{alpha*100000 + build}
//            CURRENT_PROJECT_VERSION -> the same integer as versionCode
//
// THE SHELL REVISION (package.json polaris.shell, 0 to 9). A change to the
// app around polaris -- the native window, the shim, the plugins -- needs a
// store upload of its own when no polaris release is coming, and both stores
// refuse a number that is not higher. So the shell gets the last digit:
// 0.0.1.0.76 is 10000760, its first shell fix 10000761, and the next polaris
// release goes back to shell 0 and is higher than either (10000770). The
// digit was added at 0.0.1.0.76, whose one Play upload was 1000076; every
// number from here on is above that. (#15)
//
// Both stores refuse an upload whose number is not higher than the last one,
// so the one property that matters is that the mapping keeps the order. It
// does while rc, beta and alpha stay under 10, build under 100000 and the
// shell under 10, and the integer stays at or under Play's 2,100,000,000,
// which it does up to 2.1.0.0.0. Past any of those this throws rather than hand a store
// a number that goes backwards; the scheme then needs widening on purpose.
//
// Usage: node scripts/store-version.mjs          prints the numbers
//        node scripts/store-version.mjs --apply  writes them into both projects

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
export const GRADLE = 'android/app/build.gradle';
export const PBXPROJ = 'ios/App/App.xcodeproj/project.pbxproj';

/** The highest versionCode Google Play accepts. */
export const PLAY_MAX = 2100000000;

/** The store numbers for one polaris version, or a throw if it will not fit. */
export function storeVersion(version, shell = 0) {
  const m = /^v?(\d+)\.(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(String(version).trim());
  if (!m) throw new Error(`"${version}" is not a five-part polaris version`);
  const [major, rc, beta, alpha, build] = m.slice(1).map(Number);
  if (!Number.isInteger(shell) || shell < 0) throw new Error(`shell revision ${shell} is not a whole number`);
  for (const [name, v, max] of [['rc', rc, 9], ['beta', beta, 9], ['alpha', alpha, 9], ['build', build, 99999], ['major', major, 2], ['shell', shell, 9]]) {
    if (v > max) throw new Error(`${version}: ${name} ${v} is past ${max}, where the store numbers stop keeping their order`);
  }
  const versionCode = ((((major * 10 + rc) * 10 + beta) * 10 + alpha) * 100000 + build) * 10 + shell;
  if (versionCode > PLAY_MAX) throw new Error(`${version}: versionCode ${versionCode} is past Play's ceiling of ${PLAY_MAX}`);
  return {
    versionName: `${major}.${rc}.${beta}.${alpha}.${build}${shell ? `-${shell}` : ''}`,
    versionCode,
    marketingVersion: `${major}.${rc * 10 + beta}.${alpha * 100000 + build}`,
    buildNumber: String(versionCode),
  };
}

/** The polaris version this app is pinned to. */
export function pinnedVersion(root = ROOT) {
  return JSON.parse(readFileSync(`${root}/package.json`, 'utf8')).polaris.version;
}

/** The shell revision on top of it: 0 unless the app changed without a polaris release. */
export function pinnedShell(root = ROOT) {
  return JSON.parse(readFileSync(`${root}/package.json`, 'utf8')).polaris.shell || 0;
}

/** Rewrite both projects' numbers; returns the files it changed. */
export function apply(root = ROOT, version = pinnedVersion(root), shell = pinnedShell(root)) {
  const v = storeVersion(version, shell);
  const changed = [];
  const edit = (rel, fn) => {
    const file = `${root}/${rel}`;
    const before = readFileSync(file, 'utf8');
    const after = fn(before);
    if (after !== before) { writeFileSync(file, after); changed.push(rel); }
  };
  edit(GRADLE, (s) => s
    .replace(/versionCode \d+/, `versionCode ${v.versionCode}`)
    .replace(/versionName "[^"]*"/, `versionName "${v.versionName}"`));
  edit(PBXPROJ, (s) => s
    .replace(/MARKETING_VERSION = [^;]+;/g, `MARKETING_VERSION = ${v.marketingVersion};`)
    .replace(/CURRENT_PROJECT_VERSION = [^;]+;/g, `CURRENT_PROJECT_VERSION = ${v.buildNumber};`));
  return changed;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const version = pinnedVersion(), shell = pinnedShell();
  const v = storeVersion(version, shell);
  console.log(`polaris ${version}${shell ? `, shell revision ${shell}` : ''}\n  Android versionName ${v.versionName}, versionCode ${v.versionCode}\n  iOS ${v.marketingVersion} (${v.buildNumber})`);
  if (process.argv.includes('--apply')) {
    const changed = apply();
    console.log(changed.length ? `  wrote ${changed.join(', ')}` : '  both projects already carry these numbers');
  }
}
