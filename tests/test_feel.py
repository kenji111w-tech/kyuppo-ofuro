#!/usr/bin/env python3
"""手ざわり（あわ → 水面のきらめき・れんさ → 湯気と ほんのり あたたかい色）の確かめ。見た目だけで 点数・ルール・記録は変わらない。
使い方: python3 tests/test_feel.py"""
import functools, http.server, os, socketserver, sys, threading
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kyuppo_kit_pw as KIT
from playwright.sync_api import sync_playwright
import pathlib

REPO = pathlib.Path(__file__).resolve().parent.parent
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
SEEN = "try{ if(!sessionStorage.getItem('__seed')){ localStorage.setItem('ofuro.settings', JSON.stringify({mute:false,tutDone:true})); sessionStorage.setItem('__seed','1'); } }catch(e){}"
SPY = """window.__snd = []; (function w(){ const S = window.OfuroSound; if (!S) return setTimeout(w, 5);
  ['pop','chain','plop','drop','best','warn','over','tap','faucet'].forEach(k => { const f = S[k]; S[k] = function () { window.__snd.push(k); return f.apply(this, arguments); }; }); })();"""

def open_page(b, w=390, h=844, reduced=False):
    ctx = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1, has_touch=True, is_mobile=True,
                        locale='ja-JP', timezone_id='Asia/Tokyo', reduced_motion='reduce' if reduced else 'no-preference')
    ctx.route(KIT.PATTERN, KIT._sync_handler)
    ctx.add_init_script(SEEN); ctx.add_init_script(SPY)
    pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(BASE, wait_until='load'); pg.wait_for_timeout(500)
    return ctx, pg, errs

def fx(pg): return pg.evaluate('__ofuro.fx()')
def three(pg, t, xs): pg.evaluate('(a)=>{const s=__ofuro.sim(); const y=s.level; a[1].forEach(x=>__ofuro.place(a[0],x,y));}', [t, xs])
def start(pg):
    pg.evaluate("window.__ofuroSeed = 11; __ofuro.start('normal')"); pg.wait_for_timeout(150)
    pg.evaluate('__ofuro.sim().toys.length = 0; window.__snd.length = 0')

with sync_playwright() as p:
    b = p.chromium.launch()
    print('[1] あわになると 水面が きらっ（湯気・ぬくもりは れんさだけ）')
    ctx, pg, errs = open_page(b)
    start(pg)
    three(pg, 0, [80, 134, 188])
    pg.wait_for_function('__ofuro.fx().pops >= 1', timeout=3000, polling=16)
    pg.wait_for_timeout(60)
    f = fx(pg)
    ok(f['rings'] >= 1 and f['glints'] >= 5, 'あわ1回：水面の光のすじ と 星', f)
    ok(f['steam'] == 0 and f['warm'] == 0, '1回だけでは 湯気・ぬくもりなし', f)
    ok(f['moving'], '星は 左右に広がる', f)
    px = pg.evaluate('''(()=>{const c=document.getElementById('fx'); const g=c.getContext('2d'); const d=g.getImageData(0,0,c.width,c.height).data; let n=0; for(let i=3;i<d.length;i+=4) if(d[i]>0) n++; return n;})()''')
    ok(px > 50, 'きらめきが 重ねた画面に 描かれている', px)
    ok(pg.evaluate('__ofuro.sim().score') == 90, '点数は これまでどおり（90）')
    print('[2] れんさ：湯気が上がり、お湯が ほんのり あたたかい色に → だんだん消える')
    pg.wait_for_timeout(150)
    three(pg, 1, [150, 196, 242])
    pg.wait_for_function('__ofuro.fx().chains >= 1', timeout=3000, polling=16)
    pg.wait_for_timeout(120)
    f = fx(pg)
    ok(f['steam'] >= 5 and f['warm'] > 0.3, '2れんさ：湯気 と ぬくもり', f)
    wpx = pg.evaluate('''(()=>{const c=document.getElementById('fxw'); const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data; let n=0; for(let i=3;i<d.length;i+=4) if(d[i]>0) n++; return n;})()''')
    ok(wpx > 1000 and pg.evaluate("getComputedStyle(document.getElementById('fxw')).mixBlendMode") == 'soft-light', 'ぬくもりは お湯に なじませて重ねる', wpx)
    ok(pg.evaluate('[__ofuro.sim().score, __ofuro.sim().maxChain]') == [270, 2], '点数・れんさは これまでどおり（270・2れんさ）')
    w1 = fx(pg)['warm']; pg.wait_for_timeout(1500); w2 = fx(pg)['warm']
    ok(0 < w2 < w1, 'ぬくもりは だんだん うすくなる', (w1, w2))
    pg.wait_for_timeout(1500)
    f = fx(pg)
    ok(f['warm'] == 0 and f['steam'] == 0 and f['glints'] == 0 and f['rings'] == 0, '2.4秒ほどで ぜんぶ消える', f)
    snd = pg.evaluate('window.__snd')
    ok(snd.count('pop') == 2 and snd.count('chain') == 1, '音は これまでどおり（新しい音は足さない）', snd)
    ok(pg.evaluate("(()=>{const a=document.getElementById('cv').getBoundingClientRect(), b=document.getElementById('fx').getBoundingClientRect(); return Math.abs(a.x-b.x)<1&&Math.abs(a.y-b.y)<1&&Math.abs(a.width-b.width)<1&&Math.abs(a.height-b.height)<1;})()"),
       '重ねる画面は 湯ぶねと ぴったり同じ位置')
    ok(pg.evaluate("getComputedStyle(document.getElementById('fx')).pointerEvents") == 'none', '重ねた画面は 操作のじゃまをしない')
    # 新しく始めると 消える
    three(pg, 0, [80, 134, 188]); pg.wait_for_timeout(450)
    pg.evaluate("__ofuro.start('normal')"); pg.wait_for_timeout(30)
    f = fx(pg)
    ok(f['glints'] == 0 and f['rings'] == 0 and f['steam'] == 0 and f['warm'] == 0, 'はじめから だと 効果は のこらない', f)
    # 結果の画像（湯ぶねの写し）に 効果は 入らない＝別のキャンバス
    ok(pg.evaluate("document.getElementById('fx') !== document.getElementById('cv')"), '効果は 別の画面（結果の画像の写しには 入らない）')
    ok(not errs, 'エラー 0', errs)
    ctx.close()

    print('[3] 動きを減らす設定：星は 動かない・湯気は 上がらない（うすく出て消える）')
    ctx, pg, errs = open_page(b, reduced=True)
    start(pg)
    three(pg, 0, [80, 134, 188])
    pg.wait_for_function('__ofuro.fx().pops >= 1', timeout=3000, polling=16)
    f = fx(pg)
    ok(not f['moving'] and f['glints'] > 0, '動きを減らす：星は その場で 光って消える', f)
    pg.wait_for_timeout(150); three(pg, 1, [150, 196, 242])
    pg.wait_for_function('__ofuro.fx().chains >= 1', timeout=3000, polling=16)
    ok(pg.evaluate('[__ofuro.sim().score]') == [270], '動きを減らす：点数は同じ')
    ok(not errs, 'エラー 0', errs)
    ctx.close()

    print('[4] 3サイズ：湯ぶねと ぴったり・はみ出さない')
    for w, h in ((320, 568), (375, 667), (390, 844)):
        ctx, pg, errs = open_page(b, w, h)
        start(pg); three(pg, 0, [80, 134, 188]); pg.wait_for_timeout(400)
        r = pg.evaluate("(()=>{const a=document.getElementById('cv').getBoundingClientRect(), b=document.getElementById('fx').getBoundingClientRect(), c=document.getElementById('fxw').getBoundingClientRect(); return [Math.abs(a.x-b.x)<1&&Math.abs(a.y-b.y)<1&&Math.abs(a.width-b.width)<1&&Math.abs(a.height-b.height)<1&&Math.abs(c.x-a.x)<1&&Math.abs(c.height-a.height)<1, document.documentElement.scrollWidth<=innerWidth, document.documentElement.scrollHeight<=innerHeight+1];})()")
        ok(all(r) and not errs, '%dx%d：重ねる画面が ぴったり・はみ出さない' % (w, h), (r, errs))
        ctx.close()
    b.close()

print('\n%s（NG %d）' % ('ぜんぶ OK' if not fails else 'NG あり', len(fails)))
sys.exit(1 if fails else 0)
