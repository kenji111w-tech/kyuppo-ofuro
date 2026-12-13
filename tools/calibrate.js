/* ステージの「落とせる数」を決める：greedy ボットが 落とせる数なし で何個でクリアしたかを集め、
   前半はほぼ全部・後半は半分くらいがクリアできる数を出す（node tools/calibrate.js 開始 終わり たねの数） */
'use strict';
global.window = global;
var b = require('./bot.js'), ST = window.OfuroStages;
var a = +process.argv[2] || 0, z = +process.argv[3] || ST.COUNT, N = +process.argv[4] || 10;
for (var i = a; i < z; i++) {
  var out = [];
  for (var j = 0; j < N; j++) {
    var ru = ST.rules(i); ru.limit = 150;
    var r = b.play(ru, 77 + j * 104729 + i * 31, 'greedy', 600);
    out.push(r.over === 'clear' ? r.drops : 999);
  }
  out.sort(function (x, y) { return x - y; });
  var q = i < 8 ? 1 : 0.9 - 0.45 * (i - 8) / (ST.COUNT - 1 - 8);
  var v = out[Math.min(N - 1, Math.max(0, Math.ceil(q * N) - 1))];
  var lim = v >= 999 ? 'x' : Math.ceil(v * (i < 8 ? 1.15 : 1.05));
  console.log(JSON.stringify({ i: i + 1, goal: ST.goalText(ST.list[i].goal), q: +q.toFixed(2), lim: lim, runs: out }));
}
