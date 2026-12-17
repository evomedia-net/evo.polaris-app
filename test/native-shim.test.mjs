// evomedia.net evo.polaris-app — https://github.com/evomedia-net/evo.polaris-app
// Created by Kelly Michels · dev@evomedia.net
// Licensed under the MIT License. See LICENSE.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const src = readFileSync(fileURLToPath(new URL('../src/native-shim.js', import.meta.url)), 'utf8');

/** Run the shim in a fake window; returns the window and what reached the plugins. */
function run({ platform = 'android', native = true, capacitor = true, sheets = [] } = {}) {
  const calls = [];
  const listeners = {};
  const winListeners = {};
  const rootStyle = {};
  const window = { addEventListener: (t, f) => { winListeners[t] = f; } };
  const document = {
    fullscreenElement: null,
    addEventListener: (t, f) => { listeners[t] = f; },
    styleSheets: sheets,
    documentElement: { style: { setProperty: (k, v) => { rootStyle[k] = v; } } },
  };
  if (capacitor) {
    window.Capacitor = {
      isNativePlatform: () => native,
      getPlatform: () => platform,
      Plugins: {
        TextToSpeech: {
          speak: (o) => { calls.push(['speak', o]); return Promise.resolve(); },
          stop: () => { calls.push(['stop']); return Promise.resolve(); },
        },
        SystemBars: {
          hide: () => { calls.push(['hide']); return Promise.resolve(); },
          show: () => { calls.push(['show']); return Promise.resolve(); },
        },
      },
    };
  }
  vm.runInNewContext(src, { window, document, Object, String, Promise });
  return { window, document, calls, listeners, winListeners, rootStyle };
}

/** A stand-in for one CSS rule: its declarations, readable and writable as the CSSOM's are. */
function rule(decls) {
  const props = Object.keys(decls);
  const style = Object.assign([...props], {
    getPropertyValue: (p) => decls[p],
    getPropertyPriority: () => '',
    setProperty: (p, v) => { decls[p] = v; },
  });
  return { style, decls };
}

test('in a browser it does nothing', () => {
  const { window, listeners } = run({ capacitor: false });
  assert.equal(window.speechSynthesis, undefined);
  assert.equal(listeners.fullscreenchange, undefined);
});

test('on Android, polaris\'s speech calls reach the phone\'s text-to-speech', async () => {
  const { window, calls } = run();
  // Exactly what polaris does when Speak is pressed (site/src/app.js).
  window.speechSynthesis.cancel();
  const u = new window.SpeechSynthesisUtterance('Set the altitude axis to thirty-two degrees');
  u.rate = 0.92;
  window.speechSynthesis.speak(u);
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(calls[0], ['stop']);
  assert.equal(calls[1][0], 'speak');
  assert.equal(calls[1][1].text, 'Set the altitude axis to thirty-two degrees');
  assert.equal(calls[1][1].rate, 0.92);
});

test('on iOS the web view speaks for itself, so speech is left alone', () => {
  const { window } = run({ platform: 'ios' });
  assert.equal(window.speechSynthesis, undefined);
});

test('full screen hides the phone\'s bars, and leaving shows them', async () => {
  const { document, calls, listeners } = run({ platform: 'ios' });
  document.fullscreenElement = {};
  listeners.fullscreenchange();
  document.fullscreenElement = null;
  listeners.fullscreenchange();
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(calls, [['hide'], ['show']]);
});

test('on Android, polaris\'s safe-area rules also keep clear of the camera hole the app reports (#15)', () => {
  const top = rule({ top: 'max(0.6rem, env(safe-area-inset-top))', color: 'red' });
  const land = rule({ left: 'calc(max(0.6rem, env(safe-area-inset-left)) + 9.5rem)' });
  const media = { cssRules: [land] };
  const foreign = { get cssRules() { throw new Error('SecurityError'); } };
  const { window, rootStyle } = run({ sheets: [{ cssRules: [top, media] }, foreign] });

  // Full screen: MainActivity hands over the cutout's inset, in CSS pixels.
  window.__polarisAppInsets = { top: 48, right: 0, bottom: 0, left: 0 };
  window.__polarisApplyInsets();
  assert.equal(top.decls.top, 'max(0.6rem, max(env(safe-area-inset-top), var(--app-inset-top, 0px)))');
  assert.equal(land.decls.left, 'calc(max(0.6rem, max(env(safe-area-inset-left), var(--app-inset-left, 0px))) + 9.5rem)');
  assert.equal(top.decls.color, 'red', 'other declarations are left alone');
  assert.deepEqual(rootStyle, { '--app-inset-top': '48px', '--app-inset-right': '0px', '--app-inset-bottom': '0px', '--app-inset-left': '0px' });

  // Leaving full screen: zeros, and the rules are not folded twice.
  window.__polarisAppInsets = { top: 0, right: 0, bottom: 0, left: 0 };
  window.__polarisApplyInsets();
  assert.equal(rootStyle['--app-inset-top'], '0px');
  assert.equal((top.decls.top.match(/--app-inset-top/g) || []).length, 1);
});

test('on iOS the safe-area rules are left to the web view', () => {
  const top = rule({ top: 'max(0.6rem, env(safe-area-inset-top))' });
  const { window } = run({ platform: 'ios', sheets: [{ cssRules: [top] }] });
  assert.equal(window.__polarisApplyInsets, undefined);
  assert.equal(top.decls.top, 'max(0.6rem, env(safe-area-inset-top))');
});
