// evomedia.net evo.polaris-app — https://github.com/evomedia-net/evo.polaris-app
// Created by Kelly Michels · dev@evomedia.net
// Licensed under the MIT License. See LICENSE.

// The privacy policy promises that nothing the app keeps leaves the phone.
// Android's automatic backup would copy the WebView storage, and with it the
// last location used, to the user's Google Drive, so backup stays off (#10).

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const manifest = readFileSync(
  fileURLToPath(new URL('../android/app/src/main/AndroidManifest.xml', import.meta.url)), 'utf8');

test('Android backup is off, so saved settings and the last location never leave the phone', () => {
  assert.match(manifest, /android:allowBackup="false"/);
  assert.doesNotMatch(manifest, /android:allowBackup="true"/);
});

test('the app asks for no background location', () => {
  assert.doesNotMatch(manifest, /ACCESS_BACKGROUND_LOCATION/);
});

// iOS has no manifest switch: the AppDelegate marks Library/WebKit, where
// WKWebView keeps localStorage, as excluded from iCloud and computer backups.
const appDelegate = readFileSync(
  fileURLToPath(new URL('../ios/App/App/AppDelegate.swift', import.meta.url)), 'utf8');

test('iOS keeps the web storage out of iCloud and computer backups, from launch', () => {
  assert.match(appDelegate, /appendingPathComponent\("WebKit"/);
  assert.match(appDelegate, /isExcludedFromBackup = true/);
  const launch = appDelegate.match(/didFinishLaunchingWithOptions[\s\S]*?return true/);
  assert.ok(launch, 'didFinishLaunching not found');
  assert.match(launch[0], /excludeWebStorageFromBackup\(\)/);
});
