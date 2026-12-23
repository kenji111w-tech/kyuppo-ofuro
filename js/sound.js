/* キュッポのおふろ：効果音（WebAudio で その場で作る。音のファイルなし）
   設定書 v1 の 4つの 家族（master 0.45）：①UI＝短い サイン 1〜2音（tap・drop）②よい＝上がる 2〜3音（pop・chain）
   ③こまる＝低い 1音＋ノイズ（warn・over・drain）④大きな ほめ＝ファンファーレ 1〜2秒（best。鳴る 間 BGM は 小さく）
   plop（ちゃぽん）・faucet（じゃー）は おふろの 音（前と 同じ 考え） */
(function () {
  'use strict';
  var ctx = null, master = null, muted = false;

  function ensure() {
    if (!ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}   // iOS：消音スイッチでも 鳴る
        ctx = new AC(); master = ctx.createGain(); master.gain.value = 0.45; master.connect(ctx.destination);
      } catch (e) { ctx = null; return null; }
    }
    return ctx;
  }
  // iOS：電話・アラーム・ほかのアプリの音で止まったら（suspended / interrupted）、次のタップで戻す
  function unlock() {
    var c = ensure(); if (!c) return;
    if (c.state !== 'running' && !document.hidden) { try { c.resume(); } catch (e) {} }
  }
  ['pointerdown', 'touchend', 'keydown'].forEach(function (ev) { window.addEventListener(ev, unlock, { capture: true, passive: true }); });

  function tone(freq, freq2, dur, type, vol, delay) {
    var c = ctx; if (!c || muted || c.state !== 'running') return;
    var t0 = c.currentTime + (delay || 0);
    var o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t0);
    if (freq2) o.frequency.exponentialRampToValueAtTime(freq2, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol || 0.3, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + dur + 0.02);
  }
  function noise(dur, vol, hp, delay) {
    var c = ctx; if (!c || muted || c.state !== 'running') return;
    var t0 = c.currentTime + (delay || 0), n = Math.floor(c.sampleRate * dur);
    var buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    var s = c.createBufferSource(); s.buffer = buf;
    var f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = hp || 1200; f.Q.value = 0.8;
    var g = c.createGain(); g.gain.value = vol || 0.2;
    s.connect(f); f.connect(g); g.connect(master); s.start(t0);
  }

  window.OfuroSound = {
    unlock: unlock,
    ctx: function () { return ensure(); },   // 音楽（kyu-music.js）も 同じ AudioContext を使う
    setMuted: function (m) { muted = !!m; },
    isMuted: function () { return muted; },
    state: function () { return ctx ? ctx.state : 'none'; },
    plop: function (k) { k = k == null ? 0.6 : k; tone(520 + 200 * k, 160, 0.18, 'sine', 0.25 + 0.2 * k); noise(0.12, 0.08 + 0.1 * k, 900); },
    drop: function () { tone(700, 560, 0.06, 'triangle', 0.08); },
    pop: function (n, chain) {
      var base = 660 * Math.pow(1.122, Math.min(8, (chain || 1) - 1));
      for (var i = 0; i < Math.min(5, n); i++) tone(base * (1 + i * 0.25), base * (1.6 + i * 0.25), 0.09, 'sine', 0.22, i * 0.045);
      noise(0.06, 0.12, 3000);
    },
    chain: function (chain) {
      var notes = [523, 659, 784, 1047, 1319];
      for (var i = 0; i < Math.min(5, chain + 1); i++) tone(notes[i], null, 0.14, 'triangle', 0.16, 0.12 + i * 0.07);
    },
    drain: function () { tone(520, 150, 0.45, 'sine', 0.2); tone(390, 110, 0.5, 'triangle', 0.1, 0.08); noise(0.5, 0.1, 500, 0.05); }, // せんが ぬけて ごぼごぼ
    faucet: function () { noise(0.6, 0.08, 2200); },
    warn: function () { tone(311, 277, 0.16, 'triangle', 0.12); noise(0.08, 0.05, 700); },
    over: function () { tone(392, 175, 0.55, 'triangle', 0.22); noise(0.5, 0.1, 700); },
    best: function () {   // ファンファーレ 1.4 秒
      [[784, 0], [988, 0.1], [1175, 0.2], [1568, 0.32]].forEach(function (a) { tone(a[0], null, 0.22, 'triangle', 0.16, a[1]); });
      [784, 988, 1175].forEach(function (f) { tone(f, null, 0.9, 'sine', 0.06, 0.5); tone(f * 2, null, 0.7, 'triangle', 0.03, 0.5); });
    },
    tap: function () { tone(880, null, 0.05, 'sine', 0.09); tone(1319, null, 0.06, 'sine', 0.06, 0.045); }
  };
})();
