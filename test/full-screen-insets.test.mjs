// evomedia.net evo.polaris-app — https://github.com/evomedia-net/evo.polaris-app
// Created by Kelly Michels · dev@evomedia.net
// Licensed under the MIT License. See LICENSE.

// FULL SCREEN FILLS THE SCREEN, CAMERA HOLE AND ALL (#15).
//
// Capacitor's inset handling padded the window by the bars and the cutout
// together, so hiding the bars for full screen left a black strip the height
// of the camera hole. MainActivity does the padding instead. These hold the
// pieces that have to stay together; the emulator check in the PR is what
// showed the strip gone.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const read = (rel) => readFileSync(fileURLToPath(new URL(`../${rel}`, import.meta.url)), 'utf8');
const config = JSON.parse(read('capacitor.config.json'));
const activity = read('android/app/src/main/java/net/evomedia/polaris/MainActivity.java');

test('Capacitor\'s own inset padding is off, so only MainActivity pads the window', () => {
  assert.equal(config.plugins.SystemBars.insetsHandling, 'disable');
  assert.match(activity, /ViewCompat\.setOnApplyWindowInsetsListener\(decor,/);
});

test('with the bars showing the window keeps clear of them and the cutout; in full screen of nothing', () => {
  assert.match(activity, /Insets pad = full \? Insets\.NONE : Insets\.max\(bars, cutout\);/);
  // The page is told the cutout in full screen only, and nothing otherwise.
  assert.match(activity, /publish\(full \? cutout : Insets\.NONE\);/);
  // The keyboard still lifts the bottom.
  assert.match(activity, /keyboard \? ime\.bottom : pad\.bottom/);
});

test('the window may draw under the cutout, so full screen reaches the top edge', () => {
  assert.match(activity, /LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS/);
});
