/* キュッポのおふろ：調整用の自動プレイ（node tools/bot.js [endless|stages|all] [たねの数]）
   random：でたらめな位置に落とす / greedy：16か所を先読み（1.2秒）して いちばん良い所に落とす。
   どちらも 1.3秒に1個のペースで落とす（人が狙って落とすくらい）。 */
'use strict';
global.window = global;
var path = require('path'), root = path.join(__dirname, '..');
require(path.join(root, 'js/toys.js')); require(path.join(root, 'js/sim.js')); require(path.join(root, 'js/stages.js'));
var S = window.OfuroSim, ST = window.OfuroStages, PACE = +(process.env.PACE || 1.3), DT = 1 / 240;

function clone(s) {
  var c = Object.create(S.Sim.prototype);
  for (var k in s) if (Object.prototype.hasOwnProperty.call(s, k)) c[k] = s[k];
  c.toys = s.toys.map(function (o) { return Object.assign({}, o); });
  c.splashes = s.splashes.slice(); c.bubbles = []; c.popups = []; c.ev = {}; c.rand = S.rng(99);
  c.queue = s.queue.slice(); c.chainHits = Object.assign({}, s.chainHits); c.typePops = s.typePops.slice();
  return c;
}
function evalState(s, s0, drop, goal) {
  var v = 0;
  if (s.over === 'clear') v += 1e6;
  if (s.over === 'water' || s.over === 'stack') v -= 1e6;
  v += (s.groups - s0.groups) * 120 + (s.score - s0.score) * 0.5;
  if (goal) {
    var g0 = s0.goalValue(), g1 = s.goalValue();
    v += (g1 - g0) * (goal.k === 'score' ? 1 : 400);
    if (goal.k === 'type' && drop.type === goal.t) v += 20;
  }
  // 落としたおもちゃのとなりに同じ種類がいくつあるか
  if (drop.pop < 0 && s.toys.indexOf(drop) >= 0) {
    for (var i = 0; i < s.toys.length; i++) {
      var b = s.toys[i]; if (b === drop || b.pop >= 0) continue;
      var d = Math.hypot(b.x - drop.x, b.y - drop.y) - b.r - drop.r;
      if (b.type === drop.type && d < 14) v += 45;
      else if (b.type === drop.type && d < 40) v += 12;
    }
  }
  var top = 1e9, md = 0;
  for (i = 0; i < s.toys.length; i++) { var a = s.toys[i]; if (a.pop >= 0) continue; top = Math.min(top, a.y - a.r); md = Math.max(md, a.danger); }
  v -= Math.max(0, S.RIM + 50 - top) * 3 + md * 300;
  return v;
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
    s.step(DT);
  }
  return { over: s.over || "time", lv: S.FLOOR - s.level, t: s.t, drops: s.drops, score: s.score, groups: s.groups, size: s.size };
}
module.exports = { play: play };

if (require.main === module) {
  var what = process.argv[2] || 'all', N = +(process.argv[3] || 6), from = +(process.argv[4] || 1), to = +(process.argv[5] || 30);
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
