// evomedia.net evo.polaris-app — https://github.com/evomedia-net/evo.polaris-app
// Created by Kelly Michels · dev@evomedia.net
// Licensed under the MIT License. See LICENSE.

// WHAT THE APP NEEDS THAT A PHONE'S WEB VIEW DOES NOT GIVE IT.
//
// Polaris is used unchanged inside the store app. This plain script runs
// before it and fills the one gap that matters:
//
//   * SPEECH ON ANDROID. "Reads its numbers out loud" is the app's promise
//     to anyone who cannot look at the screen while at the mount, and
//     Android's WebView has no working speechSynthesis -- in Chrome the
//     button speaks, in the app it would say "This browser has no speech
//     engine". So on Android, speechSynthesis and SpeechSynthesisUtterance
//     are provided here and handed to the phone's own text-to-speech engine
//     through the TextToSpeech plugin. Polaris's code does not change.
//
//   * FULL SCREEN THAT IS FULL. The web Fullscreen API fills the app's
//     window but leaves the phone's status and navigation bars showing. So
//     entering full screen hides them, and leaving shows them again.
//
// In a browser (no Capacitor) this does nothing.
/** env(safe-area-inset-X) -> max(env(safe-area-inset-X), var(--app-inset-X, 0px)), everywhere in one value. */
function foldEnv(value) {
  return String(value).replace(/env\(\s*safe-area-inset-(top|right|bottom|left)\s*\)/g,
    function (m, side) { return 'max(' + m + ', var(--app-inset-' + side + ', 0px))'; });
}

(function () {
  var C = window.Capacitor;
  if (!C || typeof C.isNativePlatform !== 'function' || !C.isNativePlatform()) return;

  document.addEventListener('fullscreenchange', function () {
    var bars = C.Plugins && C.Plugins.SystemBars;
    if (!bars) return;
    (document.fullscreenElement ? bars.hide() : bars.show()).catch(function () {});
  });

  if (C.getPlatform() !== 'android') return;

  //   * A CAMERA HOLE IN FULL SCREEN (#15). With the bars hidden the app's
  //     window runs under the camera hole (MainActivity), and hands the hole's
  //     inset over as window.__polarisAppInsets. polaris keeps its full-screen
  //     controls clear with env(safe-area-inset-*), which the app's WebView
  //     leaves at 0 (no viewport-fit=cover, and older WebViews have no env()
  //     values at all). So each of those becomes
  //     max(env(safe-area-inset-X), var(--app-inset-X, 0px)) -- polaris's own
  //     rule, with the app's figure as a floor -- and the figures are set on
  //     the root. polaris's stylesheet is not touched on disk.
  var SIDES = ['top', 'right', 'bottom', 'left'];
  function foldRules(rules) {
    for (var i = 0; i < rules.length; i++) {
      var r = rules[i];
      if (r.cssRules) foldRules(r.cssRules);
      var st = r.style;
      if (!st) continue;
      for (var j = 0; j < st.length; j++) {
        var prop = st[j], val = st.getPropertyValue(prop);
        if (val.indexOf('safe-area-inset-') < 0 || val.indexOf('--app-inset-') >= 0) continue;
        st.setProperty(prop, foldEnv(val), st.getPropertyPriority(prop));
      }
    }
  }
  function foldSheets() {
    var sheets = document.styleSheets || [];
    for (var i = 0; i < sheets.length; i++) {
      var rules;
      try { rules = sheets[i].cssRules; } catch (e) { continue; }   // another origin's sheet
      if (rules && !sheets[i].__polarisFolded) { foldRules(rules); sheets[i].__polarisFolded = true; }
    }
  }
  window.__polarisApplyInsets = function () {
    foldSheets();
    var v = window.__polarisAppInsets || {};
    for (var i = 0; i < SIDES.length; i++) {
      document.documentElement.style.setProperty('--app-inset-' + SIDES[i], (+v[SIDES[i]] || 0) + 'px');
    }
  };
  document.addEventListener('DOMContentLoaded', foldSheets);
  window.addEventListener && window.addEventListener('load', window.__polarisApplyInsets);

  function call(method, options) {
    var p = C.Plugins && C.Plugins.TextToSpeech;
    if (p && typeof p[method] === 'function') return p[method](options || {});
    return C.nativePromise('TextToSpeech', method, options || {});
  }

  function Utterance(text) {
    this.text = String(text == null ? '' : text);
    this.lang = 'en-US';
    this.rate = 1;
    this.pitch = 1;
    this.volume = 1;
    this.onend = null;
    this.onerror = null;
  }

  var synth = {
    speaking: false,
    pending: false,
    paused: false,
    speak: function (u) {
      synth.speaking = true;
      call('speak', { text: u.text, lang: u.lang, rate: u.rate, pitch: u.pitch, volume: u.volume })
        .then(function () { synth.speaking = false; if (u.onend) u.onend({ utterance: u }); })
        .catch(function (e) { synth.speaking = false; if (u.onerror) u.onerror({ utterance: u, error: String(e) }); });
    },
    cancel: function () { synth.speaking = false; call('stop').catch(function () {}); },
    pause: function () {},
    resume: function () {},
    getVoices: function () { return []; },
  };

  // speechSynthesis is an accessor on Window.prototype in some engines, so
  // plain assignment can be silently ignored. Define it on window itself.
  Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
  Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: Utterance, configurable: true, writable: true });
})();
