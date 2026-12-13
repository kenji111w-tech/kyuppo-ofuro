#!/usr/bin/env python3
"""キュッポのおふろ の確かめ（Playwright・chromium）。
使い方: python3 tests/test_ofuro.py   （サーバーは自分で立てる。キットは手元の kenji111w-tech.github.io/kit を使う）
写真: shots/title.png・play.png・result.png（390x844）"""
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
    pg.wait_for_timeout(1800)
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
    pg.evaluate('__ofuro.addWater(260)')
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
        bb = pg.locator('#btn-start').bounding_box()
        ok(bb and bb['y'] + bb['height'] <= h, tag + ' 「はじめる」が最初の画面に入る', bb)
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
    b.close()

print('\n%s（NG %d）' % ('ぜんぶ OK' if not fails else 'NG あり', len(fails)))
sys.exit(1 if fails else 0)
