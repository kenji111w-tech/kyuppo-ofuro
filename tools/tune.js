/* ステージの調整：greedy と random を「落とせる数なし（150）」で遊ばせ、クリアまでの個数を集める。
   1回の計算で、落とせる数を いくつにすると 何％ クリアできるか が どちらのボットについても分かる。
   node tools/tune.js 開始 終わり たねの数 [random のたねの数]   （ステージ番号は 1 から）
   出力は 1ステージ 1行の JSON（/tmp などに 保存して tools/tune-report.js で 読む） */
'use strict';
global.window = global;
var b = require('./bot.js'), ST = window.OfuroStages;
var a = +process.argv[2] || 1, z = +process.argv[3] || ST.COUNT, N = +process.argv[4] || 10, NR = +(process.argv[5] || N);
var STEP = +process.argv[6] || 1;
for (var n = a; n <= z; n += STEP) {
  var i = n - 1, out = { n: n, goal: ST.goalText(ST.list[i].goal), limit: ST.list[i].limit, g: [], r: [], why: {} };
  ['greedy', 'random'].forEach(function (kind) {
    for (var j = 0; j < (kind === 'greedy' ? N : NR); j++) {
      var ru = ST.rules(i); ru.limit = 150;
      var r = b.play(ru, 9001 + j * 15485863 + i * 7, kind, 600);
      out[kind[0]].push(r.over === 'clear' ? r.drops : 999);
      if (kind === 'greedy' && r.over !== 'clear') out.why[r.over] = (out.why[r.over] || 0) + 1;
    }
    out[kind[0]].sort(function (x, y) { return x - y; });
  });
  var rate = function (arr, lim) { return Math.round(100 * arr.filter(function (v) { return v <= lim; }).length / arr.length); };
  out.gRate = rate(out.g, out.limit); out.rRate = rate(out.r, out.limit);
  console.log(JSON.stringify(out));
}
