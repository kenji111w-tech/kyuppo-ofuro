/* 見本の 写真用：greedy が ステージを 途中まで 遊んだ 手順（何歩目に どこへ 落としたか）を JSON で 出す。
   node tools/replay.js 開始 終わり [落とす数=16]  → {"31":{"seed":…,"moves":[[歩,x],…]},…}（tools/contact.py が ページで 同じ 手順を なぞる） */
'use strict';
global.window = global;
var b = require('./bot.js'), S = window.OfuroSim, ST = window.OfuroStages;
var a = +process.argv[2] || 1, z = +process.argv[3] || ST.COUNT, K = +process.argv[4] || 16, out = {};
for (var n = a; n <= z; n++) {
  var seed = 5000 + n * 31, s = new S.Sim({ seed: seed, rules: ST.rules(n - 1) }), next = 0.4, step = 0, moves = [];
  while (!s.over && moves.length < K && s.t < 120) {
    if (s.t >= next && s.canDrop()) { var x = b.greedyX(s); moves.push([step, x]); s.drop(x); next = s.t + 1.3; }
    s.step(1 / 240); step++;
  }
  out[n] = { seed: seed, moves: moves, steps: step + (s.over ? 0 : 200) };
}
console.log(JSON.stringify(out));
