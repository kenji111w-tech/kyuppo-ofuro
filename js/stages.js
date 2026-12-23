/* キュッポのおふろ：ステージ（v3：100・docs/stages-plan.md）。お題・落とせる数・お湯のふえ方。DOM にはさわらない
   goal: groups=あわにした回数 / type=その種類を n個 あわに / chain=c れんさ を n回 / big=4つ以上いっぺんに n回 / score=点数
   / drain=「せん」つきを n個 あわに / order=seq の じゅんばんに n回 あわに / chick=ひよこの となりで n回 あわに
   ru: OfuroSim.ENDLESS を上書きするルール（rate: 1秒の水位 / dropW: 1個ごとの水位 / grow: 消すたびの大きさ / types: 種類の数 / set: 出る種類
       / rocks: いわ [{x,h,r}] / plugEvery・drain: せん / walls: しきり [{x,h}] / chicks: ひよこ [x,…]）
   1〜30 は v2 の むずかしさの曲線（curve）。31 からは 章ごとに 数字を 直接 きめる（chap） */
(function () {
  'use strict';
  var S = window.OfuroSim, NAMES = ['ぷかどり', 'せっけん', 'スポンジ', 'おけ', 'おふね', 'かめ', 'ひよこ'];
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
  var OR = function (seq, n) { return { k: 'order', seq: seq, n: n }; };
  var CK = function (n) { return { k: 'chick', n: n }; };
  var R = function (x, h, r) { return { x: x, h: h, r: r }; };
  var WL = function (x, h) { return { x: x, h: h }; };
  var PLUG = { water: 178, rate: 0.7, plugEvery: 4, drain: 20 }; // 第8章から先で「せん」を 使う ステージの お湯（第6章の まん中 くらい）
  var PL = function (o) { return S.mix(PLUG, o); };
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
    st(TY(1, 6), [20, 3, 2], { set: [0, 1, 2, 3, 4, 1], bag: true }, 'お題の せっけんは 少し 多めに 出るよ'),
    st(G(9), [37, 7, 4], { types: 5 }),
    st(CH(3, 1), [21, 9, 5], { types: 4 }, '3れんさ！ 組を 3つ 作っておこう'),
    st(SC(1200), [44, 9, 5], { types: 5 }),
    st(TY(4, 8), [29, 3, 2], { set: [0, 1, 2, 3, 4, 4], bag: true }),
    st(G(10), [37, 5, 2], { types: 5 }),
    st(CH(2, 3), [36, 9, 1], { types: 4 }),
    st(BIG(2), [43, 25, 14], { types: 5 }),
    st(SC(1500), [50, 17, 7], { types: 5 }),
    st(TY(1, 10), [41, 15, 8], { set: [0, 1, 2, 3, 4, 1] }),
    st(G(11), [40, 3, 1], { types: 5 }),
    st(CH(3, 2), [40, 18, 4], { types: 5 }),
    st(SC(1800), [57, 15, 9], { types: 5 }),
    st(TY(4, 12), [39, 5, 2], { set: [0, 1, 2, 3, 4, 4], bag: true }),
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
    st(BIG(2), [44, 22, 14], { types: 4 }),
    st(DR(7), [39, 7, 3], { types: 5, rocks: [R(100, 262, 16), R(260, 262, 16)] }),
    st(G(15), [49, 2, 1], { types: 5 }, 'せんの おふろの 難関！ お湯に まけるな'),
    /* ---- 第7章 じゅんばんの おふろ（61〜70）：帯の 絵の 順に あわに ---- */
    st(OR([0, 1], 2), [25, 13, 11], { set: [0, 1, 2, 3], bag: true }, '帯の 絵を 見て、その じゅんばんに あわに しよう'),
    st(G(8), [32, 6, 3], { types: 4, rocks: [R(180, 190, 22)] }),
    st(OR([0, 1, 2], 3), [25, 13, 3], { types: 4, bag: true }, 'ちがう おもちゃを 消しても 進まないだけ'),
    st(SC(1300), [45, 9, 3], { types: 5 }),
    st(OR([4, 1], 4), [36, 12, 8], { set: [0, 1, 2, 4], bag: true }, 'つぎの つぎの 分も 先に あつめておこう'),
    st(CH(2, 3), [36, 11, 6], { types: 4, rocks: [R(110, 160, 18), R(250, 160, 18)] }),
    st(OR([0, 1, 4], 6), [46, 15, 7], { set: [0, 1, 3, 4], bag: true }),
    st(TY(4, 9), [32, 6, 2], { set: [0, 1, 2, 3, 4, 4], bag: true, rocks: [R(180, 150, 26)] }),
    st(CH(3, 2), [35, 9, 3], { types: 5 }),
    st(OR([0, 1, 2, 3, 4], 5), [45, 13, 8], { types: 5, bag: true }, 'じゅんばんの 難関！ 5つを じゅんばんに'),
    /* ---- 第8章 しきりの おふろ（71〜80）：底から 立つ 板。おもちゃは 通れない ---- */
    st(G(5), [24, 8, 5], { types: 4, walls: [WL(180, 120)] }, 'しきりの 右と 左で べつべつに あつめよう'),
    st(TY(1, 6), [22, 8, 5], { set: [0, 1, 2, 3, 1], bag: true, walls: [WL(180, 160)] }, 'お湯が しきりを こえると 1つに つながる'),
    st(SC(900), [36, 10, 2], { types: 4, walls: [WL(140, 175)] }),
    st(CH(2, 2), [31, 13, 7], { types: 4, walls: [WL(180, 140)] }, 'しきりの 右と 左に 組を 1つずつ'),
    st(TY(5, 6), [17, 3, 2], { set: [0, 1, 2, 5, 5], bag: true, walls: [WL(180, 70)] }, 'かめは 低い しきりも こえられない'),
    st(G(9), [36, 5, 2], { types: 5, walls: [WL(125, 130), WL(235, 130)] }),
    st(BIG(2), [27, 11, 7], { types: 4, walls: [WL(215, 160)] }),
    st(DR(5), [26, 5, 2], PL({ types: 4, walls: [WL(180, 150)] })),
    st(OR([0, 4, 1], 6), [43, 8, 2], { set: [0, 1, 2, 4], bag: true, walls: [WL(180, 170)] }),
    st(G(12), [45, 3, 2], { types: 5, walls: [WL(125, 180), WL(235, 180)] }, 'しきりの 難関！ 3つの 小さな 湯ぶね'),
    /* ---- 第9章 ひよこを まもれ（81〜90）：消えない ひよこ。ふちから 出たら おしまい ---- */
    st(CK(2), [23, 16, 9], { types: 4, chicks: [180] }, 'ひよこに くっつけて あわに しよう'),
    st(G(7), [31, 7, 5], { types: 5, chicks: [110, 250] }, 'ひよこが ふちから 出たら おしまい。山を 作らないで'),
    st(CK(4), [23, 8, 5], { types: 4, chicks: [110, 250] }, 'ひよこが 2羽。どちらの となりでも いいよ'),
    st(SC(1000), [35, 7, 3], { types: 4, chicks: [90, 180, 270] }),
    st(TY(1, 8), [25, 4, 2], { set: [0, 1, 2, 3, 1], bag: true, chicks: [180], rocks: [R(180, 200, 20)] }),
    st(CK(5), [25, 5, 2], { types: 5, chicks: [110, 250] }),
    st(CH(2, 3), [34, 6, 2], { types: 4, chicks: [180] }),
    st(OR([0, 1, 4], 6), [38, 8, 2], { set: [0, 1, 3, 4], bag: true, chicks: [180] }),
    st(BIG(2), [23, 8, 2], { types: 4, chicks: [110, 250] }),
    st(CK(7), [32, 4, 2], { types: 5, chicks: [100, 260], rocks: [R(180, 170, 20)] }, 'ひよこの 難関！ ずっと そばで あわに'),
    /* ---- 第10章 おふろ 名人（91〜100）：ぜんぶの しかけの 組み合わせ ---- */
    st(OR([0, 1], 4), [38, 14, 9], { types: 4, bag: true, walls: [WL(180, 130)] }, 'ここからは ぜんぶの しかけが 出るよ'),
    st(CK(4), [43, 18, 8], { types: 4, chicks: [180], rocks: [R(100, 150, 18), R(260, 150, 18)] }),
    st(DR(6), [30, 6, 2], PL({ types: 5, walls: [WL(150, 160)] })),
    st(TY(5, 9), [23, 2, 1], { set: [0, 1, 2, 5, 5], bag: true, walls: [WL(180, 60)], chicks: [180] }),
    st(SC(1600), [50, 8, 5], { types: 5, chicks: [180], rocks: [R(110, 200, 18), R(250, 200, 18)] }),
    st(CH(3, 2), [35, 6, 4], { types: 5, walls: [WL(180, 150)] }),
    st(OR([5, 0, 1], 6), [40, 6, 2], { set: [0, 1, 2, 5], bag: true, rocks: [R(180, 24, 24)] }, 'かめ → ぷかどり → せっけん。底と 水面で じゅんばんに'),
    st(BIG(3), [48, 14, 4], PL({ types: 4, chicks: [180] })),
    st(CK(7), [30, 5, 1], { types: 5, chicks: [100, 260], walls: [WL(180, 150)] }),
    st(OR([0, 1, 2, 3, 4], 6), [46, 13, 1], PL({ types: 5, bag: true, rate: 0.55, chicks: [180], rocks: [R(180, 150, 18)] }), 'さいごの 大難関！ おふろ 名人に なろう')
  ];
  /* v3 の 見直しで ルール（お題・落とせる数・種類）を 変えた 1〜30 の ステージ。ここだけ ★を 消す（ofuro.js の migrate） */
  /* 2回目（100面）：15・19・28 は お題は そのまま、出る順を「ふくろ」に して 運を へらした（★は 消さない） */
  var CHANGED = [5, 10, 13, 15, 17, 19, 21, 22, 24, 26, 28, 29];
  /* 章（ステージえらびの 見出し）。1章＝10ステージ */
  var CHAPTERS = [
    { name: 'はじめての おふろ', note: '同じ 3つで あわ' },
    { name: 'おもちゃ いっぱい', note: '5種類・れんさ' },
    { name: 'あつあつの おふろ', note: 'お湯が 速くなる' },
    { name: 'いわの おふろ', note: '動かない いわ' },
    { name: 'かめさん', note: '重くて しずむ' },
    { name: 'せんを ぬこう', note: 'あわにすると お湯が へる' },
    { name: 'じゅんばんの おふろ', note: '絵の じゅんばんに あわ' },
    { name: 'しきりの おふろ', note: '板で 分かれた 湯ぶね' },
    { name: 'ひよこを まもれ', note: '消えない ひよこ' },
    { name: 'おふろ 名人', note: 'ぜんぶの しかけ' }
  ];
  /* 31 からの 数字：章の 中で a → b に だんだん きびしく（k＝章の中の 0〜9） */
  var CH_RU = {
    3: { water: [118, 136], rate: [0.12, 0.22], dropW: [0.07, 0.11], grow: [0.008, 0.013] },
    4: { water: [115, 132], rate: [0.12, 0.22], dropW: [0.07, 0.11], grow: [0.008, 0.013] },
    5: { water: [170, 200], rate: [0.6, 1.0], dropW: [0.08, 0.12], grow: [0.008, 0.013], plugEvery: [4, 4], drain: [20, 18] },
    6: { water: [118, 134], rate: [0.13, 0.22], dropW: [0.07, 0.11], grow: [0.008, 0.013] },
    7: { water: [118, 134], rate: [0.13, 0.22], dropW: [0.07, 0.11], grow: [0.008, 0.013] },
    8: { water: [120, 138], rate: [0.13, 0.23], dropW: [0.07, 0.11], grow: [0.008, 0.013] },
    9: { water: [122, 140], rate: [0.15, 0.24], dropW: [0.08, 0.12], grow: [0.009, 0.014] }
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
    if (g.k === 'order') return 'じゅんばん ' + g.n + '回';
    if (g.k === 'chick') return 'ひよこの となりで ' + g.n + '回';
    return g.n + '点';
  }
  function goalShort(g) {
    if (g.k === 'groups') return 'あわ';
    if (g.k === 'type') return NAMES[g.t];
    if (g.k === 'chain') return g.c + 'れんさ';
    if (g.k === 'big') return '4つ以上';
    if (g.k === 'drain') return 'せん';
    if (g.k === 'order') return 'じゅんばん';
    if (g.k === 'chick') return 'ひよこ';
    return '点';
  }
  /* ★：のこった数が ステージごとの 数（s3・s2）以上で ★3・★2、クリアで ★1。
     v2 は どのステージも「30%・12%」だったが、「あわを n回」は 3n個 より 少なくは できないので ★3 が 取れない ステージが あった（v3 で 直した） */
  function stars(left, i) { var s = list[i]; return left >= s.s3 ? 3 : left >= s.s2 ? 2 : 1; }
  window.OfuroStages = { list: list, rules: rules, curve: curve, goalText: goalText, goalShort: goalShort, stars: stars, NAMES: NAMES, COUNT: list.length, CHANGED: CHANGED, CHAPTERS: CHAPTERS, PER_CHAPTER: 10 };
})();
