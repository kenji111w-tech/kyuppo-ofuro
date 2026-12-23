#!/usr/bin/env python3
"""キュッポのおふろ の確かめ（Playwright・chromium）。
使い方: python3 tests/test_ofuro.py   （サーバーは自分で立てる。キットは手元の kenji111w-tech.github.io/kit を使う）
写真: shots/title.png・play.png・result.png・select.png・stage-play.png・stage-clear.png（390x844）"""
import functools, http.server, os, pathlib, socketserver, sys, threading, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kyuppo_kit_pw as KIT
from playwright.sync_api import sync_playwright

REPO = pathlib.Path(__file__).resolve().parent.parent
SHOTS = REPO / 'shots'
SHOTS.mkdir(exist_ok=True)

fails = []
def ok(cond, msg, info=''):
    print(('  OK  ' if cond else '  NG  ') + msg + (('  … ' + str(info)) if info and not cond else ''), flush=True)
    if not cond: fails.append(msg)

class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store'); super().end_headers()
srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(Q, directory=str(REPO)))
srv.daemon_threads = True
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = 'http://127.0.0.1:%d/index.html' % srv.server_address[1]

SEEN = "try{ if(!sessionStorage.getItem('__seed')){ localStorage.setItem('ofuro.settings', JSON.stringify({mute:true,tutDone:true})); sessionStorage.setItem('__seed','1'); } }catch(e){}"

def open_page(b, kit='local', query='', w=390, h=844, seen=True, mobile=True, dpr=1):
    ctx = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=dpr, has_touch=mobile, is_mobile=mobile,
                        locale='ja-JP', timezone_id='Asia/Tokyo', accept_downloads=True)
    if kit == 'off': ctx.route(KIT.PATTERN, lambda r: r.abort())
    else: ctx.route(KIT.PATTERN, KIT._sync_handler)
    if seen: ctx.add_init_script(SEEN)
    pg = ctx.new_page()
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    def con(m):
        if m.type != 'error': return
        url = (m.location or {}).get('url', '')
        if kit == 'off' and url.startswith(KIT.PREFIX): return
        errs.append(m.text)
    pg.on('console', con)
    pg.goto(BASE + query, wait_until='load')
    pg.wait_for_timeout(600)
    return ctx, pg, errs

def screen(pg): return pg.evaluate('__ofuro.screen()')
def simv(pg, expr): return pg.evaluate('(()=>{const s=__ofuro.sim();return ' + expr + '})()')

def drop_at(pg, fx):
    box = pg.locator('#cv').bounding_box()
    x = box['x'] + box['width'] * fx; y = box['y'] + box['height'] * 0.15
    pg.mouse.move(x, y); pg.mouse.down(); pg.mouse.move(x + 3, y); pg.mouse.up()

STAMP_JS = '''() => {
  const s = document.querySelector('.kyb-stamp'); if (!s) return ['刻印なし'];
  const r = s.getBoundingClientRect(), bad = [];
  document.querySelectorAll('button,a').forEach(e => {
    if (!e.getClientRects().length) return;
    const st = getComputedStyle(e); if (st.visibility === 'hidden' || st.display === 'none') return;
    let p = e; while (p) { if (p.hidden) return; p = p.parentElement; }
    const q = e.getBoundingClientRect(); if (!q.width || !q.height) return;
    if (q.left < r.right && q.right > r.left && q.top < r.bottom + 4 && q.bottom + 4 > r.top) bad.push(e.id || e.className);
  });
  if (document.documentElement.scrollWidth > innerWidth + 0.5) bad.push('横スクロール');
  return bad;
}'''

with sync_playwright() as p:
    b = p.chromium.launch()

    print('[読みこみ・タイトル]')
    ctx, pg, errs = open_page(b, dpr=2)
    ok(screen(pg) == 'title', 'タイトル画面が出る')
    ok(pg.locator('meta[name="kyuppo-game"][content="kyuppo-ofuro"]').count() == 1, 'meta kyuppo-game')
    ok(pg.locator('#other-games-slot .kyb-bar').count() == 1, '「ほかのゲーム」の帯が空き場所に入る')
    ok(pg.locator('#scr-play[data-kyuppo-play]').count() == 1, 'ゲーム画面に data-kyuppo-play')
    ok(pg.evaluate("!!document.querySelector('link[rel=manifest]') && !!document.querySelector('link[rel=apple-touch-icon]')"), 'manifest・ホーム画面アイコン')
    pg.wait_for_timeout(1500)
    pg.screenshot(path=str(SHOTS / 'title.png'))
    ok(not errs, 'ページのエラー 0 件', errs)

    print('[落とす]')
    pg.click('#btn-start'); pg.wait_for_timeout(200)
    ok(screen(pg) == 'play', '「はじめる」でゲーム開始（遊び方を見た人）')
    pg.wait_for_timeout(450)
    ok(pg.evaluate("document.querySelector('.kyb-stamp').classList.contains('kyb-hide')"), 'ゲーム中は右下の刻印を隠す')
    lv0 = simv(pg, 's.level')
    drop_at(pg, 0.5)
    pg.wait_for_timeout(100)
    ok(simv(pg, 's.drops') == 1 and simv(pg, 's.toys.length') == 1, 'はなすと1個落ちる')
    pg.wait_for_timeout(2500)
    st = simv(pg, '({y:s.toys[0].y, r:s.toys[0].r, lv:s.level, sub:s.toys[0].sub})')
    ok(st['sub'] > 0 and st['y'] - st['r'] < st['lv'], 'おもちゃがお湯に浮いている', st)
    ok(st['lv'] < lv0 - 1, '水位が上がる（%.1f → %.1f）' % (lv0, st['lv']))
    ok(simv(pg, 's.canDrop()'), '次のおもちゃを落とせる')
    # 狙い：左はし・右はし
    drop_at(pg, 0.02); pg.wait_for_timeout(80)
    xs = simv(pg, 's.toys[s.toys.length-1].x')
    ok(abs(xs - (35 + simv(pg, 's.toys[s.toys.length-1].r'))) < 1, '左はしで落とすと 湯ぶねの中のはしに落ちる', xs)
    for i in range(12):
        pg.wait_for_timeout(560); drop_at(pg, (0.2 + 0.37 * i) % 0.8 + 0.1)
    pg.wait_for_timeout(1700)
    pg.screenshot(path=str(SHOTS / 'play.png'))
    ok(not errs, 'プレイ中 エラー 0', errs)

    print('[3つで あわ]')
    pg.evaluate('__ofuro.start("normal")'); pg.wait_for_timeout(100)
    pg.evaluate('(()=>{const s=__ofuro.sim(); const y=s.level; [130,184,238].forEach(x=>__ofuro.place(0,x,y));})()')
    pg.wait_for_timeout(1200)
    ok(simv(pg, 's.score') == 90 and simv(pg, 's.toys.length') == 0, '同じおもちゃ3つがくっつくと消えて 90点', simv(pg, '[s.score, s.toys.length]'))
    pg.evaluate('(()=>{const s=__ofuro.sim(); const y=s.level; [100,154].forEach(x=>__ofuro.place(1,x,y)); __ofuro.place(2,240,y);})()')
    pg.wait_for_timeout(1200)
    ok(simv(pg, 's.toys.length') == 3, 'ちがう種類や2つだけでは消えない')
    # 連鎖：消えたあと 1.5秒以内にまた消える
    pg.evaluate('__ofuro.start("normal")'); pg.wait_for_timeout(100)
    pg.evaluate('(()=>{const s=__ofuro.sim(); const y=s.level; [80,134,188].forEach(x=>__ofuro.place(0,x,y));})()')
    pg.wait_for_timeout(500)
    pg.evaluate('(()=>{const s=__ofuro.sim(); const y=s.level; [150,196,242].forEach(x=>__ofuro.place(1,x,y));})()')
    pg.wait_for_timeout(1000)
    ok(simv(pg, '[s.score, s.maxChain]') == [90 + 180, 2], '続けて消えると 2れんさ（点が2倍）', simv(pg, '[s.score, s.maxChain]'))

    print('[あふれる → 結果 → もう一回]')
    pg.evaluate('__ofuro.start("normal")'); pg.wait_for_timeout(100)
    pg.evaluate('(()=>{const s=__ofuro.sim(); const y=s.level; [130,184,238].forEach(x=>__ofuro.place(3,x+10,y));})()')
    pg.wait_for_timeout(900)
    pg.evaluate('__ofuro.addWater(300)')
    pg.wait_for_function('__ofuro.screen()==="result"', timeout=4000)
    ok(screen(pg) == 'result', 'お湯がふちをこえると 結果画面')
    ok('あふれた' in pg.inner_text('#res-reason'), '理由「お湯があふれた」')
    ok(pg.inner_text('#res-num') == '90', '結果の点数', pg.inner_text('#res-num'))
    ok(pg.is_visible('#res-newbest'), '★自己ベスト更新 が出る')
    ok(pg.evaluate("localStorage.getItem('ofuro.best')") == '90', 'ofuro.best に保存')
    pg.wait_for_timeout(900)
    pg.screenshot(path=str(SHOTS / 'result.png'))
    # 画像で保存
    with pg.expect_download(timeout=5000) as dl:
        pg.click('#btn-save')
    d = dl.value
    path = d.path()
    data = open(path, 'rb').read()
    ok(data[:8] == b'\x89PNG\r\n\x1a\n' and len(data) > 20000, '「結果を画像で保存」で PNG（%d バイト）' % len(data))
    ok(d.suggested_filename.startswith('kyuppo-ofuro-') and d.suggested_filename.endswith('-90.png'), 'ファイル名に点数', d.suggested_filename)
    open(SHOTS / 'card.png', 'wb').write(data)
    ok(pg.evaluate('(()=>{const c=window.__ofuroCard;return c.width===720&&c.height===960})()'), '画像 720x960')
    # もう一回（1タップ・0.5秒以内）
    t0 = time.perf_counter()
    pg.click('#btn-retry')
    pg.wait_for_function('__ofuro.screen()==="play" && __ofuro.sim().score===0 && __ofuro.sim().t>0', timeout=3000, polling=16)
    dt = time.perf_counter() - t0
    ok(dt < 0.5, '「もう一回」から %.0f ms でゲームが動きだす（0.5秒以内）' % (dt * 1000))
    inner = pg.evaluate("(()=>{const t=performance.now(); document.getElementById('btn-title').click(); document.getElementById('btn-retry').click(); return window.__ofuroStartedAt - t})()")
    ok(inner < 50, 'ページの中の再開処理 %.1f ms' % inner)
    ok(not errs, '結果・もう一回 エラー 0', errs)

    print('[はみ出し]')
    pg.evaluate('__ofuro.start("normal")'); pg.wait_for_timeout(100)
    # 水位をふちの少し下まで上げ、上に積む
    pg.evaluate('__ofuro.addWater(170)'); pg.wait_for_timeout(400)
    pg.evaluate('(()=>{for(let i=0;i<5;i++){__ofuro.place(i%2?3:2, 60+i*60, 250); __ofuro.place(i%2?1:4, 60+i*60, 170); __ofuro.place(i%2?4:3, 60+i*60, 100);}})()')
    pg.wait_for_function('__ofuro.screen()==="result"', timeout=8000)
    reason = pg.inner_text('#res-reason')
    ok('はみ出し' in reason or 'あふれた' in reason, 'ふちより上に積むと おしまい（%s）' % reason)
    ctx.close()

    print('[自己ベストの保存と読みこみ・音の設定]')
    ctx, pg, errs = open_page(b)
    pg.evaluate("localStorage.setItem('ofuro.best','1234')")
    pg.click('#btn-sound')
    pg.reload(); pg.wait_for_timeout(500)
    ok(pg.inner_text('#best-num') == '1234', '開き直しても 自己ベストが出る')
    ok(pg.inner_text('#btn-sound') == '音 オン' and pg.evaluate("JSON.parse(localStorage.getItem('ofuro.settings')).mute") is False, '音のオンオフが保存される')
    pg.evaluate('__ofuro.start("normal")'); pg.wait_for_timeout(100)
    pg.evaluate('__ofuro.finish("quit")'); pg.wait_for_timeout(200)
    ok(pg.inner_text('#best-num') == '1234' and pg.evaluate("localStorage.getItem('ofuro.best')") == '1234', '低い点では 自己ベストは変わらない')
    keys = pg.evaluate('Object.keys(localStorage)')
    ok(all(k.startswith('ofuro.') for k in keys), 'localStorage のキーは ofuro. だけ', keys)
    ok(not errs, 'エラー 0', errs)
    ctx.close()

    print('[今日の1回]')
    seeds = []
    for i in range(2):
        ctx, pg, errs = open_page(b)
        pg.click('#btn-daily'); pg.wait_for_timeout(150)
        ok(screen(pg) == 'play', '今日の1回 が始まる（%d回目の端末）' % (i + 1))
        seeds.append((simv(pg, 's.seed'), pg.evaluate('__ofuro.seq(40)')))
        if i == 0:
            pg.evaluate('__ofuro.addWater(300)')
            pg.wait_for_function('__ofuro.screen()==="result"', timeout=4000)
            ok('今日の1回' in pg.inner_text('#res-mode'), '結果に「今日の1回」')
            pg.click('#btn-title'); pg.wait_for_timeout(200)
            ok(pg.evaluate("document.getElementById('btn-daily').classList.contains('done')"), '終わったら「今日の記録」（1日1回）', pg.inner_text('#daily-sub'))
            pg.click('#btn-daily'); pg.wait_for_timeout(200)
            ok(screen(pg) == 'title', '同じ日は 2回目の今日の1回 を始めない')
            pg.reload(); pg.wait_for_timeout(400)
            ok('今日の記録' in pg.inner_text('#daily-sub'), '開き直しても 今日の記録が残る', pg.inner_text('#daily-sub'))
        ok(not errs, 'エラー 0', errs)
        ctx.close()
    ok(seeds[0] == seeds[1], '同じ日付なら たね（seed）とおもちゃの並びが同じ')
    ctx, pg, errs = open_page(b)
    r = pg.evaluate("[__ofuro.jstDate(Date.UTC(2026,11,13,14,59)), __ofuro.jstDate(Date.UTC(2026,11,13,15,0)), __ofuro.dailySeed('2026-12-14')===__ofuro.dailySeed('2026-12-14'), __ofuro.dailySeed('2026-12-14')!==__ofuro.dailySeed('2026-12-15')]")
    ok(r == ['2026-12-13', '2026-12-14', True, True], '日付は日本時間（0時で切りかわる）・日がちがえば たねもちがう', r)
    a = pg.evaluate("(()=>{const S=OfuroSim; const run=()=>{const s=new S.Sim({seed:__ofuro.dailySeed('2026-12-14')}); const o=[]; for(let i=0;i<30;i++){o.push(s.current()); s.drop(60+i*8%240); for(let k=0;k<200;k++) s.step(1/240);} return JSON.stringify([o, s.score, s.level.toFixed(6)]);}; return run()===run();})()")
    ok(a, '同じたね・同じ操作なら 物理も同じ結果（決まった乱数）')
    ctx.close()

    print('[遊び方]')
    ctx, pg, errs = open_page(b, seen=False)
    pg.click('#btn-start'); pg.wait_for_timeout(200)
    ok(pg.is_visible('#tut'), 'はじめて遊ぶときは 遊び方（3ステップ）が出る')
    for i in range(3): pg.click('#tut-next'); pg.wait_for_timeout(120)
    ok(screen(pg) == 'play' and not pg.is_visible('#tut'), '3ステップのあと ゲームが始まる')
    ok(not errs, 'エラー 0', errs)
    ctx.close()
    for kit in ('local', 'off'):
        ctx, pg, errs = open_page(b, kit=kit, query='?tutorial=1')
        pg.wait_for_timeout(400)
        ok(pg.is_visible('#tut'), '?tutorial=1 で遊び方が出る（キット%s）' % ('あり' if kit == 'local' else 'なし'))
        if kit == 'local':
            ok(pg.evaluate("typeof KyuppoBrand.onTutorial==='function' && KyuppoBrand.ready===true"), 'KyuppoBrand.onTutorial を登録')
        ok(not errs, 'エラー 0', errs)
        ctx.close()

    print('[キットが読めないとき]')
    ctx, pg, errs = open_page(b, kit='off')
    ok(pg.locator('.kyb-bar,.kyb-stamp').count() == 0, '帯・刻印は出ない')
    pg.click('#btn-start'); pg.wait_for_timeout(150)
    drop_at(pg, 0.4); pg.wait_for_timeout(1200)
    ok(screen(pg) == 'play' and simv(pg, 's.toys.length') == 1, 'キットなしでも 遊べる')
    pg.evaluate('__ofuro.addWater(300)')
    pg.wait_for_function('__ofuro.screen()==="result"', timeout=4000)
    pg.click('#btn-retry'); pg.wait_for_timeout(100)
    ok(screen(pg) == 'play', 'キットなしでも 結果→もう一回')
    ok(not errs, 'キットなし エラー 0', errs)
    ctx.close()

    print('[画面の大きさ・右下の刻印]')
    for (w, h) in [(320, 568), (375, 667), (390, 844)]:
        tag = '%dx%d' % (w, h)
        ctx, pg, errs = open_page(b, w=w, h=h)
        pg.wait_for_timeout(500)
        bad = pg.evaluate(STAMP_JS)
        ok(not bad, tag + ' タイトル：刻印がボタンに重ならない', bad)
        for bid in ('#btn-stage', '#btn-start', '#btn-daily'):
            bb = pg.locator(bid).bounding_box()
            ok(bb and bb['y'] + bb['height'] <= h, tag + ' ' + bid + ' が最初の画面に入る', bb)
        pg.click('#btn-stage'); pg.wait_for_timeout(200)
        ok(screen(pg) == 'select', tag + ' ステージえらび')
        lb = pg.locator('#sel-grid button').last.bounding_box()
        ok(lb['y'] + lb['height'] <= h and lb['x'] + lb['width'] <= w + 0.5, tag + ' 1ページ（20ステージ）が1画面に入る', lb)
        bad = pg.evaluate(STAMP_JS)
        ok(not bad, tag + ' ステージえらび：刻印がボタンに重ならない', bad)
        pg.click('#sel-grid button >> nth=0'); pg.wait_for_timeout(300)
        gb = pg.locator('#goalbar').bounding_box(); cvb = pg.locator('#cv').bounding_box()
        ok(pg.is_visible('#goalbar') and cvb['y'] >= gb['y'] + gb['height'] - 1 and cvb['y'] + cvb['height'] <= h + 0.5, tag + ' ステージ：お題の帯と湯ぶねが画面に収まる', [gb, cvb])
        ok(pg.evaluate("document.getElementById('goalbar').scrollWidth <= document.getElementById('goalbar').clientWidth + 1"), tag + ' お題の帯が はみ出さない')
        pg.evaluate('__ofuro.start("normal")'); pg.wait_for_timeout(100)
        pg.evaluate("__ofuro.finish('quit')"); pg.click('#btn-title'); pg.wait_for_timeout(200)
        pg.click('#btn-start'); pg.wait_for_timeout(500)
        ok(pg.evaluate("document.querySelector('.kyb-stamp').classList.contains('kyb-hide')"), tag + ' ゲーム中は刻印を隠す')
        cvb = pg.locator('#cv').bounding_box(); hud = pg.locator('.hud').bounding_box()
        ok(cvb['y'] >= hud['y'] + hud['height'] - 1 and cvb['x'] >= -0.5 and cvb['x'] + cvb['width'] <= w + 0.5 and cvb['y'] + cvb['height'] <= h + 0.5, tag + ' 湯ぶねが画面に収まる', cvb)
        pg.evaluate('__ofuro.addWater(300)')
        pg.wait_for_function('__ofuro.screen()==="result"', timeout=4000)
        pg.wait_for_timeout(1200)
        bad = pg.evaluate(STAMP_JS)
        ok(not bad, tag + ' 結果：刻印がボタンに重ならない', bad)
        rb = pg.locator('#btn-retry').bounding_box()
        ok(rb['y'] + rb['height'] <= h, tag + ' 「もう一回」が最初の画面に入る', rb)
        pg.click('#btn-title'); pg.wait_for_timeout(200)
        pg.click('#btn-howto'); pg.wait_for_timeout(200)
        nb = pg.locator('#tut-next').bounding_box()
        ok(nb['y'] + nb['height'] <= h, tag + ' 遊び方の「つぎへ」が画面に入る', nb)
        ok(not errs, tag + ' エラー 0', errs)
        ctx.close()
    print('[ステージ：えらぶ・お題・クリア・保存]')
    ctx, pg, errs = open_page(b)
    ok(pg.evaluate("localStorage.getItem('ofuro.stars')") is None, 'はじめは ステージの記録なし')
    pg.click('#btn-stage'); pg.wait_for_timeout(200)
    ok(screen(pg) == 'select', 'タイトルの「ステージ」で ステージえらび')
    ok(pg.locator('#sel-grid button').count() == 20 and pg.evaluate('OfuroStages.COUNT') >= 60, 'ステージえらびは 1ページ 20（全部で 60 以上）')
    ok(pg.evaluate("[...document.querySelectorAll('#sel-grid button')].map(b=>b.classList.contains('lock')).filter(x=>x).length") == 19, 'はじめは ステージ1 だけ遊べる')
    pg.click('#sel-grid button >> nth=1', force=True); pg.wait_for_timeout(150)
    ok(screen(pg) == 'select', 'まだのステージは はじまらない')
    pg.click('#sel-grid button >> nth=0'); pg.wait_for_timeout(300)
    ok(screen(pg) == 'play' and pg.is_visible('#goalbar'), 'ステージ1 が始まり お題が出る')
    ok('あわを 1回' in pg.inner_text('#goal-text') and pg.inner_text('#goal-prog') == '0/1' and pg.inner_text('#goal-left') == '10', 'お題・進み具合・のこり数', [pg.inner_text('#goal-text'), pg.inner_text('#goal-prog'), pg.inner_text('#goal-left')])
    drop_at(pg, 0.3); pg.wait_for_timeout(600); drop_at(pg, 0.7); pg.wait_for_timeout(1200)
    ok(pg.inner_text('#goal-left') == '8', '落とすと のこり数がへる', pg.inner_text('#goal-left'))
    pg.evaluate('(()=>{const s=__ofuro.sim(); s.toys.length=0; const y=s.level; [130,184,238].forEach(x=>__ofuro.place(0,x,y));})()')
    pg.wait_for_function('__ofuro.screen()==="result"', timeout=5000)
    ok('クリア' in pg.inner_text('#res-reason'), 'お題を達成すると クリア', pg.inner_text('#res-reason'))
    ok(pg.evaluate("JSON.parse(localStorage.getItem('ofuro.stars'))") == {'1': 3}, 'ofuro.stars に ★3 を保存（のこり 8/10）', pg.evaluate("localStorage.getItem('ofuro.stars')"))
    ok(pg.inner_text('#btn-retry') == 'つぎのステージ' and pg.is_visible('#btn-select'), '「つぎのステージ」「ステージえらび」が出る')
    pg.wait_for_timeout(800)
    pg.screenshot(path=str(SHOTS / 'stage-clear.png'))
    pg.click('#btn-retry'); pg.wait_for_timeout(300)
    ok(screen(pg) == 'play' and pg.inner_text('#goal-no') == '2', '「つぎのステージ」で ステージ2')
    # 失敗：あふれる
    pg.evaluate('__ofuro.addWater(300)')
    pg.wait_for_function('__ofuro.screen()==="result"', timeout=5000)
    ok('あふれた' in pg.inner_text('#res-reason') and pg.inner_text('#btn-retry') == 'もう一回', 'ステージ失敗：あふれた → もう一回')
    ok('2' not in pg.evaluate("JSON.parse(localStorage.getItem('ofuro.stars'))"), '失敗したステージは 記録しない')
    pg.click('#btn-retry'); pg.wait_for_timeout(300)
    ok(screen(pg) == 'play' and pg.inner_text('#goal-no') == '2', '「もう一回」で 同じステージ')
    # 失敗：落とせる数を使いきる
    pg.evaluate('(()=>{const s=__ofuro.sim(); s.drops=s.rules.limit-1;})()')
    drop_at(pg, 0.5); pg.wait_for_timeout(200)
    ok(not simv(pg, 's.canDrop()') and pg.inner_text('#goal-left') == '0', 'のこり 0 で もう落とせない')
    pg.wait_for_function('__ofuro.screen()==="result"', timeout=6000)
    ok('なくなった' in pg.inner_text('#res-reason'), 'ステージ失敗：おもちゃが なくなった', pg.inner_text('#res-reason'))
    # 保存の読みこみ（★が多いほうを残す）
    pg.evaluate("localStorage.setItem('ofuro.stars', JSON.stringify({'1':3,'2':1}))")
    pg.reload(); pg.wait_for_timeout(500)
    ok('★ 4' in pg.inner_text('#stage-sub'), 'タイトルに ★の合計', pg.inner_text('#stage-sub'))
    pg.click('#btn-stage'); pg.wait_for_timeout(200)
    cls = pg.evaluate("[...document.querySelectorAll('#sel-grid button')].slice(0,4).map(b=>b.className)")
    ok(cls == ['clear', 'clear', 'next', 'lock'], '開き直しても クリア・つぎ・まだ が出る', cls)
    pg.evaluate("__ofuro.start('stage', 2)"); pg.wait_for_timeout(100)
    pg.evaluate('(()=>{const s=__ofuro.sim(); s.toys.length=0; const y=s.level; for(let k=0;k<3;k++) [100,154,208].forEach(x=>__ofuro.place(1,x,y-k*70));})()')
    pg.wait_for_function('__ofuro.screen()==="result"', timeout=6000)
    ok(pg.evaluate("JSON.parse(localStorage.getItem('ofuro.stars'))['2']") == 3 and pg.is_visible('#res-newbest'), '★が ふえたら 上書き・「記録更新」')
    keys = pg.evaluate('Object.keys(localStorage)')
    ok(all(k.startswith('ofuro.') for k in keys), 'localStorage のキーは ofuro. だけ', keys)
    pg.evaluate("localStorage.setItem('ofuro.stars', JSON.stringify({'1':3,'2':2,'3':3,'4':1,'5':2,'6':3}))")
    pg.reload(); pg.wait_for_timeout(400); pg.click('#btn-stage'); pg.wait_for_timeout(300)
    pg.screenshot(path=str(SHOTS / 'select.png'))
    # ステージ遊び中の写真（ステージ7・何個か落とす）
    pg.click('#sel-grid button >> nth=6'); pg.wait_for_timeout(300)
    for i in range(11):
        drop_at(pg, [0.2, 0.5, 0.8, 0.35, 0.65, 0.15, 0.85, 0.5, 0.3, 0.7, 0.45][i]); pg.wait_for_timeout(700)
    pg.wait_for_timeout(1200)
    pg.screenshot(path=str(SHOTS / 'stage-play.png'))
    ok(screen(pg) in ('play', 'result'), 'ステージ7 を遊べる')
    ok(not errs, 'ステージ エラー 0', errs)
    ctx.close()

    print('[お湯・大きさ・ゆれ（v2 のルール）]')
    ctx, pg, errs = open_page(b)
    r = pg.evaluate('''(()=>{const S=OfuroSim, H=s=>S.FLOOR-s.level;
      // 消しても水位が下がらない（時間・落とすぶんを止めて調べる）
      // はなして浮かべ、落ち着いてから くっつける
      const setup=(keep)=>{ const s=new S.Sim({seed:3, rules:{rate:0, dropW:0, keep:keep}});
        [60,165,270].forEach(x=>s.add(0,x,s.level)); s.add(3,165,s.level-90);
        for(let i=0;i<240*3;i++) s.step(1/240);
        const ds=s.toys.filter(t=>t.type===0); ds.forEach((t,i)=>{ t.x=110+i*55; t.y=ds[1].y; t.vx=0; });
        return s; };
      const s=setup(1), before=H(s), g0=s.groups; let minAfter=1e9;
      for(let i=0;i<480;i++){ s.step(1/240); minAfter=Math.min(minAfter,H(s)); }
      const o=setup(0), ob=H(o); for(let i=0;i<480;i++) o.step(1/240);
      return {before, minAfter, g0, popped: s.groups, n1: s.toys.length, oldDrop: ob-H(o)};})()''')
    ok(r['g0'] == 0 and r['popped'] >= 1 and r['n1'] == 1, '（調べ用）3つが消えた', r)
    ok(r['minAfter'] >= r['before'] - 0.3, '消しても 水位は下がらない（%.2f → 最低 %.2f）' % (r['before'], r['minAfter']), r)
    ok(r['oldDrop'] > 3, '（くらべ）お湯を残さないと %.1f 下がる' % r['oldDrop'], r)
    r = pg.evaluate('''(()=>{const S=OfuroSim, H=s=>S.FLOOR-s.level; const s=new S.Sim({seed:4});
      for(let i=0;i<240;i++) s.step(1/240); const a=H(s); s.drop(180); for(let i=0;i<240*10;i++) s.step(1/240);
      const b=H(s); for(let i=0;i<240*10;i++) s.step(1/240); return [a, b, H(s), s.rules.rate];})()''')
    ok(r[1] > r[0] + 3 and abs((r[2] - r[1]) - r[3] * 10) < 0.6, '時間でもお湯がふえる（%.1f → %.1f → %.1f・10秒で +%.1f）' % (r[0], r[1], r[2], r[3] * 10), r)
    r = pg.evaluate('''(()=>{const S=OfuroSim, T=OfuroToys; const s=new S.Sim({seed:5, rules:{rate:0, dropW:0}});
      const out=[s.size]; for(let k=0;k<60;k++){ [100,146,192].forEach(x=>s.add(1,x,s.level)); for(let i=0;i<200;i++) s.step(1/240); out.push(s.size); }
      s.queue[0]=0; s.cool=0; const d=s.drop(200);
      return {first: out[1], last: out[out.length-1], mono: out.every((v,i)=>!i||v>=out[i-1]), groups: s.groups, r: d.r, base: T.TYPES[0].r, max: s.rules.growMax, grow: s.rules.grow};})()''')
    ok(r['groups'] == 60 and abs(r['first'] - (1 + r['grow'])) < 1e-9, '1回消すと 次のおもちゃが %.1f%% 大きくなる' % (r['grow'] * 100), r)
    ok(r['mono'] and abs(r['last'] - r['max']) < 1e-9, '大きさは ふえ続けるが 上限 ×%.2f で止まる' % r['max'], r)
    ok(abs(r['r'] - r['base'] * r['max']) < 1e-6, '落としたおもちゃの半径に 大きさがかかる', r)
    r = pg.evaluate('''(()=>{const S=OfuroSim; const out={};
      for(const ty of [0,1,2,3,4]){ const s=new S.Sim({seed:6, rules:{rate:0, dropW:0}}); s.queue[0]=ty; const t=s.drop(180);
        for(let i=0;i<240*2.5;i++) s.step(1/240);
        let mn=1e9,mx=-1e9,amx=0,vmx=0; for(let i=0;i<240*3;i++){ s.step(1/240); const d=t.y-s.level; mn=Math.min(mn,d); mx=Math.max(mx,d); amx=Math.max(amx,Math.abs(t.a)); vmx=Math.max(vmx,Math.abs(t.vy)); }
        out[ty]=[+(mx-mn).toFixed(2), +amx.toFixed(3), +vmx.toFixed(1)]; }
      const s=new S.Sim({seed:7}); let w=0; for(let i=0;i<240*3;i++){ s.step(1/240); for(let x=S.TL;x<=S.TR;x+=10) w=Math.max(w,Math.abs(s.surfaceAt(x)-s.level)); }
      out.wave=+w.toFixed(2); return out;})()''')
    ok(r['wave'] <= 1.4, '水面のゆれ（なみ）は ±1.4 以下（v1 は ±2.7）', r['wave'])
    ok(all(r[str(t)][0] <= 3.0 and r[str(t)][1] <= 0.05 and r[str(t)][2] <= 6 for t in range(5)), '落として 2.5秒後には しずまる（上下 3 以下・傾き 0.05 以下）', r)
    ok(not errs, 'エラー 0', errs)
    ctx.close()
    b.close()

print('\n%s（NG %d）' % ('ぜんぶ OK' if not fails else 'NG あり', len(fails)))
sys.exit(1 if fails else 0)
