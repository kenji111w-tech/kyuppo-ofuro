/* docs/spec.md 7.2 の 表を 作る：node tools/spec-table.js 開始 終わり tune.js の 結果…（JSON 行） */
'use strict';
global.window = global;
var path = require('path'), fs = require('fs'), root = path.join(__dirname, '..');
require(path.join(root, 'js/toys.js')); require(path.join(root, 'js/sim.js')); require(path.join(root, 'js/stages.js'));
var ST = window.OfuroStages, a = +process.argv[2], z = +process.argv[3], rows = {};
process.argv.slice(4).forEach(function (f) { fs.readFileSync(f, 'utf8').split('\n').forEach(function (l) { if (l[0] === '{') { var r = JSON.parse(l); rows[r.n] = r; } }); });
function rate(arr, lim) { return Math.round(100 * arr.filter(function (v) { return v <= lim; }).length / arr.length); }
var sum = {};
for (var n = a; n <= z; n++) {
  var s = ST.list[n - 1], ru = ST.rules(n - 1), c = Math.floor((n - 1) / 10), what = [];
  if ((n - 1) % 10 === 0) { var r0 = ST.rules(n - 1), r9 = ST.rules(n + 8); console.log('| | **第' + (c + 1) + '章 ' + ST.CHAPTERS[c].name + '**（水位 ' + ST.curve(n - 1).water + '→' + ST.curve(n + 8).water + '・1秒 +' + ST.curve(n - 1).rate + '→' + ST.curve(n + 8).rate + '） | | | | | |'); }
  what.push(ru.set ? ru.set.map(function (t) { return ST.NAMES[t][0]; }).join('') : ru.types + '種類');
  if (ru.bag) what.push('ふくろ');
  if (ru.rocks) what.push('いわ' + ru.rocks.length);
  if (ru.walls) what.push('しきり' + ru.walls.length + '(高さ ' + ru.walls.map(function (w) { return w.h; }).join('・') + ')');
  if (ru.chicks) what.push('ひよこ' + ru.chicks.length);
  if (ru.plugEvery) what.push('せん(' + ru.plugEvery + '個ごと・−' + ru.drain + '・1秒 +' + ru.rate + ')');
  var goal = ST.goalText(s.goal) + (s.goal.k === 'order' ? '（' + s.goal.seq.map(function (t) { return ST.NAMES[t]; }).join('→') + '）' : '');
  var g = rows[n] ? rate(rows[n].g, s.limit) : '?', r = rows[n] ? rate(rows[n].r, s.limit) : '?';
  console.log('| ' + n + ' | ' + goal + ' | ' + s.limit + ' | ' + s.s3 + '／' + s.s2 + ' | ' + what.join('・') + ' | ' + g + '% | ' + r + '% |');
  sum[c] = sum[c] || { g: [], r: [] }; sum[c].g.push(g); sum[c].r.push(r);
}
console.log('');
Object.keys(sum).forEach(function (c) { var av = function (x) { return Math.round(x.reduce(function (p, q) { return p + q; }, 0) / x.length); };
  console.log('第' + (+c + 1) + '章：greedy 平均 ' + av(sum[c].g) + '%（最低 ' + Math.min.apply(null, sum[c].g) + '%）・random 平均 ' + av(sum[c].r) + '%（最高 ' + Math.max.apply(null, sum[c].r) + '%）'); });
