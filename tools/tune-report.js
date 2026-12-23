/* tools/tune.js の 出力（JSON 行）を 読み、ねらいの クリア率に なる「落とせる数」を 出す。
   node tools/tune-report.js ファイル…   → 表（いまの数・greedy/random の クリア率・おすすめの数・その時の 率・★3 の 率） */
'use strict';
var fs = require('fs'), rows = {};
process.argv.slice(2).forEach(function (f) { fs.readFileSync(f, 'utf8').split('\n').forEach(function (l) { if (l[0] === '{') { var r = JSON.parse(l); rows[r.n] = r; } }); });
/* ねらい（greedy の クリア率 ％）：章の はじめは やさしく、章の 最後は 難関 */
var TARGET = {
  0: [100, 100, 100, 100, 100, 100, 100, 100, 100, 90],
  1: [95, 95, 90, 90, 90, 85, 85, 80, 80, 65],
  2: [80, 80, 75, 75, 70, 70, 65, 65, 60, 40],
  3: [100, 95, 95, 90, 85, 80, 75, 70, 60, 45],
  4: [100, 95, 90, 85, 85, 80, 70, 65, 55, 40],
  5: [100, 95, 90, 85, 80, 75, 65, 60, 50, 35],
  6: [100, 95, 90, 85, 80, 75, 70, 65, 55, 42],
  7: [100, 95, 90, 85, 80, 75, 65, 60, 52, 40],
  8: [100, 92, 88, 82, 76, 70, 62, 56, 50, 38],
  9: [85, 70, 60, 52, 45, 42, 38, 34, 30, 28]
};
function rate(arr, lim) { return Math.round(100 * arr.filter(function (v) { return v <= lim; }).length / arr.length); }
function quant(arr, q) { return arr[Math.min(arr.length - 1, Math.max(0, Math.round(q * arr.length) - 1))]; }
/* KEEP=1,2,6 … その ステージは いまの 落とせる数の まま（★の 数だけ 出す） */
/* LIMS=5:20,13:22 … 手で 決めた 落とせる数 */
var KEEP = (process.env.KEEP || '').split(',').map(Number), out = {};
var LIMS = {}; (process.env.LIMS || '').split(',').forEach(function (kv) { var p = kv.split(':'); if (p[1]) LIMS[+p[0]] = +p[1]; });
Object.keys(rows).map(Number).sort(function (a, b) { return a - b; }).forEach(function (n) {
  var r = rows[n], t = (TARGET[Math.floor((n - 1) / 10)] || [])[(n - 1) % 10] || 60, N = r.g.length;
  var v = quant(r.g, t / 100), lim;
  if (v >= 999) lim = 0; else lim = t >= 100 ? Math.ceil(v * 1.12) : t >= 90 ? v + 1 : v;
  if (KEEP.indexOf(n) >= 0) lim = r.limit;
  if (LIMS[n]) lim = LIMS[n];
  /* ★3＝ボットの 上位 15%（クリア率が 低い ステージは クリアの 上位 3分の1）、★2＝まん中（同じく 3分の2） */
  var c = rate(r.g, lim) / 100, g3 = quant(r.g, Math.min(0.15, c / 3)), g2 = quant(r.g, Math.min(0.5, c * 2 / 3));
  var s2 = Math.max(1, lim - g2), s3 = Math.max(s2 + 1, lim - g3);
  var p3 = rate(r.g, lim - s3), p2 = rate(r.g, lim - s2);
  out[n] = [lim, s3, s2];
  console.log(('  ' + n).slice(-3) + ' ' + (r.goal + '　　　　　　　　　　　　').slice(0, 13) + ' いま ' + ('  ' + r.limit).slice(-3) + ' g' + ('  ' + rate(r.g, r.limit)).slice(-4) + '% r' + ('  ' + rate(r.r, r.limit)).slice(-4) +
    '% | ねらい ' + ('  ' + t).slice(-3) + '% → ' + ('  ' + lim).slice(-3) + ' g' + ('  ' + rate(r.g, lim)).slice(-4) + '% r' + ('  ' + rate(r.r, lim)).slice(-4) + '%  ★3 のこり' + ('  ' + s3).slice(-3) + '（' + p3 + '%） ★2 ' + ('  ' + s2).slice(-3) + '（' + p2 + '%）  ' + JSON.stringify(r.why) + ' g=' + r.g[0] + '..' + r.g[Math.floor(N / 2)] + '..' + r.g[N - 1]);
});
console.log(JSON.stringify(out));
