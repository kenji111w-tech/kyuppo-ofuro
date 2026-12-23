/* どのステージも greedy ボットが クリアできることを 確かめる（調整に 使った たね とは 別の たね）。
   node tools/verify.js 開始 終わり [たねの数=8] [step=1]   … 1ステージ 1行の JSON。クリアしたら そのステージは そこで やめる */
'use strict';
global.window = global;
var b = require('./bot.js'), ST = window.OfuroStages;
var a = +process.argv[2] || 1, z = Math.min(+process.argv[3] || ST.COUNT, ST.COUNT), N = +process.argv[4] || 8, step = +process.argv[5] || 1;
for (var n = a; n <= z; n += step) {
  var out = { n: n, tries: 0, clear: false, why: [] };
  for (var j = 0; j < N && !out.clear; j++) {
    var r = b.play(ST.rules(n - 1), 4242 + j * 7919 + n * 13, 'greedy', 600);
    out.tries++; out.clear = r.over === 'clear'; out.why.push(r.over); out.left = ST.list[n - 1].limit - r.drops;
  }
  console.log(JSON.stringify(out));
}
