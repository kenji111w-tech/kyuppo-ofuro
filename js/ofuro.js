/* キュッポのおふろ：画面・操作・記録 */
(function () {
  'use strict';
  var S = window.OfuroSim, T = window.OfuroToys, SND = window.OfuroSound, STG = window.OfuroStages;
  var $ = function (id) { return document.getElementById(id); };
  var K = window.KyuppoBrand = window.KyuppoBrand || {};
  function kyuSay(t, o) { try { var k = window.KyuppoBrand; if (k && k.say) k.say(t, o); } catch (e) {} }

  /* ---------- 記録（ofuro. で始まるキーだけ） ---------- */
  var store = {
    get: function (k, d) { try { var v = localStorage.getItem('ofuro.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem('ofuro.' + k, JSON.stringify(v)); } catch (e) {} }
  };
  var settings = Object.assign({ mute: false, bgm: true, tutDone: false }, store.get('settings', {}));
  function saveSettings() { store.set('settings', settings); }
  function best() { return +store.get('best', 0) || 0; }
  /* ステージの★（ofuro.stars = {"1":3,"2":1,...}。クリアしたステージだけ入る） */
  function starsMap() { var m = store.get('stars', {}); return m && typeof m === 'object' ? m : {}; }
  function starsOf(n) { return +starsMap()[n] || 0; }
  function totalStars() { var m = starsMap(), t = 0; for (var k in m) t += +m[k] || 0; return t; }
  /* ofuro.reach＝ここまでは 遊べる（★を けした ステージが あっても、進んだ ところは そのまま） */
  function reach() { return Math.max(1, +store.get('reach', 1) || 1); }
  function unlocked(n) { return n === 1 || n <= reach() || starsOf(n - 1) > 0 || starsOf(n) > 0; }
  /* つぎに 遊ぶ ステージ＝進んだ ところ（reach）から 先で、まだ ★が ない 最初の ステージ（★を 消した 前の ステージには もどさない） */
  function nextStage() {
    var n; for (n = reach(); n <= STG.COUNT; n++) if (!starsOf(n)) return n;
    for (n = 1; n <= STG.COUNT; n++) if (!starsOf(n)) return n;
    return STG.COUNT;
  }
  /* v3（ステージ 60・見直し）への 引きつぎ：1回だけ。
     見直しで ルールが 変わった ステージ（STG.CHANGED）の ★だけ 消す。前の ★は ofuro.stars.v2 に 丸ごと 残す。
     進んだ ところ（ofuro.reach）は 変えない。消した ステージが あれば ofuro.notice に 書き、ステージえらびで 1回 知らせる */
  var hadRev3 = (+store.get('rev', 0) || 0) >= 3;
  (function migrate() {
    if (hadRev3) return;
    var old = starsMap(), keys = Object.keys(old), top = 0, gone = [];
    if (keys.length) {
      store.set('stars.v2', old);
      keys.forEach(function (k) { if (+old[k] > 0) top = Math.max(top, +k || 0); });
      var m = {};
      keys.forEach(function (k) { if (STG.CHANGED.indexOf(+k) >= 0) { if (+old[k] > 0) gone.push(+k); } else m[k] = old[k]; });
      store.set('stars', m);
      store.set('reach', Math.min(STG.COUNT, Math.max(reach(), top + 1)));
      store.set('notice', { rev: 3, changed: gone.sort(function (a, b) { return a - b; }) });
    }
    store.set('rev', 3);
  })();
  /* ステージが ふえた（60 → 100）お知らせ：前から 遊んでいる 人に 1回だけ。ofuro.count＝前に 見た ステージの 数（★・進んだ ところは 変えない） */
  (function grew() {
    var seen = +store.get('count', hadRev3 ? 60 : STG.COUNT) || 0;
    if (seen < STG.COUNT && Object.keys(starsMap()).length && !store.get('notice', null)) store.set('notice', { rev: 3, changed: [] });
    store.set('count', STG.COUNT);
  })();

  function jstDate(now) {
    var d = new Date((now == null ? Date.now() : now) + 9 * 3600e3);
    return d.toISOString().slice(0, 10);
  }
  function dailySeed(date) { return S.hashStr('kyuppo-ofuro-daily-' + date); }
  function dailyRec() { var r = store.get('daily', null); return r && r.date === jstDate() ? r : null; }

  /* ---------- 画面 ---------- */
  var scr = { title: $('scr-title'), select: $('scr-select'), play: $('scr-play'), result: $('scr-result') };
  var cur = 'title';
  function show(name) {
    for (var k in scr) scr[k].hidden = k !== name;
    cur = name;
    try { if (K.setPlaying) K.setPlaying(name === 'play'); } catch (e) {}
    if (name === 'play') fit();
    if (name === 'title') { fitHero(); refreshTitle(); }
    if (name === 'select') renderSelect();
    bgmSync();
  }

  /* ---------- 音 ---------- */
  function applyMute() {
    SND.setMuted(settings.mute);
    $('btn-sound').textContent = settings.mute ? '音 オフ' : '音 オン';
    $('btn-sound').setAttribute('aria-pressed', String(!settings.mute));
    $('btn-sound2').textContent = settings.mute ? '消音' : '音';
    $('btn-sound2').classList.toggle('off', settings.mute);
    bgmSync();
  }
  function toggleMute() { settings.mute = !settings.mute; saveSettings(); applyMute(); if (!settings.mute) SND.tap(); }
  $('btn-sound').onclick = toggleMute;
  $('btn-sound2').onclick = toggleMute;

  /* ---------- 音楽（BGM）：「あわあわ バスタイム」（audio/bath.m4a・オリジナル） ----------
     タイトル・ステージえらび・おふろ（遊んでいる 間）で 同じ曲が つづく。結果の 画面では しずかに 消える。
     「音 オフ」（ぜんぶ 消す）でも「BGM オフ」でも 鳴らない。遊び方を 開いている 間は 小さく */
  var MUS = window.KyuMusic ? window.KyuMusic.create({
    tracks: { bath: { url: 'audio/bath.m4a', len: 60.952 } }, vol: 0.18, ctx: SND.ctx
  }) : null;
  function bgmSync() {
    if (!MUS) return;
    MUS.setEnabled(!settings.mute && settings.bgm !== false);
    MUS.setTrack(cur === 'result' ? null : 'bath');
    var t = $('tut'); MUS.duck(!!((t && !t.hidden) || performance.now() < fanfareT || (cur === 'play' && sim && sim.over && sim.over !== 'clear')));
  }
  /* ファンファーレ（クリア・自己ベスト）の 間は 曲を 小さく（2.3 秒・設定書 v1） */
  var fanfareT = 0;
  function fanfare() { fanfareT = performance.now() + 2300; bgmSync(); setTimeout(bgmSync, 2350); }
  /* キュッポ（設定書 v1 の 共通リグ）：SVG を <img> で（番号の「1」が 文字に まざらない）。towel＝頭に タオル */
  function kyuImgTag(name, size, towel) {
    var R = window.KyuppoRig; if (!R) return '';
    var svg = R.svg(name, { size: size });
    if (towel) svg = svg.replace('</svg>', '<g stroke="#5A3E2B" stroke-width="3" stroke-linejoin="round"><path d="M30 26 Q60 2 90 26 Q92 36 84 38 Q60 26 36 38 Q28 36 30 26Z" fill="#FFFFFF"/><path d="M78 30 Q96 24 104 36 Q98 44 88 40Z" fill="#FFFFFF"/></g><path d="M44 22 Q60 12 76 22" stroke="#9AD6EA" stroke-width="3" fill="none" stroke-linecap="round"/></svg>');
    return '<img alt="" width="' + size + '" height="' + Math.round(size * 124 / 132) + '" src="data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg) + '">';
  }
  window.__ofuroKyu = kyuImgTag;
  if ($('kw-mark')) $('kw-mark').innerHTML = kyuImgTag('normal', 21);
  if ($('hero-kyu')) $('hero-kyu').innerHTML = kyuImgTag('happy', 74, true);
  function applyBgm() {
    var on = settings.bgm !== false;
    $('btn-bgm').textContent = on ? 'BGM オン' : 'BGM オフ';
    $('btn-bgm').setAttribute('aria-pressed', String(on));
    bgmSync();
  }
  $('btn-bgm').onclick = function () { settings.bgm = settings.bgm === false; saveSettings(); applyBgm(); SND.tap(); };
  applyMute(); applyBgm();

  /* ---------- タイトル ---------- */
  function refreshTitle() {
    $('best-num').textContent = best();
    var r = dailyRec();
    var b = $('btn-daily');
    if (r && r.done) { b.classList.add('done'); $('daily-sub').textContent = '今日の記録 ' + r.score + '点・あしたまた'; }
    else if (r && r.started) { b.classList.add('done'); $('daily-sub').textContent = '今日はもう遊んだよ・あしたまた'; }
    else { b.classList.remove('done'); $('daily-sub').textContent = '日替わり・1日1回'; }
    var ts = totalStars();
    $('stage-sub').textContent = '★ ' + ts + ' / ' + STG.COUNT * 3 + '　つぎは ' + nextStage();
  }

  /* ---------- ステージえらび ---------- */
  /* 1ページ＝2章（20ステージ）。章ごとに 見出し（章の名前・新しい しかけ） */
  var PAGE = 20, selPage = -1;
  function pageCount() { return Math.ceil(STG.COUNT / PAGE); }
  function pageOf(n) { return Math.floor((n - 1) / PAGE); }
  function renderSelect(keep) {
    var html = '', nx = nextStage(), pc = pageCount(), per = STG.PER_CHAPTER;
    if (!keep || selPage < 0) selPage = pageOf(nx);
    selPage = Math.max(0, Math.min(pc - 1, selPage));
    var a = selPage * PAGE + 1, z = Math.min(STG.COUNT, a + PAGE - 1);
    for (var n = a; n <= z; n++) {
      if ((n - 1) % per === 0) {
        var ci = (n - 1) / per, ch = STG.CHAPTERS[ci] || { name: '', note: '' }, cs = 0;
        for (var q = n; q < n + per; q++) cs += starsOf(q);
        html += (n > a ? '</div>' : '') + '<h3 class="sel-ch"><b>' + (ci + 1) + '</b><span>' + ch.name + '</span><small>' + ch.note + '</small><em>★' + cs + '/' + per * 3 + '</em></h3><div class="sel-row">';
      }
      var st = starsOf(n), lk = !unlocked(n), cls = lk ? 'lock' : st ? 'clear' : n === nx ? 'next' : '';
      var star = st ? '★★★'.slice(0, st) + '<span class="no">' + '★★★'.slice(st) + '</span>' : '';
      html += '<button class="' + cls + '" data-n="' + n + '"' + (lk ? ' aria-disabled="true"' : '') + ' aria-label="ステージ' + n + (st ? ' ★' + st : lk ? ' まだ' : '') + '">' + n + '<i>' + star + '</i>' + (n === nx && !lk ? '<span class="sel-kyu" aria-hidden="true">' + kyuImgTag('normal', 34, true) + '</span>' : '') + '</button>';
    }
    $('sel-grid').innerHTML = html + '</div>';
    $('sel-stars').textContent = '★ ' + totalStars();
    $('sel-page').textContent = a + '〜' + z;
    $('sel-prev').disabled = selPage <= 0; $('sel-next').disabled = selPage >= pc - 1;
    var dots = ''; for (var i = 0; i < pc; i++) dots += '<i class="' + (i === selPage ? 'on' : '') + '"></i>';
    $('sel-dots').innerHTML = dots;
    var nt = store.get('notice', null), box = $('sel-notice');
    if (nt && nt.rev) {
      $('sel-notice-text').textContent = 'ステージが ' + STG.COUNT + ' に ふえました。' + (nt.changed && nt.changed.length
        ? '作りなおした ' + nt.changed.join('・') + ' は ★を もう一度 あつめてね（進んだ ところは そのまま）。' : 'これまでの ★は そのままです。');
      box.hidden = false;
    } else box.hidden = true;
  }
  $('sel-prev').onclick = function () { selPage--; SND.tap(); renderSelect(true); };
  $('sel-next').onclick = function () { selPage++; SND.tap(); renderSelect(true); };
  $('sel-notice-ok').onclick = function () { try { localStorage.removeItem('ofuro.notice'); } catch (e) {} $('sel-notice').hidden = true; SND.tap(); };
  $('sel-grid').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    var n = +b.getAttribute('data-n');
    if (!unlocked(n)) { kyuSay('まえのステージを クリアしてね'); return; }
    SND.tap(); start('stage', n);
  });

  /* ---------- ゲーム ---------- */
  var sim = null, mode = 'normal', stageNo = 0, held = false, warned = 0, endTimer = 0, lastResult = null;
  var cv = $('cv'), cx = cv.getContext('2d'), view = { s: 1, dpr: 1 };
  var events = {
    plop: function (a, k) { SND.plop(k); },
    drop: function () { SND.drop(); },
    drain: function () { SND.drain(); },
    pop: function (n, chain, pts, x, y) { fxPop(n, chain, x, y); SND.pop(n, chain); if (chain > 1) SND.chain(chain); if (chain === 3) kyuSay('3れんさ！ あわあわ〜', { pos: 'top', ms: 1800 }); },
    faucet: function () { SND.faucet(); },
    over: function (why) {
      if (why === 'clear') { SND.best(); fanfare(); showWarn('クリア！', 0, 'good'); kyuSay('クリア！ いいおふろ〜', { pos: 'top', ms: 1500 }); }
      else { SND.over(); bgmSync(); }
      endTimer = setTimeout(function () { finish(why); }, why === 'clear' ? 1100 : 900);
    }
  };

  function start(m, n) {
    clearTimeout(endTimer);
    mode = m || 'normal';
    stageNo = mode === 'stage' ? Math.max(1, Math.min(STG.COUNT, n || nextStage())) : 0;
    var seed;
    if (mode === 'daily') {
      var date = jstDate();
      seed = dailySeed(date);
      store.set('daily', { date: date, started: true, done: false, score: 0 });
    } else {
      seed = ((Date.now() ^ Math.floor(Math.random() * 4294967296)) >>> 0) || 7;
    }
    if (window.__ofuroSeed) seed = window.__ofuroSeed >>> 0;
    sim = new S.Sim({ seed: seed, events: events, rules: mode === 'stage' ? STG.rules(stageNo - 1) : null });
    held = false; warned = 0; fxClear();
    $('mode-tag').textContent = mode === 'daily' ? '今日の1回 ' + jstDate().slice(5).replace('-', '/') : mode === 'stage' ? '' : 'エンドレス';
    $('warn').className = 'warn';
    $('goalbar').hidden = mode !== 'stage';
    show('play');
    updateHud(true);
    if (mode === 'stage') {
      var sd = STG.list[stageNo - 1];
      showWarn('お題：' + STG.goalText(sd.goal), 1800, 'info');
      if (sd.tip) kyuSay(sd.tip, { ms: 2600 });
    }
    window.__ofuroStartedAt = performance.now();
  }

  function finish(why) {
    if (!sim) return;
    var sc = sim.score, prev = best(), nb = mode !== 'stage' && sc > prev && sc > 0, stars = 0, prevStars = 0;
    if (nb) store.set('best', sc);
    if (mode === 'daily') store.set('daily', { date: jstDate(), started: true, done: true, score: sc });
    if (mode === 'stage') {
      prevStars = starsOf(stageNo);
      if (why === 'clear') {
        stars = STG.stars(sim.left(), stageNo - 1);
        if (stars > prevStars) { var m = starsMap(); m[stageNo] = stars; store.set('stars', m); }
        if (stageNo + 1 > reach()) store.set('reach', Math.min(STG.COUNT, stageNo + 1));
      }
    }
    lastResult = { score: sc, why: why, mode: mode, stage: stageNo, stars: stars, prevStars: prevStars, newBest: nb, drops: sim.drops, left: sim.left(), pops: sim.pops, maxChain: sim.maxChain, date: jstDate(), best: Math.max(prev, sc) };
    try { lastResult.snap = snapshot(); } catch (e) { lastResult.snap = null; }
    renderResult();
    show('result');
    if (nb) setTimeout(function () { if (cur === 'result') { SND.best(); fanfare(); } }, 450);
    if (why !== 'clear') kyuSay(nb ? '自己ベスト更新！ いいおふろだった〜' : why === 'water' ? 'あふれちゃった！ もう一回？' : why === 'quit' ? 'また入りにきてね' : why === 'drops' ? 'おもちゃが なくなっちゃった！ もう一回？' : why === 'chick' ? 'ひよこが 出ちゃった！ 山を 低くしよう' : 'はみ出しちゃった！ つぎはいける');
  }

  function rankOf(s) {
    if (s >= 4000) return ['S', 'あわあわ名人'];
    if (s >= 2500) return ['A', 'ごくらく'];
    if (s >= 1400) return ['B', 'いい湯だな'];
    if (s >= 600) return ['C', 'ぽかぽか'];
    return ['D', 'ぬるめ'];
  }

  function renderResult() {
    var r = lastResult, rk = rankOf(r.score), stg = r.mode === 'stage';
    $('res-mode').textContent = r.mode === 'daily' ? '今日の1回（' + r.date.slice(5).replace('-', '/') + '）' : stg ? 'ステージ ' + r.stage + '：' + STG.goalText(STG.list[r.stage - 1].goal) : 'エンドレス';
    $('res-reason').textContent = reasonText(r.why);
    $('res-reason').classList.toggle('good', r.why === 'clear');
    var n = $('res-num'); n.textContent = r.score;
    n.style.animation = 'none'; void n.offsetWidth; n.style.animation = '';
    if (stg) $('res-grade').innerHTML = '<span class="stars">' + starText(r.stars) + '</span>' +
      (r.stars && r.stars < 3 ? '<small class="star-rule">' + (r.stars < 2 ? '★★ は のこり ' + STG.list[r.stage - 1].s2 + '・' : '') + '★★★ は のこり ' + STG.list[r.stage - 1].s3 + ' 以上</small>' : '');
    else $('res-grade').innerHTML = '<b>' + rk[0] + '</b><span>' + rk[1] + '</span>';
    $('res-grade').hidden = stg && r.why !== 'clear';
    $('res-newbest').hidden = !(r.newBest || (stg && r.stars > r.prevStars && r.prevStars > 0));
    $('res-newbest').textContent = stg ? '★ 記録更新' : '自己ベスト更新';
    $('res-stats').innerHTML = stg
      ? '<div><b>' + r.drops + '</b><span>落とした</span></div><div><b>' + r.left + '</b><span>のこり</span></div><div><b>' + r.pops + '</b><span>あわにした</span></div><div><b>' + r.maxChain + '</b><span>最大れんさ</span></div>'
      : '<div><b>' + r.drops + '</b><span>落とした</span></div><div><b>' + r.pops + '</b><span>あわにした</span></div><div><b>' + r.maxChain + '</b><span>最大れんさ</span></div><div><b>' + r.best + '</b><span>自己ベスト</span></div>';
    $('btn-retry').textContent = stg ? (r.why === 'clear' ? (r.stage < STG.COUNT ? 'つぎのステージ' : 'もう一回') : 'もう一回') : r.mode === 'daily' ? 'エンドレスで もう一回' : 'もう一回';
    $('btn-select').hidden = !stg; $('btn-title').hidden = stg;
    // 結果の キュッポ（頭に タオル）：★3／自己ベスト＝えっへん・クリア／A 以上＝うれしい・中断＝ふつう・ほか＝ウインク（つぎは いける）
    var kf = (stg && r.why === 'clear' && r.stars >= 3) || r.newBest ? 'proud' : (stg && r.why === 'clear') || (!stg && (rk[0] === 'S' || rk[0] === 'A')) ? 'happy' : r.why === 'quit' ? 'normal' : 'wink';
    var rk2 = $('res-kyu'); rk2.innerHTML = kyuImgTag(kf, 92, true); rk2.setAttribute('data-face', kf);
    rk2.className = 'res-kyu' + (kf === 'proud' || kf === 'happy' ? ' cheer' : '');
  }
  function starText(k) { return '★★★'.slice(0, k) + '<s>' + '★★★'.slice(k) + '</s>'; }
  function reasonText(w) {
    return w === 'clear' ? 'クリア！' : w === 'water' ? 'お湯があふれた' : w === 'stack' ? 'ふちから はみ出した' : w === 'chick' ? 'ひよこが ふちから 出た' : w === 'drops' ? 'おもちゃが なくなった' : 'ここまで';
  }

  /* ---------- 画面の大きさ ---------- */
  function fit() {
    var st = $('stage'), w = st.clientWidth, h = st.clientHeight - (parseFloat(getComputedStyle(st).paddingBottom) || 0);
    if (!w || !h) return;
    var s = Math.min(w / S.W, h / S.VIEW_H);
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.style.width = Math.round(S.W * s) + 'px'; cv.style.height = Math.round(S.VIEW_H * s) + 'px';
    cv.width = Math.round(S.W * s * dpr); cv.height = Math.round(S.VIEW_H * s * dpr);
    view.s = s; view.dpr = dpr;
    [fxc, fwc].forEach(function (f) {
      f.style.width = cv.style.width; f.style.height = cv.style.height; f.width = cv.width; f.height = cv.height;
      f.style.left = cv.offsetLeft + 'px'; f.style.top = cv.offsetTop + 'px';
    });
    // 湯ぶねのまわりにも同じタイルを続ける
    var cw = S.W * s, ch = S.VIEW_H * s, left = (w - cw) / 2, top = (h - ch) / 2;
    st.style.backgroundSize = (36 * s) + 'px ' + (36 * s) + 'px';
    st.style.backgroundPosition = (left - 1 * s) + 'px ' + (top + 5 * s) + 'px';
  }
  window.addEventListener('resize', function () { if (cur === 'play') fit(); if (cur === 'title') fitHero(); });

  /* ---------- 操作（なぞって狙う・はなすと落ちる） ---------- */
  function worldX(e) { var r = cv.getBoundingClientRect(); return (e.clientX - r.left) / view.s; }
  var stage = $('stage');
  stage.addEventListener('pointerdown', function (e) {
    if (!sim || sim.over) return;
    e.preventDefault();
    held = true; sim.aiming = true; sim.setAim(worldX(e));
    try { stage.setPointerCapture(e.pointerId); } catch (er) {}
  });
  stage.addEventListener('pointermove', function (e) {
    if (!sim || sim.over) return;
    if (held || e.pointerType === 'mouse') sim.setAim(worldX(e));
  });
  function release(e) {
    if (!held || !sim) return;
    held = false; sim.aiming = false;
    if (e && e.type === 'pointercancel') return;
    sim.setAim(worldX(e));
    sim.drop();
    updateHud();
  }
  stage.addEventListener('pointerup', release);
  stage.addEventListener('pointercancel', release);
  stage.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  window.addEventListener('keydown', function (e) {
    if (cur !== 'play' || !sim) return;
    if (e.key === 'ArrowLeft') sim.setAim(sim.aimX - 18);
    else if (e.key === 'ArrowRight') sim.setAim(sim.aimX + 18);
    else if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowDown') { e.preventDefault(); sim.drop(); }
  });

  /* ---------- HUD ---------- */
  var nextCv = $('next-cv'), nx = nextCv.getContext('2d'), hudScore = -1, hudNext = -1, hudChain = -1;
  function updateHud(force) {
    if (!sim) return;
    if (force || hudScore !== sim.score) { hudScore = sim.score; $('score').textContent = sim.score; }
    if (force || hudChain !== sim.chain) { hudChain = sim.chain; $('chain').textContent = sim.chain > 1 ? sim.chain + 'れんさ' : ''; }
    var n = sim.next(), pl = sim.plugAt(1), nk = n + (pl ? 100 : 0);
    if (force || hudNext !== nk) {
      hudNext = nk; nx.clearRect(0, 0, 88, 88);
      var r = T.TYPES[n].r; nx.save(); nx.translate(44, 46); var k = 30 / r; nx.scale(k * 1.0, k * 1.0); T.draw(nx, n, 0, 0); if (pl) T.drawPlug(nx, 0, 0, r); nx.restore();
    }
    if (mode === 'stage') {
      var g = sim.rules.goal, v = Math.min(g.n, sim.goalValue()), left = sim.left();
      var key = v + '/' + left;
      if (force || hudGoal !== key) {
        hudGoal = key;
        $('goal-no').textContent = stageNo;
        $('goal-text').textContent = STG.goalText(g);
        var gc = $('goal-cv'); gc.hidden = g.k !== 'order';
        if (g.k === 'order') { // じゅんばん：いま あわにする おもちゃ（大きく）→ その つぎ（小さく・うすく）
          var q = gc.getContext('2d'), t0 = sim.orderNext(0), t1 = sim.orderNext(1), done = sim.orderN >= g.n, last = sim.orderN >= g.n - 1;
          q.clearRect(0, 0, 140, 60);
          if (!done) {
            q.save(); q.translate(32, 31); q.scale(25 / T.TYPES[t0].r, 25 / T.TYPES[t0].r); T.draw(q, t0, 0, 0); q.restore();
            if (!last) {
              q.strokeStyle = '#24384A'; q.lineWidth = 5; q.lineCap = 'round'; q.lineJoin = 'round'; q.beginPath(); q.moveTo(68, 20); q.lineTo(79, 31); q.lineTo(68, 42); q.stroke();
              q.save(); q.globalAlpha = 0.6; q.translate(111, 33); q.scale(18 / T.TYPES[t1].r, 18 / T.TYPES[t1].r); T.draw(q, t1, 0, 0); q.restore();
            }
          }
          gc.setAttribute('aria-label', done ? '' : 'いまは ' + STG.NAMES[t0] + (last ? '' : '、つぎは ' + STG.NAMES[t1]));
        }
        $('goal-prog').textContent = g.k === 'score' ? v + '' : v + '/' + g.n;
        $('goal-prog').classList.toggle('done', v >= g.n);
        $('goal-left').textContent = left;
        $('goal-left').parentNode.classList.toggle('low', left <= 5);
      }
    }
  }
  var hudGoal = '';
  var warnTimer = 0;
  function showWarn(text, ms, kind) {
    var w = $('warn'); w.textContent = text; w.className = 'warn on' + (kind ? ' ' + kind : '');
    clearTimeout(warnTimer); if (ms) warnTimer = setTimeout(function () { w.className = 'warn'; }, ms);
  }

  /* ---------- ループ ---------- */
  var last = 0, acc = 0, STEP = 1 / 240;
  var hero = { cv: $('hero-cv'), sim: null, s: 1, dpr: 1, timer: 0 };
  function frame(ts) {
    requestAnimationFrame(frame);
    var dt = last ? Math.min(0.05, (ts - last) / 1000) : 0; last = ts;
    if (document.hidden) return;
    if (cur === 'play' && sim) {
      acc += dt;
      var n = 0;
      while (acc >= STEP && n < 14) { sim.step(STEP); acc -= STEP; n++; }
      if (n >= 14) acc = 0;
      drawPlay();
      drawFx(dt);
      updateHud();
      // 注意の表示
      var md = sim.maxDanger();
      if (!sim.over) {
        if ($('warn').classList.contains('info') && sim.t < 1.8) { /* お題の表示中 */ }
        else if (sim.warnWater > 0.25) { showWarn('あふれそう！'); if (!warned) { warned = 1; SND.warn(); } }
        else if (md > 0.05) { showWarn('はみ出してる！ ' + Math.max(0, S.DANGER_T - md).toFixed(1)); if (warned < 2) { warned = 2; SND.warn(); } }
        else if (warned) { warned = 0; $('warn').className = 'warn'; }
      } else if (sim.over !== 'clear') showWarn(sim.over === 'water' ? 'あふれた！' : sim.over === 'drops' ? 'おもちゃが なくなった' : sim.over === 'chick' ? 'ひよこが 出ちゃった！' : 'はみ出した！');
    } else if (cur === 'title' && hero.sim) {
      stepHero(dt);
    }
  }
  function drawPlay() {
    var k = view.s * view.dpr;
    cx.setTransform(k, 0, 0, k, 0, -S.VIEW_TOP * k);
    sim.render(cx, { held: sim.over ? null : sim.current() });
  }
  /* ---------- 手ざわり（見た目だけ）：あわ → 水面が きらっ・れんさ → 湯気と ほんのり あたたかい色 ---------- */
  var fxc = $('fx'), fxx = fxc.getContext('2d'), fwc = $('fxw'), fwx = fwc.getContext('2d');
  var FX = { glints: [], rings: [], steam: [], warm: 0, warmMax: 0, pops: 0, chains: 0 };
  var WARM_T = 2.4; // ぬくもりが 消えるまでの秒
  function reducedMotion() { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }
  function fxClear() { FX.glints.length = 0; FX.rings.length = 0; FX.steam.length = 0; FX.warm = 0; FX.warmMax = 0; if (fxc.width) { fxx.clearRect(0, 0, fxc.width, fxc.height); fwx.clearRect(0, 0, fwc.width, fwc.height); } }
  function fxPop(n, chain, x, y) {
    if (!sim) return;
    var still = reducedMotion(), i, gx;
    x = Math.max(S.TL + 10, Math.min(S.TR - 10, x == null ? S.W / 2 : x));
    FX.pops++;
    FX.rings.push({ x: x, t: 0, life: 0.9, w: 40 + n * 6 });
    for (i = 0; i < 7 + Math.min(5, n); i++) {
      gx = x + (i - 3) * 13 + (i * 37 % 9) - 4;
      if (gx < S.TL + 6 || gx > S.TR - 6) continue;
      FX.glints.push({ x: gx, t: -i * 0.035, life: 0.8, s: 8 + (i * 7 % 6), vx: still ? 0 : (gx - x) * 0.9 });
    }
    if (chain > 1) {
      FX.chains++;
      for (i = 0; i < Math.min(12, 3 + chain * 2); i++) {
        gx = Math.max(S.TL + 14, Math.min(S.TR - 14, x + (i % 2 ? 1 : -1) * (8 + i * 11)));
        FX.steam.push({ x: gx, t: -i * 0.07, life: 1.6, r: 10 + (i * 5 % 9), drift: ((i * 13) % 7 - 3) * 4 });
      }
      FX.warmMax = Math.min(0.9, 0.55 + 0.1 * chain);
      FX.warm = WARM_T;
    }
  }
  function star4(c, x, y, s) {
    c.beginPath(); c.moveTo(x, y - s); c.quadraticCurveTo(x, y, x + s, y); c.quadraticCurveTo(x, y, x, y + s);
    c.quadraticCurveTo(x, y, x - s, y); c.quadraticCurveTo(x, y, x, y - s); c.fill();
  }
  function drawFx(dt) {
    var c = fxx, k = view.s * view.dpr, still = reducedMotion(), i, a, p;
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, fxc.width, fxc.height);
    if (FX.wDrawn) { fwx.setTransform(1, 0, 0, 1, 0, 0); fwx.clearRect(0, 0, fwc.width, fwc.height); FX.wDrawn = false; }
    if (!sim || (!FX.glints.length && !FX.rings.length && !FX.steam.length && FX.warm <= 0)) return;
    c.setTransform(k, 0, 0, k, 0, -S.VIEW_TOP * k);
    // ほんのり あたたかい色（お湯の中だけ・だんだん消える。soft-light で 下の水色に なじませる）
    if (FX.warm > 0) {
      FX.warm = Math.max(0, FX.warm - dt);
      FX.wDrawn = true;
      c = fwx; c.setTransform(k, 0, 0, k, 0, -S.VIEW_TOP * k);
      a = FX.warmMax * Math.min(1, FX.warm / (WARM_T * 0.7));
      c.save(); c.beginPath(); c.moveTo(S.TL, S.FLOOR);
      for (var x = S.TL; x <= S.TR; x += 6) c.lineTo(x, sim.surfaceAt(x));
      c.lineTo(S.TR, S.FLOOR - 30); c.quadraticCurveTo(S.TR, S.FLOOR, S.TR - 30, S.FLOOR); c.lineTo(S.TL + 30, S.FLOOR); c.quadraticCurveTo(S.TL, S.FLOOR, S.TL, S.FLOOR - 30);
      c.closePath();
      var g = c.createLinearGradient(0, sim.level, 0, S.FLOOR);
      g.addColorStop(0, 'rgba(255,150,60,' + a.toFixed(3) + ')'); g.addColorStop(0.5, 'rgba(255,120,90,' + (a * 0.7).toFixed(3) + ')'); g.addColorStop(1, 'rgba(255,110,110,' + (a * 0.35).toFixed(3) + ')');
      c.fillStyle = g; c.fill(); c.restore();
      c = fxx;
    }
    // 水面の きらめき（光の すじ が 左右に広がる）
    for (i = FX.rings.length - 1; i >= 0; i--) {
      p = FX.rings[i]; p.t += dt; if (p.t >= p.life) { FX.rings.splice(i, 1); continue; }
      var q = p.t / p.life, half = still ? p.w * 0.5 : p.w * (0.3 + q * 1.1);
      c.globalAlpha = (1 - q) * 0.95; c.strokeStyle = '#FFF6C8'; c.shadowColor = 'rgba(255,200,80,.8)'; c.shadowBlur = 6; c.lineWidth = still ? 3 : 4 - q * 2; c.lineCap = 'round';
      c.beginPath();
      for (var xx = Math.max(S.TL, p.x - half), first = true; xx <= Math.min(S.TR, p.x + half); xx += 4) {
        var yy = sim.surfaceAt(xx) - 1; if (first) { c.moveTo(xx, yy); first = false; } else c.lineTo(xx, yy);
      }
      c.stroke();
    }
    // きらっと光る 星
    c.fillStyle = '#FFFBE0';
    for (i = FX.glints.length - 1; i >= 0; i--) {
      p = FX.glints[i]; p.t += dt; if (p.t >= p.life) { FX.glints.splice(i, 1); continue; }
      if (p.t < 0) continue;
      q = p.t / p.life; p.x += p.vx * dt;
      var sz = p.s * (still ? 1 : Math.sin(Math.min(1, q * 1.4) * Math.PI));
      c.globalAlpha = still ? (1 - q) : Math.min(1, (1 - q) * 1.6);
      c.shadowColor = 'rgba(255,184,40,.95)'; c.shadowBlur = 8;
      star4(c, p.x, sim.surfaceAt(p.x) - 3 - (still ? 0 : q * 6), Math.max(0.5, sz));
    }
    c.shadowBlur = 0;
    // 湯気（れんさのとき・ふわっと上がって消える）
    for (i = FX.steam.length - 1; i >= 0; i--) {
      p = FX.steam[i]; p.t += dt; if (p.t >= p.life) { FX.steam.splice(i, 1); continue; }
      if (p.t < 0) continue;
      q = p.t / p.life;
      var sy = sim.surfaceAt(p.x) - 6 - (still ? 10 : q * 90), sx = p.x + (still ? 0 : Math.sin(q * 3 + p.drift) * 6 + p.drift * q);
      c.globalAlpha = (still ? 0.45 : 0.55) * Math.sin(Math.min(1, q * 1.2) * Math.PI) ;
      c.fillStyle = '#FFFFFF'; c.shadowColor = 'rgba(110,140,160,.45)'; c.shadowBlur = 10;
      c.beginPath(); c.arc(sx, sy, p.r * (still ? 1 : 0.7 + q * 0.8), 0, Math.PI * 2); c.fill();
    }
    c.globalAlpha = 1; c.shadowBlur = 0;
  }

  function snapshot() {
    drawPlay();
    var c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height;
    c.getContext('2d').drawImage(cv, 0, 0);
    return c;
  }

  /* タイトルの湯ぶね（お手本：勝手に落ちて、消える） */
  function fitHero() {
    var c = hero.cv, box = c.parentNode, w = box.clientWidth, h = box.clientHeight;
    if (!w || !h) return;
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
    c.style.width = w + 'px'; c.style.height = h + 'px';
    hero.s = Math.min(w / S.W, h / 430); hero.dpr = dpr; hero.w = w; hero.h = h;
    if (!hero.sim) {
      hero.sim = new S.Sim({ seed: 20261214, demo: true });
      hero.sim.base += 60 * S.TUBW;
      [[0, 90], [2, 160], [1, 230], [3, 290], [4, 120], [0, 250]].forEach(function (p) { hero.sim.add(p[0], p[1], 380 + Math.random() * 30); });
    }
  }
  function stepHero(dt) {
    var h = hero.sim; if (!h || !hero.w) return;
    for (var i = 0; i < 4; i++) h.step(dt / 4);
    hero.timer -= dt;
    if (hero.timer <= 0) {
      hero.timer = 2.2;
      if (h.toys.length > 8) { // 古いものから あわにする
        var a = h.toys[0]; if (a.pop < 0) { a.pop = 0; }
      } else { h.aimX = 70 + h.rand() * 220; h.cool = 0; h.drop(); }
    }
    var c = hero.cv.getContext('2d'), k = hero.s * hero.dpr;
    var ox = (hero.w / hero.s - S.W) / 2;
    c.setTransform(k, 0, 0, k, ox * k, -(S.FLOOR + 40 - hero.h / hero.s) * k);
    c.clearRect(-ox, 0, S.W + ox * 2, 800);
    h.render(c, { bg: false });
  }

  /* ---------- 遊び方（3ステップ） ---------- */
  var TUT = [
    { t: '左右に動かして、はなす', p: '指で湯ぶねの上をなぞると、おもちゃが左右に動きます。はなすと ぽちゃん と落ちます。' },
    { t: '同じ3つで あわになる', p: '同じおもちゃが 3つ くっつくと、あわになって消えます。続けて消えると れんさ。消すたびに 次のおもちゃが少し大きくなります。' },
    { t: 'あふれる前に お題をクリア', p: 'お湯は だんだん ふえて、消しても へりません。赤い線をこえるか、ふちより上に2秒はみ出すと おしまい。ステージは お題をクリアで つぎへ。' }
  ];
  var tutStep = 0, tutThen = null, tutT0 = 0, tutRaf = 0;
  function openTutorial(then) {
    tutStep = 0; tutThen = then || null;
    $('tut').hidden = false; bgmSync();
    renderTut();
    cancelAnimationFrame(tutRaf); tutT0 = performance.now(); tutRaf = requestAnimationFrame(drawTut);
  }
  function closeTutorial(go) {
    $('tut').hidden = true; cancelAnimationFrame(tutRaf); bgmSync();
    settings.tutDone = true; saveSettings();
    var f = tutThen; tutThen = null;
    if (go) { if (f === 'select') show('select'); else start(f || 'normal'); }
  }
  function renderTut() {
    var s = TUT[tutStep];
    $('tut-title').textContent = s.t; $('tut-text').textContent = s.p;
    $('tut-dots').innerHTML = TUT.map(function (_, i) { return '<i class="' + (i === tutStep ? 'on' : '') + '">' + (i + 1) + '</i>'; }).join('');
    $('tut-next').textContent = tutStep === TUT.length - 1 ? 'はじめる' : 'つぎへ';
  }
  function drawTut(ts) {
    tutRaf = requestAnimationFrame(drawTut);
    var c = $('tut-cv').getContext('2d'), t = (ts - tutT0) / 1000;
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, 560, 300);
    c.fillStyle = '#E9F5F7'; c.fillRect(0, 0, 560, 300);
    var wl = 200 + Math.sin(t * 2) * 3;
    function water(level) {
      c.fillStyle = 'rgba(92,200,226,.5)'; c.beginPath(); c.moveTo(0, 300);
      for (var x = 0; x <= 560; x += 10) c.lineTo(x, level + Math.sin(x * 0.03 + t * 2.5) * 4);
      c.lineTo(560, 300); c.closePath(); c.fill();
      c.strokeStyle = '#fff'; c.lineWidth = 4; c.beginPath();
      for (x = 0; x <= 560; x += 10) { var y = level + Math.sin(x * 0.03 + t * 2.5) * 4; if (x) c.lineTo(x, y); else c.moveTo(x, y); } c.stroke();
    }
    if (tutStep === 0) {
      var ph = (t % 2.4) / 2.4, hx = 280 + Math.sin(t * 1.3) * 150, y;
      if (ph < 0.55) y = 70; else y = Math.min(190, 70 + (ph - 0.55) * 900);
      c.strokeStyle = 'rgba(36,56,74,.35)'; c.setLineDash([6, 8]); c.lineWidth = 3; c.beginPath(); c.moveTo(hx, 100); c.lineTo(hx, 200); c.stroke(); c.setLineDash([]);
      T.draw(c, 0, hx, y, 34, Math.sin(t * 2) * 0.1);
      water(wl);
      if (ph < 0.55) { // 指
        c.fillStyle = 'rgba(255,255,255,.9)'; c.strokeStyle = T.INK; c.lineWidth = 3;
        c.beginPath(); c.ellipse(hx + 14, 36, 13, 17, -0.3, 0, Math.PI * 2); c.fill(); c.stroke();
        c.fillStyle = T.INK; c.font = '900 26px sans-serif'; c.textAlign = 'center'; c.fillText('⇠  ⇢', hx, 26);
      }
    } else if (tutStep === 1) {
      var p = (t % 2.6) / 2.6, gone = p > 0.55;
      [[200, 0], [262, 0.2], [326, -0.1]].forEach(function (q, i) {
        var sc = gone ? Math.max(0, 1 - (p - 0.55) * 5) : 1;
        if (sc > 0) { c.globalAlpha = sc; T.draw(c, 0, q[0], 190 + Math.sin(t * 2 + i) * 4, 32, q[1], 1 + (1 - sc) * 0.3); c.globalAlpha = 1; }
      });
      T.draw(c, 3, 90, 188 + Math.sin(t * 2.2) * 4, 34, 0.05);
      T.draw(c, 4, 460, 192 + Math.sin(t * 1.8) * 4, 30, -0.05);
      water(wl);
      if (gone) {
        for (var i = 0; i < 14; i++) {
          var bx = 200 + (i * 37 % 130), by = 200 - (p - 0.55) * 300 - (i * 23 % 60), br = 6 + (i * 7 % 10);
          c.fillStyle = 'rgba(255,255,255,.7)'; c.strokeStyle = '#fff'; c.lineWidth = 2;
          c.beginPath(); c.arc(bx, by, br, 0, Math.PI * 2); c.fill(); c.stroke();
        }
        c.fillStyle = '#E0471F'; c.font = '900 30px sans-serif'; c.textAlign = 'center'; c.fillText('+90', 262, 110);
      }
    } else {
      var lv = 210 - ((t % 3) / 3) * 160;
      [[150, 1], [250, 2], [350, 3], [430, 1]].forEach(function (q, i) { T.draw(c, q[1], q[0], lv - 6 + Math.sin(t * 2 + i) * 4, 30, 0); });
      water(lv);
      c.strokeStyle = '#F0604F'; c.lineWidth = 5; c.setLineDash([14, 10]); c.beginPath(); c.moveTo(0, 60); c.lineTo(560, 60); c.stroke(); c.setLineDash([]);
      c.fillStyle = '#F0604F'; c.font = '900 22px sans-serif'; c.textAlign = 'left'; c.fillText('ここをこえたら おしまい', 14, 44);
    }
  }
  $('tut-next').onclick = function () {
    if (tutStep < TUT.length - 1) { tutStep++; renderTut(); } else closeTutorial(true);
  };
  $('tut-skip').onclick = function () { closeTutorial(!!tutThen); };

  /* ---------- 結果を画像で保存 ---------- */
  var kyuImg = new Image(); kyuImg.src = 'img/kyuppo.svg';
  function makeCard() {
    var r = lastResult, W = 720, H = 960, c = document.createElement('canvas');
    c.width = W; c.height = H;
    var g = c.getContext('2d');
    g.fillStyle = '#DDF1F4'; g.fillRect(0, 0, W, H);
    g.strokeStyle = '#C3E2E8'; g.lineWidth = 3; g.beginPath();
    for (var y = 0; y < H; y += 60) { g.moveTo(0, y); g.lineTo(W, y); }
    for (var x = 0; x < W; x += 60) { g.moveTo(x, 0); g.lineTo(x, H); }
    g.stroke();
    if (r.snap) { // 終わったときの湯ぶね
      try {
        g.save(); g.globalAlpha = 0.95;
        var sw = 330, sh = sw * r.snap.height / r.snap.width;
        g.drawImage(r.snap, W - sw - 30, H - sh - 90, sw, sh); g.restore();
      } catch (e) {}
    }
    g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillStyle = '#24384A';
    g.font = '900 64px "Hiragino Sans","Noto Sans JP",sans-serif'; g.fillText('キュッポのおふろ', 48, 118);
    g.font = '700 30px "Hiragino Sans","Noto Sans JP",sans-serif'; g.fillStyle = '#4A5672';
    g.fillText((r.mode === 'daily' ? '今日の1回 ' : r.mode === 'stage' ? 'ステージ ' + r.stage + (r.why === 'clear' ? ' クリア ' : ' ') : 'エンドレス ') + r.date.replace(/-/g, '/'), 50, 172);
    g.fillStyle = '#24384A'; g.font = '800 170px "DIN Alternate","Bahnschrift","Roboto Condensed",sans-serif';
    g.fillText(String(r.score), 42, 350);
    var sw2 = g.measureText(String(r.score)).width;
    g.font = '800 40px "Hiragino Sans","Noto Sans JP",sans-serif'; g.fillText('点', 52 + sw2, 350);
    var rk = rankOf(r.score);
    g.fillStyle = '#FFFFFF'; g.strokeStyle = '#24384A'; g.lineWidth = 4;
    g.beginPath(); if (g.roundRect) g.roundRect(48, 430, 300, 96, 20); else g.rect(48, 430, 300, 96); g.fill(); g.stroke();
    if (r.mode === 'stage') {
      g.font = '900 60px sans-serif'; g.fillStyle = '#E8B400'; g.fillText('★★★'.slice(0, r.stars), 70, 500);
      g.fillStyle = '#C8D3DA'; g.fillText('★★★'.slice(r.stars), 70 + g.measureText('★★★'.slice(0, r.stars)).width, 500);
    } else {
      g.fillStyle = '#24384A'; g.font = '900 64px sans-serif'; g.fillText(rk[0], 70, 501);
      g.font = '800 32px "Hiragino Sans","Noto Sans JP",sans-serif'; g.fillText(rk[1], 140, 492);
    }
    if (r.newBest) {
      g.fillStyle = '#F5C21B'; g.beginPath(); if (g.roundRect) g.roundRect(48, 552, 300, 60, 30); else g.rect(48, 552, 300, 60); g.fill();
      g.fillStyle = '#17151F'; g.font = '900 30px "Hiragino Sans","Noto Sans JP",sans-serif'; g.fillText('★ 自己ベスト更新', 74, 593);
    }
    g.fillStyle = '#4A5672'; g.font = '700 28px "Hiragino Sans","Noto Sans JP",sans-serif';
    g.fillText('あわにした ' + r.pops + '個 ・ 最大 ' + r.maxChain + 'れんさ', 50, 668);
    // キュッポのしるし
    try { if (kyuImg.complete && kyuImg.naturalWidth) g.drawImage(kyuImg, 44, H - 170, 120, 120); } catch (e) {}
    g.fillStyle = '#24384A'; g.font = '900 34px "Hiragino Sans","Noto Sans JP",sans-serif'; g.fillText('キュッポ工房', 176, H - 100);
    g.fillStyle = '#4A5672'; g.font = '700 22px sans-serif'; g.fillText('KYUPPO WORKS', 178, H - 66);
    return c;
  }
  function saveImage() {
    if (!lastResult) return;
    var c = makeCard(), name = 'kyuppo-ofuro-' + lastResult.date + '-' + lastResult.score + '.png';
    window.__ofuroCard = c;
    c.toBlob(function (blob) {
      if (!blob) return;
      var file = null;
      try { file = new File([blob], name, { type: 'image/png' }); } catch (e) {}
      if (file && navigator.canShare && navigator.share && navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file], title: 'キュッポのおふろ', text: 'キュッポのおふろ ' + lastResult.score + '点' }).catch(function (e) {
          if (e && e.name !== 'AbortError') download(blob, name);
        });
      } else download(blob, name);
    }, 'image/png');
  }
  function download(blob, name) {
    var a = document.createElement('a'), u = URL.createObjectURL(blob);
    a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
  }

  /* ---------- ボタン ---------- */
  $('btn-start').onclick = function () { if (!settings.tutDone) openTutorial('normal'); else start('normal'); };
  $('btn-stage').onclick = function () { if (!settings.tutDone) openTutorial('select'); else show('select'); };
  $('btn-sel-back').onclick = function () { show('title'); };
  $('btn-select').onclick = function () { show('select'); };
  $('btn-daily').onclick = function () {
    var r = dailyRec();
    if (r && r.started) { kyuSay(r.done ? '今日の1回は ' + r.score + '点！ またあした' : '今日の1回は もう遊んだよ。またあした'); return; }
    if (!settings.tutDone) openTutorial('daily'); else start('daily');
  };
  $('btn-howto').onclick = function () { openTutorial(null); };
  $('btn-retry').onclick = function () {
    var r = lastResult;
    if (r && r.mode === 'stage') start('stage', r.why === 'clear' ? Math.min(STG.COUNT, r.stage + 1) : r.stage);
    else start('normal');
  };
  $('btn-title').onclick = function () { show('title'); };
  $('btn-save').onclick = saveImage;
  $('btn-quit').onclick = function () {
    if (!sim || sim.over) return;
    sim.over = 'quit'; clearTimeout(endTimer); finish('quit');
  };
  document.addEventListener('visibilitychange', function () { last = 0; });

  /* ---------- キット（?tutorial=1） ---------- */
  function tutorialFromKit() {
    if (cur !== 'title') show('title');
    openTutorial('normal');
    kyuSay('まずは遊び方だよ。3つだけ！', { pos: 'top' });
  }
  K.onTutorial = tutorialFromKit;
  if (/[?&]tutorial=1(&|$)/.test(location.search)) {
    addEventListener('load', function () { setTimeout(function () { if (!K.ready && $('tut').hidden) tutorialFromKit(); }, 0); });
  }

  /* ---------- テスト用の入口 ---------- */
  window.__ofuro = {
    music: function () { return MUS ? MUS.info() : null; },
    sim: function () { return sim; }, screen: function () { return cur; }, start: start, finish: finish,
    stars: starsMap, totalStars: totalStars, unlocked: unlocked, reach: reach, selPage: function () { return selPage; }, result: function () { return lastResult; },
    jstDate: jstDate, dailySeed: dailySeed, best: best, makeCard: function () { return makeCard(); },
    place: function (type, x, y) { return sim.add(type, x, y); },
    fx: function () { return { glints: FX.glints.length, rings: FX.rings.length, steam: FX.steam.length, warm: +(FX.warm > 0 ? FX.warmMax * Math.min(1, FX.warm / (WARM_T * 0.7)) : 0).toFixed(3), pops: FX.pops, chains: FX.chains, moving: FX.glints.some(function (g) { return g.vx !== 0; }) }; },
    addWater: function (h) { sim.base += h * S.TUBW; },
    seq: function (n) { var s = new S.Sim({ seed: sim ? sim.seed : 1 }); var out = s.queue.slice(); for (var i = 0; i < n; i++) { s.queue.shift(); s.drops++; s.queue.push(s.pick()); out.push(s.queue[1]); } return out.slice(0, n); }
  };

  show('title');
  requestAnimationFrame(frame);
})();
