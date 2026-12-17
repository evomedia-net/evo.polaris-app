// evomedia.net evo.polaris-app — https://github.com/evomedia-net/evo.polaris-app
// Created by Kelly Michels · dev@evomedia.net
// Licensed under the MIT License. See LICENSE.

// THE PLAY SCREENSHOTS, TAKEN INSIDE THE ANDROID APP.
//
// make-store-images.mjs shoots the same polaris files in a desktop Chrome
// sized like each device. This shoots the app itself: the debug build,
// installed on an Android emulator, with the screen set to each Play size.
// Every picture is the phone's own screenshot (`adb exec-out screencap`),
// status bar and all, so "a script opened the app, pressed its buttons and
// saved each screen" is literally what happened.
//
// The script drives the app the way make-store-images.mjs drives Chrome:
// through the WebView's DevTools socket, which a debug build opens. Same
// scenes, same pinned night over Dallas, same seeded settings (bootScript).
// The status bar is put in Android's demo mode, so it shows the scene's
// 10:30 PM, a full battery and no notifications rather than whatever the
// emulator had.
//
// Usage, with one emulator booted and nothing else attached:
//   cd android && gradlew assembleDebug
//   adb install -r android/app/build/outputs/apk/debug/app-debug.apk
//   node scripts/make-store-screens-android.mjs
// DEVICE=phone shoots one device, ONLY=2-sky one scene. ADB is the adb binary
// if it is not on PATH. The screen size, density and rotation are put back
// at the end.

import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync, inflateSync } from 'node:zlib';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEVICES, SCENES, bootScript } from './make-store-images.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const ADB = process.env.ADB || 'adb';
const PACKAGE = 'net.evomedia.polaris';
const ORIGIN = 'https://localhost';          // where Capacitor serves the bundled site
const PORT = 9444;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function adb(...args) {
  const r = spawnSync(ADB, args, { encoding: 'buffer', maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0) throw new Error(`adb ${args.join(' ')}: ${r.stderr.toString().trim()}`);
  return r.stdout;
}
const sh = (cmd) => adb('shell', cmd).toString().trim();

/** One emulator and nothing else: a phone would have its screen size changed under it. */
function checkDevice() {
  const lines = adb('devices').toString().split(/\r?\n/).slice(1).filter((l) => /\tdevice$/.test(l));
  if (lines.length !== 1 || !lines[0].startsWith('emulator-')) {
    throw new Error(`Needs exactly one emulator attached, and nothing else; adb sees: ${lines.join(', ') || 'nothing'}`);
  }
  if (!sh(`pm list packages ${PACKAGE}`).includes(PACKAGE)) throw new Error(`${PACKAGE} is not installed; install the debug APK first.`);
}

function demoMode(on) {
  const demo = (cmd, extra = '') => sh(`am broadcast -a com.android.systemui.demo -e command ${cmd} ${extra}`);
  if (!on) { demo('exit'); return; }
  sh('settings put global sysui_demo_allowed 1');
  // Android's "Viewing full screen -- swipe down to exit" card appears the
  // first time an app goes full screen, until someone presses Got it. Mark it
  // as already seen, as it is on any phone that has used full screen before.
  sh('settings put secure immersive_mode_confirmations confirmed');
  demo('enter');
  demo('clock', '-e hhmm 2230');
  demo('battery', '-e level 100 -e plugged false');
  demo('network', '-e wifi show -e level 4 -e fully true');
  demo('network', '-e mobile hide');
  demo('notifications', '-e visible false');
}

/**
 * Set the screen to a device's size: physical pixels, its density, upright or
 * on its side. `wm size` is in the panel's natural orientation -- upright on a
 * phone, on its side on a Pixel Tablet -- so the size goes in that order and
 * the rotation turns it the rest of the way. Returns the rotation used.
 */
function screenFor(dev) {
  const [pw, ph] = sh('wm size').match(/Physical size: (\d+)x(\d+)/).slice(1).map(Number);
  const naturalLand = pw > ph, land = dev.w > dev.h;
  const [long, short] = [Math.max(dev.w, dev.h), Math.min(dev.w, dev.h)].map((n) => Math.round(n * dev.dpr));
  sh(`wm size ${naturalLand ? `${long}x${short}` : `${short}x${long}`}`);
  sh(`wm density ${Math.round(dev.dpr * 160)}`);
  const rotation = land === naturalLand ? 0 : 1;
  sh('settings put system accelerometer_rotation 0');
  sh(`settings put system user_rotation ${rotation}`);
  return rotation;
}

/**
 * HOLD THE VIRTUAL PHONE UP TO THE SKY. The emulator's motion sensors drive
 * Auto Mode as a real phone's do, so the phone is pointed where the scene
 * looks: its back camera at azimuth `az`, `alt` degrees up, the screen upright
 * in front of the person holding it. Gravity and the magnetic field are set to
 * what the phone would feel there -- Dallas's field, about 24 uT across and
 * 40 down, with magnetic north 3 degrees east of true north.
 */
function aim(az, alt, rotation) {
  const r = Math.PI / 180, A = az * r, h = alt * r;
  // In east, north, up: where the back camera points, and the screen's own axes.
  const back = [Math.sin(A) * Math.cos(h), Math.cos(A) * Math.cos(h), Math.sin(h)];
  const up = [-Math.sin(A) * Math.sin(h), -Math.cos(A) * Math.sin(h), Math.cos(h)];
  const out = back.map((v) => -v);                                  // the screen faces the person
  const right = [up[1] * out[2] - up[2] * out[1], up[2] * out[0] - up[0] * out[2], up[0] * out[1] - up[1] * out[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const D = 3 * r, field = [24 * Math.sin(D), 24 * Math.cos(D), -40];
  const toDevice = (w) => {
    const [x, y, z] = [dot(w, right), dot(w, up), dot(w, out)];     // on the screen's axes
    return rotation === 1 ? [-y, x, z] : [x, y, z];                 // and on the panel's
  };
  const fmt = (v) => v.map((n) => n.toFixed(3)).join(':');
  adb('emu', 'sensor', 'set', 'acceleration', fmt(toDevice([0, 0, 9.81])));
  adb('emu', 'sensor', 'set', 'magnetic-field', fmt(toDevice(field)));
}

/**
 * The emulator's sensor fusion does not land exactly where the raw vectors
 * say, so the phone is moved the way a person would move it: aim, read the
 * app's own Az/Alt readout, and correct by the difference until it reads the
 * target to within a degree.
 */
async function holdUpTo(want, rotation, run) {
  const read = async () => JSON.parse(await run(`return JSON.stringify([document.getElementById('rdAz').textContent, document.getElementById('rdAlt').textContent].map(parseFloat))`));
  let aimAz = want.az, aimAlt = want.alt, got;
  for (let i = 0; i < 8; i++) {
    aim(aimAz, aimAlt, rotation);
    // The heading settles slowly, as a real compass does: read until it stops moving.
    got = await read();
    for (let t = 0; t < 20; t++) {
      await sleep(1000);
      const next = await read();
      const still = Math.abs(((next[0] - got[0] + 540) % 360) - 180) <= 0.5 && Math.abs(next[1] - got[1]) <= 0.5;
      got = next;
      if (still) break;
    }
    if (process.env.DEBUG) console.log("  aimed", aimAz.toFixed(1), aimAlt.toFixed(1), "reads", got);
    const dAz = ((want.az - got[0] + 540) % 360) - 180, dAlt = want.alt - got[1];
    if (Math.abs(dAz) <= 1 && Math.abs(dAlt) <= 1) return;
    aimAz = (aimAz + dAz + 360) % 360;
    aimAlt = Math.max(-89, Math.min(89, aimAlt + dAlt));
  }
  throw new Error(`could not hold the phone on ${want.az}/${want.alt}: the app reads ${got[0]}/${got[1]}`);
}

/** Polaris, from Dallas: due north, at the latitude. */
const POLE = { az: 0, alt: 32.8 };

/**
 * A scene's steps, minus what the desktop shots fake for want of a compass:
 * there the view is switched to Auto Mode and the arrow pad hidden by a style.
 * Here the phone has sensors, so the script aims it and switches to Auto Mode
 * itself, and the app hides the pad on its own.
 */
function androidSetup(scene) {
  const at = scene.setup.indexOf('// Back to Auto Mode');
  return at < 0 ? scene.setup : scene.setup.slice(0, at);
}
const TARGETED = (scene) => /tgtConst|tgtGalaxies/.test(scene.setup);

/** Start the app afresh and connect to its WebView. */
async function launch() {
  sh(`am force-stop ${PACKAGE}`);
  sh(`am start -W -n ${PACKAGE}/.MainActivity`);
  let socket;
  for (let i = 0; i < 40 && !socket; i++) {
    await sleep(250);
    const pid = sh(`pidof ${PACKAGE}`);
    if (pid && sh('cat /proc/net/unix').includes(`webview_devtools_remote_${pid}`)) socket = `webview_devtools_remote_${pid}`;
  }
  if (!socket) throw new Error('The app never opened its WebView DevTools socket. Is this the debug build?');
  adb('forward', `tcp:${PORT}`, `localabstract:${socket}`);
  let page;
  for (let i = 0; i < 40 && !page; i++) {
    try { page = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find((t) => t.type === 'page' && t.url.startsWith(ORIGIN)); } catch { /* not yet */ }
    if (!page) await sleep(250);
  }
  if (!page) throw new Error('The app\'s page never appeared on its DevTools socket.');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.addEventListener('open', r); ws.addEventListener('error', j); });
  let id = 0;
  const pending = new Map();
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const n = ++id;
    pending.set(n, (m) => (m.error ? reject(new Error(`${method}: ${m.error.message}`)) : resolve(m.result)));
    ws.send(JSON.stringify({ id: n, method, params }));
  });
  return { ws, send };
}

/**
 * screencap writes RGBA; Play wants a 24-bit PNG with no alpha. The screen is
 * opaque, so dropping the channel loses nothing: undo the PNG row filters,
 * keep R, G and B, and write it back unfiltered.
 */
export function rgbaToRgb(png) {
  const chunks = [];
  let ihdr;
  const idat = [];
  for (let o = 8; o < png.length;) {
    const len = png.readUInt32BE(o), type = png.toString('latin1', o + 4, o + 8), data = png.subarray(o + 8, o + 8 + len);
    if (type === 'IHDR') ihdr = Buffer.from(data);
    else if (type === 'IDAT') idat.push(data);
    o += 12 + len;
  }
  const w = ihdr.readUInt32BE(0), h = ihdr.readUInt32BE(4);
  if (ihdr[8] !== 8 || ihdr[9] !== 6 || ihdr[12] !== 0) {
    if (ihdr[9] === 2) return png;                       // already RGB
    throw new Error(`unexpected PNG: depth ${ihdr[8]}, colour type ${ihdr[9]}, interlace ${ihdr[12]}`);
  }
  const raw = inflateSync(Buffer.concat(idat)), bpp = 4, stride = w * bpp;
  const out = Buffer.alloc(h * (1 + w * 3));
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], row = Buffer.from(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)));
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? row[i - bpp] : 0, b = prev[i], c = i >= bpp ? prev[i - bpp] : 0;
      let p = 0;
      if (f === 1) p = a; else if (f === 2) p = b; else if (f === 3) p = (a + b) >> 1;
      else if (f === 4) { const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c); p = pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      row[i] = (row[i] + p) & 255;
    }
    const at = y * (1 + w * 3);
    for (let x = 0; x < w; x++) row.copy(out, at + 1 + x * 3, x * 4, x * 4 + 3);
    prev = row;
  }
  ihdr[9] = 2;
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type, 'latin1'), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
    return Buffer.concat([len, td, crc]);
  };
  chunks.push(png.subarray(0, 8), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(out, { level: 9 })), chunk('IEND', Buffer.alloc(0)));
  return Buffer.concat(chunks);
}

const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
function crc32(buf) { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

function write(file, data) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, data);
  console.log(`wrote ${file.replace(ROOT, '').replace(/\\/g, '/')}`);
}

async function main() {
  checkDevice();
  const before = { size: sh('wm size'), density: sh('wm density') };
  demoMode(true);
  try {
    for (const dev of DEVICES.filter((d) => d.dir === 'store/play' && (!process.env.DEVICE || d.prefix === process.env.DEVICE))) {
      const rotation = screenFor(dev);
      await sleep(1500);
      for (const scene of SCENES.filter((s) => (!process.env.ONLY || s.name === process.env.ONLY) && (!dev.scenes || dev.scenes.includes(s.name)))) {
        aim(POLE.az, POLE.alt, rotation);
        const { ws, send } = await launch();
        await send('Page.enable');
        await send('Page.addScriptToEvaluateOnNewDocument', { source: bootScript(ORIGIN, scene) });
        await send('Page.reload', { ignoreCache: false });
        await sleep(4000);
        const run = (js) => send('Runtime.evaluate', {
          expression: `(async () => { const wait = (ms) => new Promise((r) => setTimeout(r, ms)); ${js} })()`,
          awaitPromise: true, userGesture: true, returnByValue: true,
        }).then((r) => r.result.value);
        const state = () => run(`return JSON.stringify({t: Math.round(performance.now()), w: innerWidth, h: innerHeight, align: document.getElementById('modeAlignBtn').getAttribute('aria-selected'), fs: !!document.fullscreenElement, full: document.documentElement.dataset.skyfull, mode: document.getElementById('fullMode').textContent, az: document.getElementById('rdAz').textContent, alt: document.getElementById('rdAlt').textContent})`);
        // The sky's full-screen view and the browser's Fullscreen API are two
        // things: polaris can show the first while the page was too new for
        // the second, and then the phone's bars stay. If so, start the scene over.
        // A slow emulator can still be starting polaris when the reload's
        // fixed wait is up, and a press before its handlers exist does nothing.
        const ready = async () => {
          for (let t = 0; t < 30; t++) {
            if (await run(`return document.readyState === 'complete' && !!document.getElementById('modeAlignBtn').onclick`)) return;
            await sleep(500);
          }
          throw new Error(`${dev.prefix}-${scene.name}: polaris never finished starting`);
        };
        await ready();
        for (let i = 0; ; i++) {
          await run(androidSetup(scene));
          if (!scene.setup.includes('fullBtn') || JSON.parse(await state()).fs) break;
          if (i === 3) throw new Error(`${dev.prefix}-${scene.name}: the app would not go full screen`);
          await send('Page.reload', { ignoreCache: false });
          await sleep(3000);
          await ready();
        }
        if (process.env.DEBUG) console.log('after setup', await state());
        // Where the view should point: the tracked target, which tracking
        // has put the view on in Manual Mode, or else the pole. Then the phone
        // is held up to it and the view handed back to the phone -- Auto Mode,
        // as someone standing under that sky would see it.
        const aimAt = { ...POLE };
        if (TARGETED(scene)) {
          const [az, alt] = JSON.parse(await run(`return JSON.stringify([document.getElementById('rdAz').textContent, document.getElementById('rdAlt').textContent].map(parseFloat))`));
          Object.assign(aimAt, { az, alt });
        }
        if (scene.setup.includes('fullBtn')) {
          await run(`const fm = document.getElementById('fullMode');
                     if (/Auto/.test(fm.textContent)) { fm.click(); await wait(800); }`);
          await holdUpTo(aimAt, rotation, run);
        }
        // Android's one-time "swipe to see the bars" notice and polaris's own
        // first-time hints are a person's to dismiss, so press Got it.
        await run(`for (const n of document.querySelectorAll('button')) if (n.textContent.trim() === 'Got it') n.click();`);
        await sleep(2500);
        if (process.env.DEBUG) console.log('before the shot', await state());
        ws.close();
        const png = rgbaToRgb(adb('exec-out', 'screencap', '-p'));
        const want = [dev.w, dev.h];
        const [pw, ph] = [png.readUInt32BE(16), png.readUInt32BE(20)];
        if (pw !== Math.round(want[0] * dev.dpr) || ph !== Math.round(want[1] * dev.dpr)) {
          throw new Error(`${dev.prefix}-${scene.name}: the screen came out ${pw}x${ph}, not ${Math.round(want[0] * dev.dpr)}x${Math.round(want[1] * dev.dpr)}`);
        }
        write(join(ROOT, dev.dir, `${dev.prefix}-${scene.name}.png`), png);
      }
    }
  } finally {
    demoMode(false);
    sh(`am force-stop ${PACKAGE}`);
    sh('settings put system user_rotation 0');
    sh(/Override size/.test(before.size) ? `wm size ${before.size.match(/Override size: (\S+)/)[1]}` : 'wm size reset');
    sh(/Override density/.test(before.density) ? `wm density ${before.density.match(/Override density: (\d+)/)[1]}` : 'wm density reset');
    try { adb('forward', '--remove', `tcp:${PORT}`); } catch { /* already gone */ }
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((e) => { console.error(e.message); process.exit(1); });
}
