/* キュッポのおふろ：ステージ（30）。お題・落とせる数・お湯のふえ方。DOM にはさわらない
   goal: groups=あわにした回数 / type=その種類を n個 あわに / chain=c れんさ を n回 / big=4つ以上いっぺんに n回 / score=点数
   ru: OfuroSim.ENDLESS を上書きするルール（rate: 1秒の水位 / dropW: 1個ごとの水位 / grow: 消すたびの大きさ / types: 種類の数） */
(function () {
  'use strict';
  var S = window.OfuroSim, NAMES = ['ぷかどり', 'せっけん', 'スポンジ', 'おけ', 'おふね'];
  function st(goal, limit, ru, tip) { return { goal: goal, limit: limit, ru: ru, tip: tip || '' }; }
  var G = function (n) { return { k: 'groups', n: n }; };
  var TY = function (t, n) { return { k: 'type', t: t, n: n }; };
  var CH = function (c, n) { return { k: 'chain', c: c, n: n }; };
  var BIG = function (n) { return { k: 'big', n: n }; };
  var SC = function (n) { return { k: 'score', n: n }; };
  var list = [
    st(G(1), 10, { set: [0, 1] }, '同じおもちゃを 3つ くっつけよう'),
    st(G(3), 15, { types: 3 }, 'お湯は少しずつ ふえていくよ'),
    st(TY(0, 5), 35, { types: 3 }, 'ぷかどりを ねらって あつめよう'),
    st(SC(300), 22, { types: 3 }, '4つ以上いっぺんに消すと 点が多い'),
    st(CH(2, 1), 45, { types: 3 }, '消えたあと すぐ また消すと れんさ'),
    st(G(5), 27, { types: 4 }, 'おもちゃが 4種類に ふえたよ'),
    st(TY(1, 5), 45, { types: 4 }, 'せっけんは 重くて 深くしずむ'),
    st(SC(600), 30, { types: 4 }),
    st(G(7), 30, { types: 4 }, '消すたびに おもちゃが少し大きくなる'),
    st(CH(2, 1), 26, { types: 4 }),
    st(TY(4, 6), 40, { types: 5 }, 'おもちゃが 5種類に ふえたよ'),
    st(G(8), 33, { types: 5 }),
    st(BIG(1), 60, { types: 3 }, '2つずつ はなして置き、まん中に落とそう'),
    st(SC(900), 33, { types: 5 }),
    st(TY(3, 6), 41, { types: 5 }, 'おけは大きい。お湯が上がりやすい'),
    st(G(9), 35, { types: 5 }),
    st(CH(2, 2), 39, { types: 4 }),
    st(SC(1200), 44, { types: 5 }),
    st(TY(2, 8), 52, { types: 5 }),
    st(G(10), 37, { types: 5 }),
    st(CH(3, 1), 40, { types: 4 }, '3れんさ！ 組を となりどうしに作っておこう'),
    st(BIG(1), 50, { types: 5 }),
    st(SC(1500), 48, { types: 5 }),
    st(TY(1, 9), 44, { types: 5 }),
    st(G(11), 38, { types: 5 }),
    st(CH(2, 3), 44, { types: 5 }),
    st(SC(1800), 57, { types: 5 }),
    st(TY(0, 10), 56, { types: 5 }),
    st(CH(3, 1), 32, { types: 5 }),
    st(G(14), 46, { types: 5 }, 'さいごの おふろ！')
  ];
  /* むずかしさの曲線：あとのステージほど お湯が速くふえ、最初の水位が高く、大きくなりやすい */
  function curve(i) {
    var p = i / (list.length - 1);
    return { water: Math.round(110 + 40 * p), rate: +(0.04 + 0.24 * p).toFixed(3), dropW: +(0.04 + 0.1 * p).toFixed(3), grow: +(0.004 + 0.012 * p).toFixed(4) };
  }
  function rules(i) { var s = list[i]; return S.mix(S.mix(curve(i), s.ru), { limit: s.limit, goal: s.goal }); }
  function goalText(g) {
    if (g.k === 'groups') return 'あわを ' + g.n + '回';
    if (g.k === 'type') return NAMES[g.t] + 'を ' + g.n + '個 あわに';
    if (g.k === 'chain') return g.c + 'れんさを ' + g.n + '回';
    if (g.k === 'big') return '4つ以上 いっぺんに ' + g.n + '回';
    return g.n + '点';
  }
  function goalShort(g) {
    if (g.k === 'groups') return 'あわ';
    if (g.k === 'type') return NAMES[g.t];
    if (g.k === 'chain') return g.c + 'れんさ';
    if (g.k === 'big') return '4つ以上';
    return '点';
  }
  /* ★：のこった数が 落とせる数の 30%以上 → 3、12%以上 → 2、クリア → 1 */
  function stars(left, limit) { return left >= Math.ceil(limit * 0.3) ? 3 : left >= Math.ceil(limit * 0.12) ? 2 : 1; }
  window.OfuroStages = { list: list, rules: rules, curve: curve, goalText: goalText, goalShort: goalShort, stars: stars, NAMES: NAMES, COUNT: list.length };
})();
