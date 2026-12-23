/* キュッポのおふろ：物理（円・浮力・水位）と湯ぶねの描画。DOM にはさわらない */
(function () {
  'use strict';
  var T = window.OfuroToys;
  var W = 360, TL = 35, TR = 325, FLOOR = 610, RIM = 235, HOLD_Y = 150, VIEW_TOP = 40, VIEW_H = 600;
  var TUBW = TR - TL;
  var G = 1100, START_WATER = 170, POP_TIME = 0.3, CHAIN_WIN = 1.5, DANGER_T = 2.0, DANGER_AGE = 1.2;
  var DROP_COOL = 0.45, TOUCH_GAP = 3;
  /* ゆれ（v2 で約半分に）と、しずまる強さ */
  var WAVE_A1 = 0.8, WAVE_A2 = 0.55, SPLASH_MAX = 4.5, SPLASH_DECAY = 3.2;
  var DAMP_VY = 18, DAMP_VX = 5, DAMP_AV = 10;

  /* ルール（エンドレス＝今日の1回。ステージは stages.js が上書きする）
     water: 最初の水位 / rate: 1秒で上がる水位 / dropW: 1個落とすごとに上がる水位 /
     disp: おもちゃが沈んだぶんの水位の上がり方（1=そのまま） / keep: 消えたおもちゃのぶんのお湯を残す割合（1=水位は下がらない） /
     grow: 1回消すごとに次からのおもちゃが大きくなる割合 / growMax: 大きさの上限 / limit: 落とせる数（0=なし） */
  var ENDLESS = { water: 110, rate: 0.2, dropW: 0.1, disp: 0.25, keep: 1, grow: 0.012, growMax: 1.25, types: null, set: null, limit: 0, goal: null,
    rocks: null, plugEvery: 0, drain: 0, walls: null, chicks: null, bag: false };
  /* ステージだけの しかけ（v3）
     rocks: [{x, h, r}]＝湯ぶねに固定した いわ（h は 底からの高さ）。おもちゃは ぶつかって よける。動かない・消えない
     plugEvery: n＝n個ごとに「せん」のしるしが ついた おもちゃが出る。あわにすると 1個につき drain だけ 水位が下がる（下限 MIN_WATER）
     かめ（種類5）は 水より重く、底に しずむ（toys.js の密度 1.6）。set に 5 を入れたステージだけに出る */
  var MIN_WATER = 70;
  /* v3（2回目）
     walls: [{x, h}]＝しきり（底から 高さ h の 板。厚さ WALL_R×2）。おもちゃは 通れない。お湯は つながっている（水位は 1つ）。
            水面が 板より 上に なると、浮いた おもちゃは 板を こえる
     chicks: [x,…]＝ひよこ（種類6・消えない・あわに ならない）。はじめから 浮いている。ふちより 上に 2秒 出ると おしまい（over='chick'）
     bag: true＝出る 種類を「ふくろ」から 引く（set の 中身を 1回ずつ・まぜて 出す → 空に なったら また つめる）。
          どの 種類も 決まった 割合で 出るので、出る順の 運が 小さい。エンドレス／今日の1回 では 使わない（並びは v2 の まま）
     goal {k:'order', seq:[種類,…], n}＝seq の 順（くり返し）に あわに する。ちがう 種類を 消しても 進まないだけ
     goal {k:'chick', n}＝ひよこに くっついた 組を あわに する */
  var WALL_R = 5, CHICK = 6;

  /* 決まった種（seed）から同じ並びを出す乱数（mulberry32） */
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hashStr(s) {
    var h = 2166136261 >>> 0;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h >>> 0;
  }

  function segArea(r, h) { // 円の、下から高さ h の部分の面積
    if (h <= 0) return 0;
    if (h >= 2 * r) return Math.PI * r * r;
    var k = r - h;
    return r * r * Math.acos(k / r) - k * Math.sqrt(Math.max(0, 2 * r * h - h * h));
  }

  function typesFor(drops) { return drops >= 16 ? 5 : drops >= 6 ? 4 : 3; }
  function mix(a, b) { var o = {}, k; for (k in a) o[k] = a[k]; if (b) for (k in b) o[k] = b[k]; return o; }

  function Sim(opts) {
    opts = opts || {};
    this.seed = (opts.seed >>> 0) || 1;
    this.rand = rng(this.seed);
    this.ev = opts.events || {};
    this.demo = !!opts.demo;
    this.rules = mix(ENDLESS, opts.rules);
    if (this.demo) { this.rules.rate = 0; this.rules.dropW = 0; this.rules.keep = 0; this.rules.grow = 0; this.rules.disp = 1; this.rules.water = START_WATER; }
    this.size = 1;          // 次から落とすおもちゃの大きさ（消すたびに少しずつ大きくなる）
    this.groups = 0;        // あわにした回数（グループ数）
    this.typePops = [0, 0, 0, 0, 0, 0];
    this.drained = 0;       // あわにした「せん」つきの数
    this.rocks = (this.rules.rocks || []).map(function (q) { return { x: q.x, y: FLOOR - q.h, r: q.r }; });
    this.walls = (this.rules.walls || []).map(function (q) { return { x: q.x, top: FLOOR - q.h, r: WALL_R }; });
    this.bag = [];          // ふくろ（rules.bag の ステージだけ）
    this.orderN = 0;        // じゅんばんの お題で 進んだ 数
    this.chickPops = 0;     // ひよこの となりで あわにした 回数
    this.chainHits = {};    // n れんさ に届いた回数
    this.bigPops = 0;       // 4つ以上いっぺんに消した回数
    this.lastDropT = -99;
    this.cleared = false;
    this.toys = [];
    this.bubbles = [];
    this.popups = [];
    this.splashes = [];
    this.nextId = 1;
    this.t = 0;
    this.base = this.rules.water * TUBW; // 最初のお湯の量（面積）
    this.level = FLOOR - this.rules.water;
    this.drops = 0;
    this.score = 0;
    this.chain = 0;
    this.maxChain = 0;
    this.pops = 0;
    this.lastPop = -99;
    this.cool = 0;
    this.over = null;
    this.warnWater = 0;
    this.faucet = 0;
    this.drainFx = 0;
    this.queue = [this.pick(), this.pick()];
    var cks = this.rules.chicks || [];
    for (var ci = 0; ci < cks.length; ci++) { var ck = this.add(CHICK, cks[ci], this.level - 4); ck.chick = true; ck.age = 1; ck.wet = true; }
    this.aimX = W / 2;
    this.aiming = false;
  }
  var P = Sim.prototype;

  P.typeCount = function (d) {
    var ru = this.rules;
    if (ru.set) return ru.set.length;
    if (typeof ru.types === 'number') return ru.types;
    if (ru.types) { var n = 3; for (var i = 0; i < ru.types.length; i++) if (d >= ru.types[i][0]) n = ru.types[i][1]; return n; }
    return typesFor(d);
  };
  P.pick = function () {
    var ru = this.rules, i;
    if (ru.bag) { // ふくろ：中身を まぜて 1つずつ（Fisher–Yates）
      if (!this.bag.length) {
        var n = this.typeCount(0), k, j, tmp;
        for (k = 0; k < n; k++) this.bag.push(ru.set ? ru.set[k] : k);
        for (k = n - 1; k > 0; k--) { j = Math.floor(this.rand() * (k + 1)); tmp = this.bag[k]; this.bag[k] = this.bag[j]; this.bag[j] = tmp; }
      }
      return this.bag.pop();
    }
    i = Math.floor(this.rand() * this.typeCount(this.drops + (this.queue ? this.queue.length : 0)));
    return ru.set ? ru.set[i] : i;
  };
  P.current = function () { return this.queue[0]; };
  P.next = function () { return this.queue[1]; };
  /* k 個先（0＝いま持っているもの）が「せん」つきか。決まった間隔なので 乱数は使わない */
  P.plugAt = function (k) { var n = this.rules.plugEvery; return !!n && (this.drops + 1 + (k || 0)) % n === 0; };
  P.left = function () { return this.rules.limit ? Math.max(0, this.rules.limit - this.drops) : Infinity; };
  P.canDrop = function () { return !this.over && this.cool <= 0 && this.left() > 0; };
  P.rOf = function (ty) { return T.TYPES[ty].r * this.size; };
  P.clampX = function (x, ty) {
    var r = this.rOf(ty == null ? this.current() : ty);
    return Math.max(TL + r, Math.min(TR - r, x));
  };
  P.setAim = function (x) { this.aimX = this.clampX(x); };

  P.add = function (type, x, y, vx, vy, scale) {
    var d = T.TYPES[type], r = d.r * (scale || 1);
    var toy = { id: this.nextId++, type: type, x: x, y: y, vx: vx || 0, vy: vy || 0, r: r, m: d.d * Math.PI * r * r,
      a: 0, av: 0, age: 0, pop: -1, danger: 0, wet: y + r > this.level, sub: 0, plug: false, chick: false };
    this.toys.push(toy);
    return toy;
  };

  P.drop = function (x) {
    if (!this.canDrop()) return null;
    if (x != null) this.setAim(x);
    var type = this.queue.shift(), plug = this.plugAt(0);
    var toy = this.add(type, this.clampX(this.aimX, type), HOLD_Y, 0, 40, this.size);
    toy.plug = plug;
    toy.av = (this.rand() - 0.5) * 0.4;
    this.drops++;
    this.lastDropT = this.t;
    this.queue.push(this.pick());
    this.cool = DROP_COOL;
    if (this.rules.dropW) { this.base += this.rules.dropW * TUBW; this.faucet = 0.5; }
    if (this.ev.drop) this.ev.drop(toy);
    return toy;
  };

  P.surfaceAt = function (x) {
    var y = this.level + WAVE_A1 * Math.sin(x * 0.045 + this.t * 2.1) + WAVE_A2 * Math.sin(x * 0.11 - this.t * 3.3);
    for (var i = 0; i < this.splashes.length; i++) {
      var s = this.splashes[i], age = this.t - s.t, dx = Math.abs(x - s.x);
      y += s.a * Math.exp(-age * SPLASH_DECAY) * Math.exp(-dx / 110) * Math.sin(dx * 0.075 - age * 9);
    }
    return y;
  };

  P.step = function (dt) {
    var toys = this.toys, i, j, a, b;
    this.t += dt;
    if (this.cool > 0) this.cool -= dt;
    if (this.faucet > 0) this.faucet -= dt;
    if (this.drainFx > 0) this.drainFx -= dt;
    // お湯は時間でも少しずつふえる（最初の1個を落としてから）
    if (!this.over && this.drops > 0 && this.rules.rate) this.base += this.rules.rate * TUBW * dt;
    // 水位：お湯の量＋沈んでいる部分の面積（消えかけのものは、残すお湯のぶんを base に移してある）
    var sub = 0, K = this.rules.disp, keep = this.rules.keep;
    for (i = 0; i < toys.length; i++) {
      a = toys[i];
      if (a.pop >= 0) { a.sub = segArea(a.r, a.y + a.r - this.surfaceAt(a.x)) * Math.max(0, 1 - a.pop / POP_TIME); sub += a.sub * (1 - keep); }
      else { a.sub = segArea(a.r, a.y + a.r - this.surfaceAt(a.x)); sub += a.sub; }
    }
    for (i = 0; i < this.rocks.length; i++) { a = this.rocks[i]; sub += segArea(a.r, a.y + a.r - this.level); } // いわも お湯を 押しのける
    var target = FLOOR - (this.base + K * sub) / TUBW;
    this.level += (target - this.level) * Math.min(1, dt * 7);

    for (i = 0; i < toys.length; i++) {
      a = toys[i];
      a.age += dt;
      if (a.pop >= 0) { a.pop += dt; a.vy -= 60 * dt; a.y += a.vy * dt; continue; }
      var frac = a.sub / (Math.PI * a.r * a.r);
      a.vy += G * dt;
      a.vy -= G * (a.sub / a.m) * dt;           // 浮力
      a.vx *= 1 - Math.min(0.9, (DAMP_VX * frac + 0.05) * dt);
      a.vy *= 1 - Math.min(0.9, (DAMP_VY * (frac < 0.8 ? frac : Math.max(0.15, 0.8 - (frac - 0.8) * 3.5)) + 0.05) * dt); // 深く沈んだときは弱め（すぐ浮かぶ）
      a.av += (-a.a * (4 + 18 * frac) - a.av * (2 + DAMP_AV * frac)) * dt; // 起き上がり（底が重い）
      // 水面に入った瞬間：しぶき
      var surf = this.surfaceAt(a.x);
      var wet = a.y + a.r * 0.3 > surf;
      if (wet && !a.wet && a.vy > 120) {
        this.splashes.push({ x: a.x, t: this.t, a: Math.min(SPLASH_MAX, a.vy / 180) });
        if (this.ev.plop) this.ev.plop(a, Math.min(1, a.vy / 700));
      }
      a.wet = wet;
      a.x += a.vx * dt; a.y += a.vy * dt; a.a += a.av * dt;
      if (a.a > 1.1) { a.a = 1.1; if (a.av > 0) a.av = 0; } else if (a.a < -1.1) { a.a = -1.1; if (a.av < 0) a.av = 0; }
    }
    // ぶつかり
    for (var it = 0; it < 3; it++) {
      for (i = 0; i < toys.length; i++) {
        a = toys[i]; if (a.pop >= 0) continue;
        for (j = i + 1; j < toys.length; j++) {
          b = toys[j]; if (b.pop >= 0) continue;
          var dx = b.x - a.x, dy = b.y - a.y, rs = a.r + b.r, d2 = dx * dx + dy * dy;
          if (d2 >= rs * rs) continue;
          var d = Math.sqrt(d2) || 0.001, nx = dx / d, ny = dy / d, ov = rs - d;
          var ia = 1 / a.m, ib = 1 / b.m, is = ia + ib;
          var corr = ov * 0.6 / is;
          a.x -= nx * corr * ia; a.y -= ny * corr * ia; b.x += nx * corr * ib; b.y += ny * corr * ib;
          var rvx = b.vx - a.vx, rvy = b.vy - a.vy, vn = rvx * nx + rvy * ny;
          if (vn < 0) {
            var jn = -(1.15) * vn / is;
            a.vx -= jn * nx * ia; a.vy -= jn * ny * ia; b.vx += jn * nx * ib; b.vy += jn * ny * ib;
            var tx = -ny, ty = nx, vt = rvx * tx + rvy * ty;
            var jt = Math.max(-0.25 * jn, Math.min(0.25 * jn, -vt / is));
            a.vx -= jt * tx * ia; a.vy -= jt * ty * ia; b.vx += jt * tx * ib; b.vy += jt * ty * ib;
            a.av += vt * 0.004; b.av -= vt * 0.004;
          }
        }
      }
      for (var ri = 0; ri < this.rocks.length; ri++) { // いわ（動かない円）
        var q0 = this.rocks[ri];
        for (i = 0; i < toys.length; i++) {
          a = toys[i]; if (a.pop >= 0) continue;
          var rdx = a.x - q0.x, rdy = a.y - q0.y, rrs = a.r + q0.r, rd2 = rdx * rdx + rdy * rdy;
          if (rd2 >= rrs * rrs) continue;
          var rd = Math.sqrt(rd2) || 0.001, rnx = rdx / rd, rny = rdy / rd;
          a.x += rnx * (rrs - rd); a.y += rny * (rrs - rd);
          var rvn = a.vx * rnx + a.vy * rny;
          if (rvn < 0) { a.vx -= 1.15 * rvn * rnx; a.vy -= 1.15 * rvn * rny; a.av += (a.vx * -rny + a.vy * rnx) * 0.003; }
        }
      }
      for (var wi = 0; wi < this.walls.length; wi++) { // しきり（動かない 板：上が 丸い 線）
        var w0 = this.walls[wi];
        for (i = 0; i < toys.length; i++) {
          a = toys[i]; if (a.pop >= 0) continue;
          var wdx = a.x - w0.x; if (wdx > a.r + w0.r || wdx < -a.r - w0.r) continue;
          var wdy = a.y < w0.top ? a.y - w0.top : 0, wrs = a.r + w0.r, wd2 = wdx * wdx + wdy * wdy;
          if (wd2 >= wrs * wrs) continue;
          var wd = Math.sqrt(wd2), wnx, wny;
          if (wd < 0.001) { wnx = a.id % 2 ? 1 : -1; wny = 0; wd = 0; } else { wnx = wdx / wd; wny = wdy / wd; }
          a.x += wnx * (wrs - wd); a.y += wny * (wrs - wd);
          var wvn = a.vx * wnx + a.vy * wny;
          if (wvn < 0) { a.vx -= 1.15 * wvn * wnx; a.vy -= 1.15 * wvn * wny; a.av += (a.vx * -wny + a.vy * wnx) * 0.003; }
          if (wny < -0.95) a.vx += (wdx > 0 || (wdx === 0 && a.id % 2) ? 1 : -1) * 0.6; // 板の 真上には のらない
        }
      }
      for (i = 0; i < toys.length; i++) {
        a = toys[i]; if (a.pop >= 0) continue;
        if (a.x < TL + a.r) { a.x = TL + a.r; if (a.vx < 0) a.vx *= -0.2; a.av += a.vy * 0.002; }
        if (a.x > TR - a.r) { a.x = TR - a.r; if (a.vx > 0) a.vx *= -0.2; a.av -= a.vy * 0.002; }
        if (a.y > FLOOR - a.r) { a.y = FLOOR - a.r; if (a.vy > 0) a.vy *= -0.15; a.vx *= 0.98; a.av += a.vx * 0.003; }
      }
    }
    this.findMatches();
    // 消えたものを取り除く
    for (i = toys.length - 1; i >= 0; i--) {
      a = toys[i];
      if (a.pop >= POP_TIME) {
        for (var k = 0; k < 9; k++) this.bubbles.push({ x: a.x + (this.rand() - 0.5) * a.r * 1.6, y: a.y + (this.rand() - 0.5) * a.r * 1.4,
          r: 4 + this.rand() * 9, vy: -40 - this.rand() * 70, vx: (this.rand() - 0.5) * 30, life: 0.8 + this.rand() * 0.6 });
        toys.splice(i, 1);
      }
    }
    for (i = this.bubbles.length - 1; i >= 0; i--) {
      var q = this.bubbles[i]; q.life -= dt; q.y += q.vy * dt; q.x += q.vx * dt + Math.sin(this.t * 6 + i) * 0.3;
      if (q.life <= 0) this.bubbles.splice(i, 1);
    }
    for (i = this.popups.length - 1; i >= 0; i--) { var u = this.popups[i]; u.life -= dt; u.y -= 30 * dt; if (u.life <= 0) this.popups.splice(i, 1); }
    for (i = this.splashes.length - 1; i >= 0; i--) if (this.t - this.splashes[i].t > 3) this.splashes.splice(i, 1);
    if (this.t - this.lastPop > CHAIN_WIN && !this.popping()) this.chain = 0;
    if (!this.demo) this.checkOver(dt);
  };

  P.popping = function () { for (var i = 0; i < this.toys.length; i++) if (this.toys[i].pop >= 0) return true; return false; };

  P.findMatches = function () {
    var toys = this.toys, n = toys.length, seen = {}, groups = [], i, j;
    for (i = 0; i < n; i++) {
      var s = toys[i];
      if (seen[s.id] || s.pop >= 0 || s.age < 0.15 || s.chick) continue;
      var g = [s], st = [s]; seen[s.id] = 1;
      while (st.length) {
        var a = st.pop();
        for (j = 0; j < n; j++) {
          var b = toys[j];
          if (seen[b.id] || b.type !== a.type || b.pop >= 0 || b.age < 0.15) continue;
          var dx = b.x - a.x, dy = b.y - a.y, rs = a.r + b.r + TOUCH_GAP;
          if (dx * dx + dy * dy <= rs * rs) { seen[b.id] = 1; g.push(b); st.push(b); }
        }
      }
      if (g.length >= 3) groups.push(g);
    }
    if (!groups.length) return;
    this.chain = (this.t - this.lastPop <= CHAIN_WIN || this.popping()) && this.chain > 0 ? this.chain + 1 : 1;
    this.maxChain = Math.max(this.maxChain, this.chain);
    var c = this.chain;
    if (c >= 2) this.chainHits[c] = (this.chainHits[c] || 0) + 1;
    for (i = 0; i < groups.length; i++) {
      var gr = groups[i], cx = 0, cy = 0, plugs = 0;
      for (j = 0; j < gr.length; j++) {
        if (gr[j].plug) plugs++;
        // 消えるおもちゃが押しのけていたお湯は残す（keep=1 なら水位は下がらない）
        this.base += this.rules.disp * this.rules.keep * gr[j].sub;
        gr[j].pop = 0; gr[j].vy = -20; cx += gr[j].x; cy += gr[j].y;
      }
      var pts = (30 * gr.length + 20 * Math.max(0, gr.length - 3)) * this.chain;
      this.score += pts; this.pops += gr.length;
      this.groups++; this.typePops[gr[0].type] += gr.length; if (gr.length >= 4) this.bigPops++;
      this.size = Math.min(this.rules.growMax, this.size * (1 + this.rules.grow));
      cx /= gr.length; cy /= gr.length;
      this.popups.push({ x: cx, y: cy - 10, text: '+' + pts + (this.chain > 1 ? '  ' + this.chain + 'れんさ' : ''), life: 1.2, big: this.chain > 1 });
      if (this.ev.pop) this.ev.pop(gr.length, this.chain, pts, cx, cy);
      if (plugs) { // せんが ぬける：お湯が へる（下限あり）
        this.drained += plugs;
        this.base = Math.max(Math.min(this.base, MIN_WATER * TUBW), this.base - plugs * (this.rules.drain || 0) * TUBW);
        this.drainFx = 1.2;
        this.popups.push({ x: cx, y: cy - 38, text: 'お湯が へった！', life: 1.4, big: false, blue: true });
        if (this.ev.drain) this.ev.drain(plugs, cx, cy);
      }
      gr.cx = cx; gr.cy = cy;
      if (this.nearChick(gr)) { // ひよこの となりで あわ
        this.chickPops++;
        if (this.rules.goal && this.rules.goal.k === 'chick') this.popups.push({ x: cx, y: cy - 38, text: 'ひよこ にっこり', life: 1.4, big: false, blue: true });
      }
    }
    var og = this.rules.goal;
    if (og && og.k === 'order') { // じゅんばん：同時に 消えた 組は 都合の よい 順に 数える
      var used = [], more = true;
      while (more) {
        more = false;
        for (i = 0; i < groups.length; i++) {
          if (used[i] || groups[i][0].type !== this.orderNext(0)) continue;
          used[i] = 1; more = true; this.orderN++;
          this.popups.push({ x: groups[i].cx, y: groups[i].cy - 38, text: 'じゅんばん OK！', life: 1.4, big: false, blue: true });
          if (this.ev.order) this.ev.order(this.orderN);
        }
      }
    }
    this.lastPop = this.t + POP_TIME;
  };

  /* じゅんばんの お題で k 個先に あわにする 種類（お題が ちがえば -1） */
  P.orderNext = function (k) { var g = this.rules.goal; return g && g.k === 'order' ? g.seq[(this.orderN + (k || 0)) % g.seq.length] : -1; };
  P.nearChick = function (gr) {
    for (var i = 0; i < this.toys.length; i++) {
      var c = this.toys[i]; if (!c.chick) continue;
      for (var j = 0; j < gr.length; j++) { var dx = gr[j].x - c.x, dy = gr[j].y - c.y, rs = gr[j].r + c.r + TOUCH_GAP + 3; if (dx * dx + dy * dy <= rs * rs) return true; }
    }
    return false;
  };

  /* お題（ステージ）：{k:'groups'|'type'|'chain'|'big'|'score', n, t?, c?} */
  P.goalValue = function () {
    var g = this.rules.goal; if (!g) return 0;
    if (g.k === 'groups') return this.groups;
    if (g.k === 'type') return this.typePops[g.t];
    if (g.k === 'chain') return this.chainHits[g.c] || 0;
    if (g.k === 'big') return this.bigPops;
    if (g.k === 'drain') return this.drained;
    if (g.k === 'order') return this.orderN;
    if (g.k === 'chick') return this.chickPops;
    return this.score;
  };
  P.goalDone = function () { var g = this.rules.goal; return !!g && this.goalValue() >= g.n; };
  P.checkOver = function (dt) {
    if (this.over) return;
    if (this.goalDone()) { this.cleared = true; this.end('clear'); return; }
    this.warnWater = Math.max(0, Math.min(1, 1 - (this.level - RIM) / 40));
    if (this.level <= RIM) { this.end('water'); return; }
    for (var i = 0; i < this.toys.length; i++) {
      var a = this.toys[i];
      if (a.pop < 0 && a.age > DANGER_AGE && a.y - a.r < RIM) {
        a.danger += dt;
        if (a.danger >= DANGER_T) { this.end(a.chick ? 'chick' : 'stack'); return; }
      } else a.danger = 0;
    }
    // 落とせる数を使いきって、ぜんぶ落ち着いたのに お題が終わっていない
    if (this.rules.limit && this.drops >= this.rules.limit && this.t - this.lastDropT > 2.5 && this.t - this.lastPop > 0.8 && !this.popping()) this.end('drops');
  };
  P.maxDanger = function () { var m = 0; for (var i = 0; i < this.toys.length; i++) m = Math.max(m, this.toys[i].danger); return m; };
  P.end = function (reason) { this.over = reason; this.overT = this.t; if (this.ev.over) this.ev.over(reason); };

  /* ---------------- 描画 ---------------- */
  /* 顔（見た目だけ。設定書 v1）：あわに なる＝うれしい（3つ以上＝わくわく は れんさの とき）・ふちから はみ出しそう＝こまった・
     おしまい（はみ出し・ひよこ・お湯）＝びっくり・クリア＝うれしい・ふだん＝ふつう（3.8 秒ごとに まばたき） */
  function toyMood(a, i, t, over) {
    if (a.pop >= 0) return 'happy';
    if (over === 'clear') return 'happy';
    if (over) return 'surprised';
    if (a.danger > 0) return 'worried';
    return ((t + i * 0.83) % 3.8) < 0.14 ? 'blink' : 'normal';
  }
  function tubPath(c, x0, y0, x1, y1, rb) {
    c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y0); c.lineTo(x1, y1 - rb);
    c.quadraticCurveTo(x1, y1, x1 - rb, y1); c.lineTo(x0 + rb, y1); c.quadraticCurveTo(x0, y1, x0, y1 - rb); c.closePath();
  }

  P.render = function (c, opt) {
    opt = opt || {};
    var t = this.t, i;
    // タイルの壁
    if (opt.bg !== false) {
    // 設定書 v1 の 磨き：タイルに 左上の 光（ぽってり）・ところどころ 色ちがいの タイル・下は 腰の 帯
    c.fillStyle = '#DDF1F4'; c.fillRect(0, 0, W, 700);
    c.fillStyle = '#CFEAF0';
    for (var ty = 10; ty < 700; ty += 36) for (var tx = 0; tx < W; tx += 36) { if (((tx / 36) * 7 + (ty - 10) / 36 * 3) % 11 === 0) c.fillRect(tx, ty, 36, 36); }
    c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = 2;
    c.beginPath();
    for (var gy = 12; gy < 700; gy += 36) { c.moveTo(0, gy); c.lineTo(W, gy); }
    for (var gx = 2; gx <= W; gx += 36) { c.moveTo(gx, 0); c.lineTo(gx, 700); }
    c.stroke();
    c.strokeStyle = '#BCDDE5'; c.lineWidth = 2;
    c.beginPath();
    for (gy = 10; gy < 700; gy += 36) { c.moveTo(0, gy); c.lineTo(W, gy); }
    for (gx = 0; gx <= W; gx += 36) { c.moveTo(gx, 0); c.lineTo(gx, 700); }
    c.stroke();
    // 腰の 帯（お湯の 色の タイル）
    c.fillStyle = '#A8D8E6'; c.fillRect(0, FLOOR - 70, W, 8);
    c.fillStyle = 'rgba(255,255,255,.6)'; c.fillRect(0, FLOOR - 70, W, 2);
    // 床
    c.fillStyle = '#BFDDE3'; c.fillRect(0, FLOOR + 22, W, 100);
    c.fillStyle = 'rgba(255,255,255,.35)'; for (var fx0 = 0; fx0 < W; fx0 += 48) c.fillRect(fx0 + 2, FLOOR + 24, 44, 3);
    }
    // 足
    c.fillStyle = '#F5C21B'; c.strokeStyle = T.INK; c.lineWidth = 3;
    [TL + 22, TR - 22].forEach(function (fx) { c.beginPath(); c.ellipse(fx, FLOOR + 26, 14, 9, 0, 0, Math.PI * 2); c.fill(); c.stroke(); });
    // 蛇口（右上）
    if (opt.bg !== false) {
    c.fillStyle = '#C9D6DE'; c.strokeStyle = T.INK; c.lineWidth = 3;
    c.beginPath(); c.moveTo(W + 2, RIM - 60); c.lineTo(TR - 6, RIM - 60); c.quadraticCurveTo(TR - 22, RIM - 60, TR - 22, RIM - 42);
    c.lineTo(TR - 22, RIM - 34); c.lineTo(TR - 8, RIM - 34); c.lineTo(TR - 8, RIM - 44); c.lineTo(W + 2, RIM - 44); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = '#F0604F'; c.beginPath(); c.arc(W - 14, RIM - 66, 9, 0, Math.PI * 2); c.fill(); c.stroke();
    if (this.faucet > 0 || (this.rules.rate && this.drops > 0 && !this.over)) {
      var fw = this.faucet > 0 ? 8 : 3;
      c.fillStyle = 'rgba(79,195,221,.7)'; c.fillRect(TR - 15 - fw / 2, RIM - 34, fw, this.level - RIM + 34);
    }
    }
    // 湯ぶねの外側
    c.fillStyle = '#FFFFFF'; c.strokeStyle = T.INK; c.lineWidth = 4;
    tubPath(c, TL - 16, RIM - 6, TR + 16, FLOOR + 16, 46); c.fill(); c.stroke();
    c.fillStyle = 'rgba(200,225,235,.55)'; c.fillRect(TR + 2, RIM + 30, 8, FLOOR - RIM - 60);   // 右の かげ
    // 内側
    var gi = c.createLinearGradient(0, RIM, 0, FLOOR);
    gi.addColorStop(0, '#E9F5F7'); gi.addColorStop(1, '#CFE6EC');
    c.fillStyle = gi; tubPath(c, TL, RIM, TR, FLOOR, 30); c.fill();
    // 狙いの線と持っているおもちゃ
    if (opt.held != null && !this.over) {
      var hx = this.clampX(this.aimX, opt.held);
      c.strokeStyle = this.aiming ? 'rgba(90,62,43,.45)' : 'rgba(90,62,43,.2)'; c.lineWidth = 2; c.setLineDash([5, 7]);
      c.beginPath(); c.moveTo(hx, HOLD_Y + 30); c.lineTo(hx, this.level); c.stroke(); c.setLineDash([]);
      var rdy = this.cool <= 0 ? 1 : 0.4;
      c.globalAlpha = rdy;
      T.draw(c, opt.held, hx, HOLD_Y + Math.sin(t * 3) * 1, this.rOf(opt.held), Math.sin(t * 2) * 0.03, 1, this.aiming ? 'focused' : ((t + 0.4) % 3.8) < 0.14 ? 'blink' : 'normal');
      if (this.plugAt(0)) T.drawPlug(c, hx, HOLD_Y, this.rOf(opt.held));
      c.globalAlpha = 1;
    }
    // いわ（動かない）
    for (i = 0; i < this.rocks.length; i++) T.drawRock(c, this.rocks[i].x, this.rocks[i].y, this.rocks[i].r, i);
    // おもちゃ
    for (i = 0; i < this.toys.length; i++) {
      var a = this.toys[i], sc = 1;
      if (a.pop >= 0) sc = 1 + a.pop / POP_TIME * 0.25;
      c.globalAlpha = a.pop >= 0 ? Math.max(0, 1 - a.pop / POP_TIME) : 1;
      T.draw(c, a.type, a.x, a.y, a.r, a.chick ? a.a * 0.25 : a.a, sc, toyMood(a, i, t, this.over)); // ひよこは ほとんど かたむかない（顔が 見える）
      if (a.plug) T.drawPlug(c, a.x, a.y, a.r * sc);
      c.globalAlpha = 1;
      if (a.danger > 0) { // 残り時間の輪
        c.strokeStyle = '#F0604F'; c.lineWidth = 5;
        c.beginPath(); c.arc(a.x, a.y, a.r + 7, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - a.danger / DANGER_T)); c.stroke();
      }
    }
    // お湯（おもちゃの上に半透明で重ねる）
    c.save(); tubPath(c, TL, RIM - 200, TR, FLOOR, 30); c.clip();
    c.beginPath(); c.moveTo(TL, FLOOR + 2);
    for (var x = TL; x <= TR; x += 6) c.lineTo(x, this.surfaceAt(x));
    c.lineTo(TR, FLOOR + 2); c.closePath();
    var gw = c.createLinearGradient(0, this.level, 0, FLOOR);
    gw.addColorStop(0, 'rgba(92,200,226,.50)'); gw.addColorStop(1, 'rgba(40,150,190,.62)');
    c.fillStyle = gw; c.fill();
    c.strokeStyle = 'rgba(255,255,255,.95)'; c.lineWidth = 3;
    c.beginPath(); for (x = TL; x <= TR; x += 6) { var sy = this.surfaceAt(x); if (x === TL) c.moveTo(x, sy); else c.lineTo(x, sy); } c.stroke();
    c.restore();
    // しきり（お湯の 手前に 描く＝水の 中でも はっきり 見える）
    for (i = 0; i < this.walls.length; i++) T.drawWall(c, this.walls[i].x, this.walls[i].top, FLOOR, this.walls[i].r);
    // ふち（ここより上はだめ）
    var warn = Math.max(this.warnWater, Math.min(1, this.maxDanger() / 1.0));
    c.fillStyle = '#FFFFFF'; c.strokeStyle = T.INK; c.lineWidth = 4;
    c.beginPath(); c.roundRect ? c.roundRect(TL - 22, RIM - 12, TUBW + 44, 14, 7) : c.rect(TL - 22, RIM - 12, TUBW + 44, 14); c.fill(); c.stroke();
    var pulse = warn > 0 ? 0.45 + 0.55 * Math.abs(Math.sin(t * 7)) : 0.5;
    c.strokeStyle = warn > 0 ? 'rgba(240,96,79,' + pulse + ')' : 'rgba(240,96,79,.45)';
    c.lineWidth = warn > 0 ? 4 : 2; c.setLineDash([8, 6]);
    c.beginPath(); c.moveTo(TL + 2, RIM + 2); c.lineTo(TR - 2, RIM + 2); c.stroke(); c.setLineDash([]);
    // あわ
    for (i = 0; i < this.bubbles.length; i++) {
      var q = this.bubbles[i];
      c.globalAlpha = Math.min(1, q.life * 1.5);
      c.fillStyle = 'rgba(255,255,255,.55)'; c.strokeStyle = 'rgba(255,255,255,.95)'; c.lineWidth = 2;
      c.beginPath(); c.arc(q.x, q.y, q.r, 0, Math.PI * 2); c.fill(); c.stroke();
      c.fillStyle = '#fff'; c.beginPath(); c.arc(q.x - q.r * 0.35, q.y - q.r * 0.35, q.r * 0.25, 0, Math.PI * 2); c.fill();
    }
    c.globalAlpha = 1;
    // 点数
    c.textAlign = 'center'; c.textBaseline = 'middle';
    for (i = 0; i < this.popups.length; i++) {
      var u = this.popups[i];
      c.globalAlpha = Math.min(1, u.life * 2);
      c.font = '900 ' + (u.big ? 24 : 20) + 'px "Hiragino Sans","Noto Sans JP",sans-serif';
      c.lineWidth = 5; c.strokeStyle = '#fff'; c.strokeText(u.text, u.x, u.y);
      c.fillStyle = u.big ? '#E0471F' : u.blue ? '#1B7FB0' : T.INK; c.fillText(u.text, u.x, u.y);
    }
    c.globalAlpha = 1;
  };

  window.OfuroSim = {
    Sim: Sim, rng: rng, hashStr: hashStr, segArea: segArea, typesFor: typesFor,
    W: W, TL: TL, TR: TR, FLOOR: FLOOR, RIM: RIM, HOLD_Y: HOLD_Y, VIEW_TOP: VIEW_TOP, VIEW_H: VIEW_H, TUBW: TUBW,
    DANGER_T: DANGER_T, ENDLESS: ENDLESS, mix: mix, MIN_WATER: MIN_WATER, CHICK: CHICK, WALL_R: WALL_R
  };
})();
