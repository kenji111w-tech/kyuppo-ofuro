#!/usr/bin/env python3
"""磨き（KYUPPO WORKS 設定書 v1・カジュアル）の テスト：おもちゃ・ひよこ・かめの 顔（リグ）と できごとの 表情・キュッポ（タオル）・タイル・効果音・ファンファーレ中の 曲・iOS の 音の もどし。
曲「あわあわ バスタイム」・物理・点数・ルール・ステージ・今日の1回・記録は 変えていない（それは test_ofuro / test_feel / test_music / test_stages100 が 見る）。
使い方: python3 tests/test_polish.py"""
import functools, http.server, os, pathlib, socketserver, sys, threading
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kyuppo_kit_pw as KIT
from playwright.sync_api import sync_playwright

REPO = pathlib.Path(__file__).resolve().parent.parent
BRAND_RIG = '/home/claude/brand/bible/kyuppo-rig.js'
fails = []
def ok(cond, msg, info=''):
    print(('  OK  ' if cond else '  NG  ') + msg + (('  … ' + str(info)) if info and not cond else ''), flush=True)
    if not cond: fails.append(msg)

class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def end_headers(self): self.send_header('Cache-Control', 'no-store'); super().end_headers()
srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(Q, directory=str(REPO))); srv.daemon_threads = True
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = 'http://127.0.0.1:%d/index.html' % srv.server_address[1]

print('[1] ファイル')
if os.path.exists(BRAND_RIG):
    ok((REPO / 'js' / 'kyuppo-rig.js').read_bytes() == open(BRAND_RIG, 'rb').read(), 'js/kyuppo-rig.js は 設定書の リグと 同じ')
src = (REPO / 'js' / 'toys.js').read_text()
ok("'#000" not in src and '#24384A' not in src and "INK = '#5A3E2B'" in src, '輪郭は こげ茶 #5A3E2B（黒 #000 なし）')
ok(os.path.getsize(REPO / 'audio' / 'bath.m4a') > 300000, '曲「あわあわ バスタイム」は そのまま')

def open_page(b, settings, reduced=False):
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True, locale='ja-JP', timezone_id='Asia/Tokyo',
                        reduced_motion='reduce' if reduced else 'no-preference')
    ctx.route(KIT.PATTERN, KIT._sync_handler)
    ctx.add_init_script("try{ if(!sessionStorage.getItem('__seed')){ localStorage.setItem('ofuro.settings', JSON.stringify(%s)); localStorage.setItem('ofuro.rev','3'); localStorage.setItem('ofuro.count','100'); sessionStorage.setItem('__seed','1'); } }catch(e){}" % settings)
    pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(BASE, wait_until='load'); pg.wait_for_timeout(500)
    return ctx, pg, errs

with sync_playwright() as p:
    b = p.chromium.launch()
    print('[2] 顔')
    ctx, pg, errs = open_page(b, '{mute:true,bgm:true,tutDone:true}')
    diff = pg.evaluate('''(()=>{ const M=['normal','blink','focused','happy','excited','worried','surprised']; const out=[];
      OfuroToys.TYPES.forEach((t,i)=>{ const set=new Set(); M.forEach(m=>{ const cv=document.createElement('canvas'); cv.width=cv.height=120; OfuroToys.draw(cv.getContext('2d'),i,60,64,34,0,1,m); set.add(cv.toDataURL()); }); out.push(set.size); });
      return out; })()''')
    ok(all(n >= 6 for n in diff), 'おもちゃ 7しゅ（ひよこ・かめ 入り）それぞれで 表情の 絵が ちがう', diff)
    ok(pg.locator('#hero-kyu img').count() == 1 and pg.locator('#kw-mark img').count() == 1 and 'KYUPPO WORKS' in pg.inner_text('.kw-credit'), 'タイトルに タオルの キュッポ・KYUPPO WORKS の マーク')
    pg.evaluate('__ofuro.start("normal")'); pg.wait_for_timeout(200)
    pg.evaluate("__ofuro.finish('stack')"); pg.wait_for_timeout(300)
    ok(pg.locator('#res-kyu img').count() == 1 and pg.get_attribute('#res-kyu', 'data-face') in ('wink', 'proud'), '結果に キュッポ', pg.get_attribute('#res-kyu', 'data-face'))
    ok('1' not in pg.inner_text('#res-kyu'), 'キュッポの 番号が 文字に まざらない（img）')
    pg.evaluate('__ofuro.start("stage", 1)'); pg.wait_for_timeout(200); pg.evaluate("__ofuro.finish('clear')"); pg.wait_for_timeout(300)
    ok(pg.get_attribute('#res-kyu', 'data-face') in ('proud', 'happy'), 'ステージ クリアは うれしい／えっへん', pg.get_attribute('#res-kyu', 'data-face'))
    pg.evaluate("document.getElementById('btn-select').click()"); pg.wait_for_timeout(200)
    ok(pg.locator('#sel-grid .sel-kyu img').count() == 1, 'ステージえらびの つぎの ステージに キュッポ')
    ok(not errs, 'エラー 0', errs); ctx.close()

    print('[3] 音：BGM（前の 曲）・ファンファーレ中は 小さく・iOS の もどし')
    ctx, pg, errs = open_page(b, '{mute:false,bgm:true,tutDone:true}')
    pg.mouse.click(30, 830); pg.wait_for_timeout(200)
    info = lambda: pg.evaluate('__ofuro.music()')
    pg.wait_for_function("__ofuro.music().playing==='bath'", timeout=8000)
    ok(info()['playing'] == 'bath', 'タイトルで「あわあわ バスタイム」', info())
    pg.evaluate('__ofuro.start("stage", 1)'); pg.wait_for_timeout(300)
    pg.evaluate("(()=>{ const s=__ofuro.sim(); s.end('clear'); })()"); pg.wait_for_timeout(200)
    ok(info()['ducked'], 'クリアの ファンファーレ中は 曲を 小さく', info())
    pg.evaluate("OfuroSound.ctx().suspend()"); pg.wait_for_timeout(150)
    ok(pg.evaluate('OfuroSound.state()') == 'suspended', '（止めた）')
    pg.mouse.click(30, 830); pg.wait_for_timeout(300)
    ok(pg.evaluate('OfuroSound.state()') == 'running', '止まった あとは 次の タップで もどる')
    sj = (REPO / 'js' / 'sound.js').read_text()
    ok("state !== 'running'" in sj and 'audioSession' in sj and 'master.gain.value = 0.45' in sj, 'interrupted でも もどす・消音スイッチでも 鳴る・master 0.45')
    ok(not errs, 'エラー 0', errs); ctx.close()

    print('[4] 動きを減らす：キュッポは 動かない')
    ctx, pg, errs = open_page(b, '{mute:true,tutDone:true}', reduced=True)
    ok(pg.evaluate("getComputedStyle(document.querySelector('#hero-kyu')).animationName") == 'none', 'タイトルの キュッポの ふわふわは 止まる')
    ok(not errs, 'エラー 0', errs); ctx.close()
    b.close()

print('\nぜんぶ OK（NG 0）' if not fails else '\nNG %d: %s' % (len(fails), fails))
sys.exit(1 if fails else 0)
