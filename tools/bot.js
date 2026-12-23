/* キュッポのおふろ：調整用の自動プレイ（node tools/bot.js [endless|stages|all] [たねの数]）
   random：でたらめな位置に落とす / greedy：16か所を先読み（1.2秒）して いちばん良い所に落とす。
   どちらも 1.3秒に1個のペースで落とす（人が狙って落とすくらい）。 */
'use strict';
global.window = global;
var path = require('path'), root = path.join(__dirname, '..');
require(path.join(root, 'js/toys.js')); require(path.join(root, 'js/sim.js')); require(path.join(root, 'js/stages.js'));
var S = window.OfuroSim, ST = window.OfuroStages, PACE = +(process.env.PACE || 1.3), DT = 1 / 240;

/* 先読み用の写し。速さのため、もとと 同じ形（かくれクラス）の オブジェクトを 作る（new Sim → 上書き・おもちゃは 同じ順の リテラル） */
function cloneToy(o) {
  return { id: o.id, type: o.type, x: o.x, y: o.y, vx: o.vx, vy: o.vy, r: o.r, m: o.m,
    a: o.a, av: o.av, age: o.age, pop: o.pop, danger: o.danger, wet: o.wet, sub: o.sub, plug: o.plug, chick: o.chick };
}
function clone(s) {
  var c = new S.Sim({ seed: 99, rules: s.rules });
  for (var k in s) if (Object.prototype.hasOwnProperty.call(s, k)) c[k] = s[k];
  c.toys = s.toys.map(cloneToy);
  c.splashes = s.splashes.slice(); c.bubbles = []; c.popups = []; c.ev = {}; c.rand = S.rng(99);
  c.queue = s.queue.slice(); c.bag = s.bag.slice(); c.chainHits = Object.assign({}, s.chainHits); c.typePops = s.typePops.slice();
  return c;
}
function evalState(s, s0, drop, goal) {
  var v = 0, near2 = 1;
  if (s.over === 'clear') v += 1e6;
  if (s.over === 'water' || s.over === 'stack' || s.over === 'chick') v -= 1e6;
  v += (s.groups - s0.groups) * 120 + (s.score - s0.score) * 0.5;
  if (goal) {
    var g0 = s0.goalValue(), g1 = s.goalValue();
    v += (g1 - g0) * (goal.k === 'score' ? 1 : 400);
    if (goal.k === 'type' && drop.type === goal.t) v += 20;
    if (goal.k === 'order') { // じゅんばん：いま いる 種類は あつめる・ほかの 種類を 消しても とくに ならない（じゃまは へる）
      var need = s0.orderNext(0), nxt = s0.orderNext(1);
      // 先の 分（つぎ・その つぎ）を 早く 消すと もったいない → 2つ組で 待たせておく
      if (g1 === g0 && s.groups > s0.groups) { for (var oi = 1; oi <= 2; oi++) { var ot = s0.orderNext(oi); if (ot !== need && s.typePops[ot] > s0.typePops[ot]) { v -= 300; break; } } }
      if (drop.type === need || drop.type === nxt) near2 = 1.6;
    }
    if (goal.k === 'chick' && drop.pop < 0) { // ひよこの そばに 同じ 種類を あつめる
      for (var ci = 0; ci < s.toys.length; ci++) { var ck = s.toys[ci]; if (!ck.chick) continue;
        var cd = Math.hypot(ck.x - drop.x, ck.y - drop.y) - ck.r - drop.r; if (cd < 10) v += 50; else if (cd < 60) v += 20; }
      if (g1 === g0 && s.groups > s0.groups) v -= 80;
    }
  }
  if (s.rules.plugEvery) v += (s.drained - s0.drained) * 300 + (s.level - s0.level) * 4; // せんを ぬく・お湯が へるのは 良い
  // 落としたおもちゃのとなりに同じ種類がいくつあるか
  if (drop.pop < 0 && s.toys.indexOf(drop) >= 0) {
    for (var i = 0; i < s.toys.length; i++) {
      var b = s.toys[i]; if (b === drop || b.pop >= 0) continue;
      var d = Math.hypot(b.x - drop.x, b.y - drop.y) - b.r - drop.r;
      if (b.type === drop.type && d < 14) v += 45 * near2;
      else if (b.type === drop.type && d < 40) v += 12 * near2;
    }
  }
  // れんさ・4つ以上 の お題：人のように「組を ためてから つづけて消す」「2つ＋1つの あいだに 落とす」を ねらう
  if (goal && (goal.k === 'chain' || goal.k === 'big')) {
    var st = setups(s), popped = s.groups - s0.groups, prog = s.goalValue() - s0.goalValue();
    if (goal.k === 'chain') {
      v += Math.min(st.pairs, goal.c + 1) * 90;
      if (popped && !prog) v += s.chain >= 2 ? 150 : (st.pairs >= goal.c - 1 ? 60 : -260); // 組が 足りないうちは 消さない
    } else {
      v += st.bridges * 160 + Math.min(st.pairs, 2) * 30;
      if (popped && !prog) v -= 220; // 3つで 消すと もったいない
    }
  }
  var top = 1e9, md = 0;
  for (i = 0; i < s.toys.length; i++) { var a = s.toys[i]; if (a.pop >= 0) continue; top = Math.min(top, a.y - a.r); md = Math.max(md, a.danger); }
  v -= Math.max(0, S.RIM + 50 - top) * 3 + md * 300;
  return v;
}
/* 同じ種類が ちょうど 2つ くっついた 組の数（pairs）と、「2つ組＋同じ種類の もう1つ」が おもちゃ1個ぶん 空いている 所の数（bridges） */
function setups(s) {
  var toys = s.toys.filter(function (t) { return t.pop < 0; }), n = toys.length, comp = [], i, j, k = 0;
  for (i = 0; i < n; i++) comp.push(-1);
  for (i = 0; i < n; i++) {
    if (comp[i] >= 0) continue;
    var stack = [i]; comp[i] = k;
    while (stack.length) {
      var a = stack.pop();
      for (j = 0; j < n; j++) if (comp[j] < 0 && toys[j].type === toys[a].type && Math.hypot(toys[j].x - toys[a].x, toys[j].y - toys[a].y) <= toys[j].r + toys[a].r + 5) { comp[j] = k; stack.push(j); }
    }
    k++;
  }
  var size = []; for (i = 0; i < k; i++) size.push(0);
  for (i = 0; i < n; i++) size[comp[i]]++;
  var pairs = 0, bridges = 0;
  for (i = 0; i < k; i++) if (size[i] === 2) pairs++;
  for (i = 0; i < n; i++) {
    if (size[comp[i]] !== 2) continue;
    for (j = 0; j < n; j++) {
      if (comp[j] === comp[i] || toys[j].type !== toys[i].type || (size[comp[j]] === 2 && j < i)) continue;
      var gap = Math.hypot(toys[j].x - toys[i].x, toys[j].y - toys[i].y) - toys[j].r - toys[i].r;
      if (gap > 8 && gap < toys[i].r * 2 + 4 && Math.abs(toys[j].y - toys[i].y) < toys[i].r) { bridges++; break; }
    }
  }
  return { pairs: pairs, bridges: bridges };
}
function greedyX(s) {
  var best = -1e18, bx = S.W / 2, goal = s.rules.goal;
  for (var i = 0; i < 16; i++) {
    var x = S.TL + (S.TR - S.TL) * (i + 0.5) / 16, c = clone(s);
    c.cool = 0; var d = c.drop(x); if (!d) continue;
    for (var k = 0; k < 144; k++) c.step(1 / 120);
    var v = evalState(c, s, d, goal);
    if (v > best) { best = v; bx = x; }
  }
  return bx;
}
function play(rules, seed, kind, maxT) {
  var s = new S.Sim({ seed: seed, rules: rules }), r = S.rng(seed ^ 0x5bd1e995), next = 0.4;
  maxT = maxT || 900;
  while (!s.over && s.t < maxT) {
    if (s.t >= next && s.canDrop()) {
      s.drop(kind === 'greedy' ? greedyX(s) : S.TL + r() * (S.TR - S.TL));
      next = s.t + PACE;
    }
    // れんさの お題：消えた すぐあとは 急いで 次を落とす（人も そうする。0.55秒）
    if (kind === 'greedy' && rules && rules.goal && rules.goal.k === 'chain' && s.chain >= 1 && s.t - s.lastDropT >= 0.55 && next > s.t) next = s.t;
    s.step(DT);
  }
  return { over: s.over || "time", lv: S.FLOOR - s.level, t: s.t, drops: s.drops, score: s.score, groups: s.groups, size: s.size };
}
module.exports = { play: play, greedyX: greedyX };

if (require.main === module) {
  var what = process.argv[2] || 'all', N = +(process.argv[3] || 6), from = +(process.argv[4] || 1), to = +(process.argv[5] || ST.COUNT);
  if (what === 'endless' || what === 'all') {
    ['random', 'greedy'].forEach(function (kind) {
      var res = [];
      for (var i = 0; i < N; i++) res.push(play(null, 1000 + i * 7919, kind));
      var avg = function (f) { return res.reduce(function (a, b) { return a + b[f]; }, 0) / res.length; };
      console.log('endless ' + kind + ': ' + (avg('t')).toFixed(0) + 's avg, drops ' + avg('drops').toFixed(1) + ', score ' + avg('score').toFixed(0) +
        ', size ' + avg('size').toFixed(2) + '  [' + res.map(function (x) { return x.t.toFixed(0) + 's/' + x.drops + '/' + x.over; }).join(' ') + ']');
    });
  }
  if (what === 'stages' || what === 'all') {
    var tot = 0, cl = 0;
    ST.list.forEach(function (st, i) {
      if (i + 1 < from || i + 1 > to) return;
      var out = { greedy: 0, random: 0 }, reasons = {};
      ['greedy', 'random'].forEach(function (kind) {
        for (var j = 0; j < N; j++) {
          var r = play(ST.rules(i), 9001 + j * 15485863 + i * 7, kind, 600);
          if (r.over === 'clear') out[kind]++;
          if (kind === 'greedy') reasons[r.over] = (reasons[r.over] || 0) + 1;
        }
      });
      tot++; if (out.greedy) cl++;
      console.log(('  ' + (i + 1)).slice(-2) + ' ' + ST.goalText(st.goal) + ' / ' + st.limit + '個  greedy ' + out.greedy + '/' + N + '  random ' + out.random + '/' + N + '  ' + JSON.stringify(reasons));
    });
    console.log('greedy で1回でもクリアできたステージ: ' + cl + '/' + tot);
  }
}
