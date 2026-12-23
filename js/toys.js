/* キュッポのおふろ：おもちゃの種類と絵（すべてオリジナルの図形。画像ファイルなし）
   設定書 v1（KYUPPO WORKS）：輪郭 こげ茶 #5A3E2B・目と口は 共通リグ（js/kyuppo-rig.js）の 形・左上の ツヤ。黒（#000）は 使わない。
   mood（顔）：normal・blink・focused・happy・excited・worried・surprised・sleepy … リグの 表情の 名前。形・当たりは 前と 同じ */
(function () {
  'use strict';
  var INK = '#5A3E2B', EYE = '#3A2630';

  // r: 当たり判定の半径 / d: 密度（水=1）
  var TYPES = [
    { id: 'duck',   name: 'ぷかどり', r: 27, d: 0.55, color: '#FFD23F' },
    { id: 'soap',   name: 'せっけん', r: 23, d: 0.72, color: '#F59AB8' },
    { id: 'sponge', name: 'スポンジ', r: 31, d: 0.42, color: '#C6DD4C' },
    { id: 'oke',    name: 'おけ',     r: 35, d: 0.58, color: '#7CC8F2' },
    { id: 'boat',   name: 'おふね',   r: 26, d: 0.50, color: '#F0604F' },
    { id: 'kame',   name: 'かめ',     r: 25, d: 1.60, color: '#3FA163' },  // 水より重い：底に しずむ（ステージだけ）
    { id: 'hiyoko', name: 'ひよこ',   r: 19, d: 0.40, color: '#FFF3A6' }   // 消えない・えらばれない（ステージの「ひよこ」だけ。sim.js が はじめに 浮かべる）
  ];

  function rr(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r);
    c.lineTo(x + w, y + h - r); c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    c.lineTo(x + r, y + h); c.quadraticCurveTo(x, y + h, x, y + h - r);
    c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y); c.closePath();
  }
  // 顔：リグの 目（x=±20）を gap に 合わせる。o.mouth＝口も（くちばしの ある 子は 目だけ）
  var RIG = window.KyuppoRig, P2 = {}, MOOD = 'normal';
  function face(c, x, y, gap, o) {
    var name = MOOD, X = RIG && (RIG.X[name] || RIG.X.normal), k = gap / 20;
    if (!X) { legacyEyes(c, x, y, gap * 0.4, gap, name === 'sleepy'); return; }
    var list = X.eyes.concat(o && o.mouth ? X.mouth : [], k >= 0.3 ? (X.extra || []) : []);
    c.save(); c.translate(x, y); c.scale(k, k); c.lineCap = 'round'; c.lineJoin = 'round';
    for (var i = 0; i < list.length; i++) {
      var it = list[i], p = P2[it[0]] || (P2[it[0]] = new Path2D(it[0]));
      if (it[1]) { c.fillStyle = it[1]; c.fill(p); }
      if (it[2]) { c.strokeStyle = it[2]; c.lineWidth = Math.max(it[3] || 3, 1.1 / k); c.stroke(p); }
    }
    c.restore();
  }
  function legacyEyes(c, x, y, s, gap, sleepy) {
    c.fillStyle = EYE; c.strokeStyle = EYE;
    if (sleepy) {
      c.lineWidth = s * 0.55; c.lineCap = 'round';
      [-1, 1].forEach(function (k) { c.beginPath(); c.arc(x + k * gap, y + s * 0.4, s * 1.1, Math.PI * 1.15, Math.PI * 1.85); c.stroke(); });
      return;
    }
    [-1, 1].forEach(function (k) { c.beginPath(); c.ellipse(x + k * gap, y, s, s * 1.15, 0, 0, Math.PI * 2); c.fill(); });
  }
  function cheeks(c, x, y, s, gap) {
    c.fillStyle = MOOD === 'worried' || MOOD === 'surprised' ? 'rgba(247,169,181,.45)' : 'rgba(247,169,181,.8)';
    [-1, 1].forEach(function (k) { c.beginPath(); c.ellipse(x + k * gap, y, s * 1.3, s * 0.8, 0, 0, Math.PI * 2); c.fill(); });
  }
  function shine(c, x, y, w, h) {   // ツヤ（左上・白 50%・-36°）
    c.fillStyle = 'rgba(255,255,255,.5)';
    c.beginPath(); c.ellipse(x, y, Math.max(w, h), Math.min(w, h), -0.63, 0, Math.PI * 2); c.fill();
  }

  var DRAW = {
    duck: function (c, r) { // ぷかどり：まるい体に小さな頭、平たいくちばし
      var lw = r * 0.09; c.lineWidth = lw; c.strokeStyle = INK; c.lineJoin = 'round';
      c.fillStyle = '#FFD23F';
      c.beginPath(); // 体＋しっぽ
      c.moveTo(-0.9 * r, 0.15 * r);
      c.bezierCurveTo(-0.95 * r, 0.85 * r, 0.75 * r, 0.95 * r, 0.92 * r, 0.25 * r);
      c.lineTo(1.0 * r, -0.35 * r);
      c.quadraticCurveTo(0.55 * r, -0.05 * r, 0.2 * r, -0.08 * r);
      c.quadraticCurveTo(-0.4 * r, -0.1 * r, -0.9 * r, 0.15 * r);
      c.closePath(); c.fill(); c.stroke();
      c.beginPath(); c.arc(-0.28 * r, -0.42 * r, 0.47 * r, 0, Math.PI * 2); c.fill(); c.stroke();
      c.fillStyle = '#FF9A3C'; // くちばし
      c.beginPath(); c.moveTo(-0.66 * r, -0.42 * r); c.quadraticCurveTo(-1.05 * r, -0.48 * r, -1.02 * r, -0.28 * r);
      c.quadraticCurveTo(-0.85 * r, -0.2 * r, -0.62 * r, -0.26 * r); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = '#FFE98A'; // はね
      c.beginPath(); c.ellipse(0.28 * r, 0.3 * r, 0.36 * r, 0.22 * r, -0.25, 0, Math.PI * 2); c.fill();
      c.strokeStyle = 'rgba(90,62,43,.5)'; c.lineWidth = lw * 0.7; c.stroke();
      face(c, -0.3 * r, -0.48 * r, 0.17 * r);
      cheeks(c, -0.3 * r, -0.28 * r, 0.06 * r, 0.25 * r);
      shine(c, -0.5 * r, -0.66 * r, 0.12 * r, 0.06 * r);
      shine(c, -0.55 * r, 0.12 * r, 0.14 * r, 0.06 * r);
    },
    soap: function (c, r) { // せっけん：角丸の四角、ねむそうな顔、上にあわ
      var lw = r * 0.1; c.lineWidth = lw; c.strokeStyle = INK; c.lineJoin = 'round';
      c.fillStyle = '#F59AB8'; rr(c, -0.95 * r, -0.55 * r, 1.9 * r, 1.25 * r, 0.42 * r); c.fill(); c.stroke();
      c.fillStyle = '#FFC4D7'; rr(c, -0.72 * r, -0.4 * r, 1.44 * r, 0.42 * r, 0.2 * r); c.fill();
      var sm = MOOD; if (sm === 'normal' || sm === 'blink') MOOD = 'sleepy';   // せっけんは ふだん ねむい顔
      face(c, 0, 0.12 * r, 0.3 * r, { mouth: true }); MOOD = sm;
      cheeks(c, 0, 0.36 * r, 0.08 * r, 0.52 * r);
      shine(c, -0.62 * r, -0.28 * r, 0.16 * r, 0.07 * r);
      c.fillStyle = 'rgba(255,255,255,.9)'; c.strokeStyle = 'rgba(90,62,43,.35)'; c.lineWidth = lw * 0.5;
      [[-0.3, -0.72, 0.2], [0.05, -0.82, 0.14], [0.32, -0.68, 0.11]].forEach(function (b) {
        c.beginPath(); c.arc(b[0] * r, b[1] * r, b[2] * r, 0, Math.PI * 2); c.fill(); c.stroke();
      });
    },
    sponge: function (c, r) { // スポンジ：黄緑の四角に濃い緑の層、穴
      var lw = r * 0.085; c.lineWidth = lw; c.strokeStyle = INK; c.lineJoin = 'round';
      c.fillStyle = '#C6DD4C'; rr(c, -0.9 * r, -0.68 * r, 1.8 * r, 1.42 * r, 0.22 * r); c.fill();
      c.save(); rr(c, -0.9 * r, -0.68 * r, 1.8 * r, 1.42 * r, 0.22 * r); c.clip();
      c.fillStyle = '#3FA163'; c.fillRect(-r, -0.7 * r, 2 * r, 0.36 * r);
      c.fillStyle = 'rgba(120,140,20,.35)';
      [[-0.55, 0.45, 0.1], [0.6, 0.5, 0.08], [-0.65, -0.05, 0.07], [0.7, -0.05, 0.1], [0.1, 0.58, 0.06]].forEach(function (h) {
        c.beginPath(); c.ellipse(h[0] * r, h[1] * r, h[2] * r, h[2] * r * 0.8, 0, 0, Math.PI * 2); c.fill();
      });
      c.restore();
      rr(c, -0.9 * r, -0.68 * r, 1.8 * r, 1.42 * r, 0.22 * r); c.stroke();
      c.beginPath(); c.moveTo(-0.9 * r, -0.32 * r); c.lineTo(0.9 * r, -0.32 * r); c.stroke();
      face(c, 0, 0.06 * r, 0.24 * r, { mouth: true });
      cheeks(c, 0, 0.3 * r, 0.06 * r, 0.44 * r);
      shine(c, -0.6 * r, -0.52 * r, 0.16 * r, 0.06 * r);
    },
    oke: function (c, r) { // おけ：上が広い手おけ、2本の帯
      var lw = r * 0.08; c.lineWidth = lw; c.strokeStyle = INK; c.lineJoin = 'round';
      c.fillStyle = '#7CC8F2';
      c.beginPath(); c.moveTo(-0.95 * r, -0.5 * r); c.lineTo(0.95 * r, -0.5 * r);
      c.lineTo(0.68 * r, 0.78 * r); c.quadraticCurveTo(0, 0.9 * r, -0.68 * r, 0.78 * r); c.closePath(); c.fill(); c.stroke();
      c.strokeStyle = '#2F7FBF'; c.lineWidth = lw * 1.4;
      c.beginPath(); c.moveTo(-0.86 * r, -0.12 * r); c.lineTo(0.86 * r, -0.12 * r); c.stroke();
      c.beginPath(); c.moveTo(-0.74 * r, 0.5 * r); c.lineTo(0.74 * r, 0.5 * r); c.stroke();
      c.fillStyle = '#3E8FC9'; c.strokeStyle = INK; c.lineWidth = lw;
      c.beginPath(); c.ellipse(0, -0.5 * r, 0.95 * r, 0.22 * r, 0, 0, Math.PI * 2); c.fill(); c.stroke();
      c.fillStyle = 'rgba(160,225,255,.9)';
      c.beginPath(); c.ellipse(0, -0.46 * r, 0.7 * r, 0.12 * r, 0, 0, Math.PI * 2); c.fill();
      face(c, 0, 0.14 * r, 0.25 * r, { mouth: true });
      cheeks(c, 0, 0.34 * r, 0.065 * r, 0.46 * r);
      shine(c, -0.62 * r, 0.08 * r, 0.08 * r, 0.18 * r);
    },
    boat: function (c, r) { // おふね：赤い船体、白い帆に黄色い線
      var lw = r * 0.09; c.lineWidth = lw; c.strokeStyle = INK; c.lineJoin = 'round';
      c.beginPath(); c.moveTo(0, 0.12 * r); c.lineTo(0, -0.95 * r); c.stroke();
      c.fillStyle = '#FFFDF6';
      c.beginPath(); c.moveTo(0.06 * r, -0.9 * r); c.lineTo(0.75 * r, 0.02 * r); c.lineTo(0.06 * r, 0.02 * r); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = '#F5C21B'; c.beginPath(); c.moveTo(0.06 * r, -0.4 * r); c.lineTo(0.38 * r, -0.4 * r); c.lineTo(0.46 * r, -0.28 * r); c.lineTo(0.06 * r, -0.28 * r); c.closePath(); c.fill();
      c.fillStyle = '#FFFDF6';
      c.beginPath(); c.moveTo(-0.06 * r, -0.7 * r); c.lineTo(-0.58 * r, 0.02 * r); c.lineTo(-0.06 * r, 0.02 * r); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = '#F0604F';
      c.beginPath(); c.moveTo(-1.0 * r, 0.12 * r); c.lineTo(1.0 * r, 0.12 * r);
      c.quadraticCurveTo(0.8 * r, 0.75 * r, 0.55 * r, 0.75 * r); c.lineTo(-0.55 * r, 0.75 * r);
      c.quadraticCurveTo(-0.8 * r, 0.75 * r, -1.0 * r, 0.12 * r); c.closePath(); c.fill(); c.stroke();
      face(c, -0.05 * r, 0.36 * r, 0.24 * r, { mouth: true });
      c.fillStyle = 'rgba(255,255,255,.45)'; c.fillRect(-0.85 * r, 0.2 * r, 1.7 * r, 0.06 * r);
    }
  };

  DRAW.kame = function (c, r) { // かめ：こい緑の こうら（六角もよう）、うす緑の 頭と 足。重くて しずむ
    var lw = r * 0.09; c.lineWidth = lw; c.strokeStyle = INK; c.lineJoin = 'round';
    c.fillStyle = '#A8DC8C';
    [[-0.62, 0.62], [0.62, 0.62]].forEach(function (f) { c.beginPath(); c.ellipse(f[0] * r, f[1] * r, 0.24 * r, 0.2 * r, 0, 0, Math.PI * 2); c.fill(); c.stroke(); });
    c.beginPath(); c.ellipse(0.98 * r, 0.3 * r, 0.14 * r, 0.1 * r, 0.4, 0, Math.PI * 2); c.fill(); c.stroke(); // しっぽ
    c.beginPath(); c.arc(-0.72 * r, 0.02 * r, 0.36 * r, 0, Math.PI * 2); c.fill(); c.stroke(); // 頭
    c.fillStyle = '#2F8F57'; // こうら
    c.beginPath(); c.moveTo(-0.62 * r, 0.5 * r); c.bezierCurveTo(-0.7 * r, -0.95 * r, 0.95 * r, -0.95 * r, 0.9 * r, 0.5 * r);
    c.quadraticCurveTo(0.15 * r, 0.72 * r, -0.62 * r, 0.5 * r); c.closePath(); c.fill(); c.stroke();
    c.strokeStyle = '#1E6B3E'; c.lineWidth = lw * 0.8;
    c.beginPath(); c.moveTo(-0.1 * r, -0.35 * r); c.lineTo(0.4 * r, -0.35 * r); c.lineTo(0.6 * r, 0.05 * r); c.lineTo(0.35 * r, 0.38 * r); c.lineTo(-0.1 * r, 0.38 * r); c.lineTo(-0.3 * r, 0.02 * r); c.closePath(); c.stroke();
    face(c, -0.78 * r, -0.06 * r, 0.13 * r, { mouth: true });
    shine(c, -0.2 * r, -0.5 * r, 0.18 * r, 0.07 * r);
  };

  DRAW.hiyoko = function (c, r) { // ひよこ：うす黄色の まんまる、オレンジの くちばし、白い うきわ（まもる 相手）
    var lw = Math.max(2.2, r * 0.13); c.lineWidth = lw; c.strokeStyle = INK; c.lineJoin = 'round';
    c.fillStyle = '#FFFFFF'; c.beginPath(); c.ellipse(0, 0.5 * r, 1.0 * r, 0.42 * r, 0, 0, Math.PI * 2); c.fill(); c.stroke();
    c.fillStyle = '#F0604F'; [-0.62, 0, 0.62].forEach(function (k) { c.beginPath(); c.ellipse(k * r, (0.5 + (k ? 0.02 : 0.3)) * r, 0.13 * r, 0.1 * r, 0, 0, Math.PI * 2); c.fill(); });
    c.fillStyle = '#FFF3A6'; c.beginPath(); c.arc(0, -0.12 * r, 0.74 * r, 0, Math.PI * 2); c.fill(); c.stroke();
    c.beginPath(); c.moveTo(-0.08 * r, -0.84 * r); c.quadraticCurveTo(0.02 * r, -1.08 * r, 0.2 * r, -0.98 * r); c.stroke();
    c.fillStyle = '#F5911B'; c.beginPath(); c.moveTo(-0.16 * r, 0.02 * r); c.lineTo(0.16 * r, 0.02 * r); c.lineTo(0, 0.24 * r); c.closePath(); c.fill(); c.stroke();
    face(c, 0, -0.22 * r, 0.3 * r);
    cheeks(c, 0, 0.0 * r, 0.09 * r, 0.5 * r);
    shine(c, -0.4 * r, -0.55 * r, 0.16 * r, 0.08 * r);
  };

  /* しきり（底から 立つ 木の 板・動かない）：上が 丸い */
  function drawWall(c, x, top, floor, r) {
    c.save();
    c.lineWidth = 3; c.strokeStyle = INK; c.fillStyle = '#D9A566'; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(x - r, floor); c.lineTo(x - r, top); c.arc(x, top, r, Math.PI, 0); c.lineTo(x + r, floor); c.closePath(); c.fill(); c.stroke();
    c.strokeStyle = '#B07A3C'; c.lineWidth = 1.5;
    for (var y = top + 16; y < floor - 6; y += 26) { c.beginPath(); c.moveTo(x - r + 2, y); c.lineTo(x + r - 2, y + 5); c.stroke(); }
    c.restore();
  }

  /* いわ（湯ぶねに固定・動かない）：灰色の丸い石に こけ */
  function drawRock(c, x, y, r, k) {
    c.save(); c.translate(x, y);
    c.lineWidth = Math.max(3, r * 0.1); c.strokeStyle = INK; c.lineJoin = 'round'; c.fillStyle = '#9AA5B1';
    c.beginPath();
    for (var i = 0; i < 10; i++) { var a = i / 10 * Math.PI * 2, q = r * (0.93 + 0.07 * Math.sin(i * 2.3 + (k || 0) * 1.7)); if (i) c.lineTo(Math.cos(a) * q, Math.sin(a) * q); else c.moveTo(q, 0); }
    c.closePath(); c.fill(); c.stroke();
    c.fillStyle = '#7C8794'; c.beginPath(); c.ellipse(0.2 * r, 0.35 * r, 0.55 * r, 0.3 * r, -0.2, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#6DB36A'; c.beginPath(); c.ellipse(-0.25 * r, -0.62 * r, 0.42 * r, 0.16 * r, -0.25, 0, Math.PI * 2); c.fill();
    c.fillStyle = 'rgba(255,255,255,.5)'; c.beginPath(); c.ellipse(-0.45 * r, -0.25 * r, 0.14 * r, 0.08 * r, -0.6, 0, Math.PI * 2); c.fill();
    c.restore();
  }
  /* 「せん」のしるし（あわにすると お湯が へる）：おもちゃの右上に、青いふちの白い丸＋黒いゴムのせん */
  function drawPlug(c, x, y, r) {
    var s = Math.max(11, r * 0.5), bx = x + r * 0.6, by = y - r * 0.6;
    c.save(); c.translate(bx, by);
    c.fillStyle = '#fff'; c.strokeStyle = '#1B9AD6'; c.lineWidth = s * 0.28;
    c.beginPath(); c.arc(0, 0, s, 0, Math.PI * 2); c.fill(); c.stroke();
    c.fillStyle = EYE;
    c.beginPath(); c.moveTo(-0.55 * s, -0.1 * s); c.lineTo(0.55 * s, -0.1 * s); c.lineTo(0.36 * s, 0.56 * s); c.lineTo(-0.36 * s, 0.56 * s); c.closePath(); c.fill();
    c.strokeStyle = INK; c.lineWidth = s * 0.16; c.beginPath(); c.arc(0, -0.36 * s, 0.22 * s, 0, Math.PI * 2); c.stroke();
    c.restore();
  }

  function draw(c, typeIdx, x, y, r, ang, scale, mood) {
    var t = TYPES[typeIdx];
    c.save(); c.translate(x, y); if (ang) c.rotate(ang); if (scale != null && scale !== 1) c.scale(scale, scale);
    MOOD = mood || 'normal';
    DRAW[t.id](c, r || t.r);
    MOOD = 'normal';
    c.restore();
  }

  window.OfuroToys = { TYPES: TYPES, draw: draw, drawRock: drawRock, drawPlug: drawPlug, drawWall: drawWall, INK: INK };
})();
