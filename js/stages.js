/* キュッポのおふろ：ステージ（v3：60。100 まで ふやす 予定・docs/stages-plan.md）。お題・落とせる数・お湯のふえ方。DOM にはさわらない
   goal: groups=あわにした回数 / type=その種類を n個 あわに / chain=c れんさ を n回 / big=4つ以上いっぺんに n回 / score=点数
   / drain=「せん」つきを n個 あわに
   ru: OfuroSim.ENDLESS を上書きするルール（rate: 1秒の水位 / dropW: 1個ごとの水位 / grow: 消すたびの大きさ / types: 種類の数 / set: 出る種類
       / rocks: いわ [{x,h,r}] / plugEvery・drain: せん）
   1〜30 は v2 の むずかしさの曲線（curve）。31 からは 章ごとに 数字を 直接 きめる（chap） */
(function () {
  'use strict';
  var S = window.OfuroSim, NAMES = ['ぷかどり', 'せっけん', 'スポンジ', 'おけ', 'おふね', 'かめ'];
  /* lim＝[落とせる数, ★3 に いる のこり数, ★2 に いる のこり数]（tools/tune-report.js が ボットの 結果から 出す） */
  function st(goal, lim, ru, tip) {
    var L = typeof lim === 'number' ? lim : lim[0];
    return { goal: goal, limit: L, s3: typeof lim === 'number' ? Math.ceil(L * 0.3) : lim[1], s2: typeof lim === 'number' ? Math.ceil(L * 0.12) : lim[2], ru: ru, tip: tip || '' };
  }
  var G = function (n) { return { k: 'groups', n: n }; };
  var TY = function (t, n) { return { k: 'type', t: t, n: n }; };
  var CH = function (c, n) { return { k: 'chain', c: c, n: n }; };
  var BIG = function (n) { return { k: 'big', n: n }; };
  var SC = function (n) { return { k: 'score', n: n }; };
  var DR = function (n) { return { k: 'drain', n: n }; };
  var R = function (x, h, r) { return { x: x, h: h, r: r }; };
  var V2 = 30; // 1〜30 は v2 の曲線のまま
  var list = [
    st(G(1), [10, 5, 3], { set: [0, 1] }, '同じおもちゃを 3つ くっつけよう'),
    st(G(3), [15, 5, 3], { types: 3 }, 'お湯は少しずつ ふえていくよ'),
    st(TY(0, 5), [35, 24, 16], { types: 3 }, 'ぷかどりを ねらって あつめよう'),
    st(SC(300), [22, 12, 7], { types: 3 }, '4つ以上いっぺんに消すと 点が多い'),
    st(CH(2, 1), [20, 11, 8], { types: 3 }, '消えたあと すぐ また消すと れんさ'),
    st(G(5), [27, 10, 8], { types: 4 }, 'おもちゃが 4種類に ふえたよ'),
    st(TY(1, 5), [45, 33, 25], { types: 4 }, 'せっけんは 重くて 深くしずむ'),
    st(SC(600), [30, 14, 9], { types: 4 }),
    st(G(7), [30, 6, 5], { types: 4 }, '消すたびに おもちゃが少し大きくなる'),
    st(CH(2, 2), [26, 9, 5], { types: 4 }, '組を 2つ 作ってから つづけて 消そう'),
    st(TY(4, 6), [45, 27, 18], { types: 5 }, 'おもちゃが 5種類に ふえたよ'),
    st(G(8), [33, 6, 3], { types: 5 }),
    st(BIG(1), [22, 15, 8], { types: 3 }, '2つずつ はなして置き、まん中に落とそう'),
    st(SC(900), [35, 12, 7], { types: 5 }),
    st(TY(1, 6), [25, 14, 7], { set: [0, 1, 2, 3, 4, 1] }, 'お題の せっけんは 少し 多めに 出るよ'),
    st(G(9), [37, 7, 4], { types: 5 }),
    st(CH(3, 1), [21, 9, 5], { types: 4 }, '3れんさ！ 組を 3つ 作っておこう'),
    st(SC(1200), [44, 9, 5], { types: 5 }),
    st(TY(4, 8), [33, 12, 8], { set: [0, 1, 2, 3, 4, 4] }),
    st(G(10), [37, 5, 2], { types: 5 }),
    st(CH(2, 3), [36, 9, 1], { types: 4 }),
    st(BIG(2), [43, 25, 14], { types: 5 }),
    st(SC(1500), [50, 17, 7], { types: 5 }),
    st(TY(1, 10), [41, 15, 8], { set: [0, 1, 2, 3, 4, 1] }),
    st(G(11), [40, 3, 1], { types: 5 }),
    st(CH(3, 2), [40, 18, 4], { types: 5 }),
    st(SC(1800), [57, 15, 9], { types: 5 }),
    st(TY(4, 12), [39, 13, 6], { set: [0, 1, 2, 3, 4, 4] }),
    st(CH(4, 1), [27, 10, 2], { types: 5 }, '4れんさ！ 組を 4つ ためよう'),
    st(G(14), [47, 2, 1], { types: 5 }, 'ここまでの まとめ！'),
    /* ---- 第4章 いわの おふろ（31〜40）：湯ぶねに 動かない いわ ---- */
    st(G(6), [29, 8, 6], { types: 4, rocks: [R(180, 150, 22)] }, 'いわは 動かない。よけて 落とそう'),
    st(TY(1, 8), [30, 12, 5], { set: [0, 1, 2, 3, 1], rocks: [R(110, 175, 18), R(250, 175, 18)] }, 'いわの あいだに あつめよう'),
    st(SC(900), [33, 11, 3], { types: 4, rocks: [R(180, 235, 20)] }),
    st(CH(2, 2), [29, 13, 9], { types: 4, rocks: [R(62, 190, 20), R(298, 190, 20)] }),
    st(G(8), [35, 7, 4], { types: 5, rocks: [R(100, 150, 16), R(180, 225, 16), R(260, 150, 16)] }),
    st(TY(3, 6), [22, 11, 5], { set: [0, 1, 2, 3, 4, 3], rocks: [R(180, 165, 32)] }, '大きな いわ。左右に 分けて あつめよう'),
    st(BIG(2), [40, 25, 11], { types: 4, rocks: [R(180, 140, 18), R(180, 245, 18)] }),
    st(SC(1400), [48, 13, 3], { types: 5, rocks: [R(120, 150, 20), R(240, 215, 20)] }),
    st(CH(3, 2), [41, 15, 6], { types: 5, rocks: [R(95, 165, 14), R(180, 205, 14), R(265, 165, 14), R(180, 120, 14)] }),
    st(G(12), [45, 3, 1], { types: 5, rocks: [R(180, 165, 30), R(66, 205, 15), R(294, 205, 15)] }, 'いわの おふろの 難関！'),
    /* ---- 第5章 かめさん（41〜50）：重くて しずむ かめ ---- */
    st(TY(5, 3), [21, 14, 12], { set: [0, 1, 5] }, 'かめは 重くて しずむ。底で 3つ ならべよう'),
    st(G(6), [25, 5, 2], { set: [0, 2, 4, 5] }, 'かめは 底、ほかは 水面。べつべつに あつめよう'),
    st(TY(5, 8), [46, 14, 3], { set: [0, 1, 3, 5], rocks: [R(180, 24, 24)] }, '底に いわ。かめを 右か 左に まとめよう'),
    st(SC(1000), [36, 5, 3], { set: [0, 1, 2, 4, 5] }),
    st(CH(2, 2), [29, 12, 6], { set: [1, 2, 4, 5] }, '底の かめと 水面の おもちゃで れんさ'),
    st(TY(5, 9), [43, 16, 11], { set: [0, 2, 3, 5], rocks: [R(110, 24, 24), R(250, 24, 24)] }),
    st(BIG(2), [22, 9, 6], { set: [0, 4, 5] }),
    st(G(10), [37, 3, 1], { set: [0, 1, 2, 4, 5] }),
    st(TY(4, 8), [25, 6, 5], { set: [0, 1, 3, 4, 5, 4], rocks: [R(180, 190, 20)] }),
    st(TY(5, 12), [36, 10, 3], { set: [0, 1, 2, 3, 5, 5], rocks: [R(120, 24, 24), R(240, 24, 24)] }, 'かめさんの 難関！ 底が 3つに 分かれている'),
    /* ---- 第6章 せんを ぬこう（51〜60）：お湯が 速い。せんつきを あわにすると お湯が へる ---- */
    st(DR(2), [18, 10, 6], { types: 3 }, 'せんの しるしを あわにすると お湯が へる'),
    st(G(7), [27, 5, 2], { types: 4 }, 'お湯が 速い！ せんを ぬいて しのごう'),
    st(DR(4), [23, 7, 3], { types: 4 }),
    st(SC(1200), [42, 10, 3], { types: 4 }),
    st(TY(1, 12), [38, 15, 2], { set: [0, 1, 2, 3, 4, 1] }),
    st(DR(5), [32, 12, 8], { types: 5, rocks: [R(180, 255, 20)] }),
    st(CH(3, 2), [41, 14, 8], { types: 5 }),
    st(G(12), [42, 2, 1], { set: [0, 1, 2, 4, 5] }),
    st(DR(7), [39, 7, 3], { types: 5, rocks: [R(100, 262, 16), R(260, 262, 16)] }),
    st(SC(2400), [65, 4, 1], { types: 5 }, 'せんの おふろの 難関！ お湯に まけるな')
  ];
  /* v3 の 見直しで ルール（お題・落とせる数・種類）を 変えた 1〜30 の ステージ。ここだけ ★を 消す（ofuro.js の migrate） */
  var CHANGED = [5, 10, 13, 15, 17, 19, 21, 22, 24, 26, 28, 29];
  /* 章（ステージえらびの 見出し）。1章＝10ステージ */
  var CHAPTERS = [
    { name: 'はじめての おふろ', note: '同じ 3つで あわ' },
    { name: 'おもちゃ いっぱい', note: '5種類・れんさ' },
    { name: 'あつあつの おふろ', note: 'お湯が 速くなる' },
    { name: 'いわの おふろ', note: '動かない いわ' },
    { name: 'かめさん', note: '重くて しずむ' },
    { name: 'せんを ぬこう', note: 'あわにすると お湯が へる' }
  ];
  /* 31 からの 数字：章の 中で a → b に だんだん きびしく（k＝章の中の 0〜9） */
  var CH_RU = {
    3: { water: [118, 136], rate: [0.12, 0.22], dropW: [0.07, 0.11], grow: [0.008, 0.013] },
    4: { water: [115, 132], rate: [0.12, 0.22], dropW: [0.07, 0.11], grow: [0.008, 0.013] },
    5: { water: [170, 200], rate: [0.6, 1.0], dropW: [0.08, 0.12], grow: [0.008, 0.013], plugEvery: [4, 4], drain: [20, 18] }
  };
  function chap(i) {
    var c = CH_RU[Math.floor(i / 10)], k = (i % 10) / 9, o = {}, key;
    for (key in c) { var v = c[key][0] + (c[key][1] - c[key][0]) * k; o[key] = key === 'water' || key === 'plugEvery' || key === 'drain' ? Math.round(v) : +v.toFixed(4); }
    return o;
  }
  /* むずかしさの曲線：あとのステージほど お湯が速くふえ、最初の水位が高く、大きくなりやすい */
  function curve(i) {
    if (i >= V2) return chap(i);
    var p = i / (V2 - 1);
    return { water: Math.round(110 + 40 * p), rate: +(0.04 + 0.24 * p).toFixed(3), dropW: +(0.04 + 0.1 * p).toFixed(3), grow: +(0.004 + 0.012 * p).toFixed(4) };
  }
  function rules(i) { var s = list[i]; return S.mix(S.mix(curve(i), s.ru), { limit: s.limit, goal: s.goal }); }
  function goalText(g) {
    if (g.k === 'groups') return 'あわを ' + g.n + '回';
    if (g.k === 'type') return NAMES[g.t] + 'を ' + g.n + '個 あわに';
    if (g.k === 'chain') return g.c + 'れんさを ' + g.n + '回';
    if (g.k === 'big') return '4つ以上 いっぺんに ' + g.n + '回';
    if (g.k === 'drain') return 'せんを ' + g.n + '個 ぬく';
    return g.n + '点';
  }
  function goalShort(g) {
    if (g.k === 'groups') return 'あわ';
    if (g.k === 'type') return NAMES[g.t];
    if (g.k === 'chain') return g.c + 'れんさ';
    if (g.k === 'big') return '4つ以上';
    if (g.k === 'drain') return 'せん';
    return '点';
  }
  /* ★：のこった数が ステージごとの 数（s3・s2）以上で ★3・★2、クリアで ★1。
     v2 は どのステージも「30%・12%」だったが、「あわを n回」は 3n個 より 少なくは できないので ★3 が 取れない ステージが あった（v3 で 直した） */
  function stars(left, i) { var s = list[i]; return left >= s.s3 ? 3 : left >= s.s2 ? 2 : 1; }
  window.OfuroStages = { list: list, rules: rules, curve: curve, goalText: goalText, goalShort: goalShort, stars: stars, NAMES: NAMES, COUNT: list.length, CHANGED: CHANGED, CHAPTERS: CHAPTERS, PER_CHAPTER: 10 };
})();
