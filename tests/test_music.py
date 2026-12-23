#!/usr/bin/env python3
"""キュッポのおふろ：音楽（BGM）の確かめ（Playwright・chromium）
使い方: python3 tests/test_music.py
- タイトル・ステージえらび・おふろ で「あわあわ バスタイム」（bath）、結果は 音楽なし
- 「音 オフ」「BGM オフ」で 鳴らない（設定は のこる・効果音は 別）、遊び方の 間は 小さく
- ループの区間（m4a の 先頭の余白を のぞく）・ファイルの 大きさ・タブが 裏で 止まる・ページの エラーなし"""
import functools, http.server, os, pathlib, socketserver, sys, threading, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kyuppo_kit_pw as KIT
from playwright.sync_api import sync_playwright

REPO = pathlib.Path(__file__).resolve().parent.parent
fails = []
def ok(cond, msg, info=''):
    print(('  OK  ' if cond else '  NG  ') + msg + (('  … ' + str(info)) if info and not cond else ''), flush=True)
    if not cond: fails.append(msg)

class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(Q, directory=str(REPO)))
srv.daemon_threads = True
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = 'http://127.0.0.1:%d/index.html' % srv.server_address[1]

def info(pg): return pg.evaluate('__ofuro.music()')
def wait_play(pg, name, ms=20000):
    pg.wait_for_function("(()=>{const i=__ofuro.music(); return i && i.playing===%s})()" % json.dumps(name), timeout=ms)

sz = (REPO / 'audio' / 'bath.m4a').stat().st_size
ok(sz < 520000, 'audio/bath.m4a は 小さい（%d KB）' % (sz // 1024), sz)

with sync_playwright() as p:
    b = p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required'])
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True, locale='ja-JP', timezone_id='Asia/Tokyo')
    ctx.route(KIT.PATTERN, KIT._sync_handler)
    ctx.add_init_script("try{ if(!sessionStorage.getItem('__seed')){ localStorage.setItem('ofuro.settings', JSON.stringify({mute:false,tutDone:true})); sessionStorage.setItem('__seed','1'); } }catch(e){}")
    pg = ctx.new_page()
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: m.type == 'error' and errs.append(m.text))
    pg.goto(BASE, wait_until='load'); pg.wait_for_timeout(500)
    i = info(pg)
    ok(i['playing'] is None and not i['unlocked'], 'タップの前は 鳴らない', i)
    ok(pg.inner_text('#btn-bgm') == 'BGM オン', 'タイトルに「BGM オン」')
    pg.click('#btn-stage'); wait_play(pg, 'bath')
    i = info(pg)
    ok(pg.evaluate('__ofuro.screen()') == 'select' and i['playing'] == 'bath', '最初の タップで 曲が はじまる（ステージえらび）', i)
    rg = i['regions']['bath']
    ok(rg['priming'] is not None and abs(rg['end'] - rg['start'] - 60.952) < 0.01, 'ループ区間（elst を 読んで 60.95 秒）', rg)
    pg.click('#btn-sel-back'); pg.wait_for_timeout(300)
    ok(info(pg)['playing'] == 'bath', 'タイトルでも 同じ曲が つづく')
    pg.click('#btn-howto'); pg.wait_for_timeout(700)
    i = info(pg)
    ok(i['ducked'] and i['playing'] == 'bath', '遊び方の 間は 小さく', i)
    pg.evaluate("document.querySelectorAll('#tut button').forEach(()=>{})")
    pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
    if pg.evaluate("!document.getElementById('tut').hidden"):
        for _ in range(8):
            if pg.evaluate("document.getElementById('tut').hidden"): break
            pg.click('#tut-next'); pg.wait_for_timeout(150)
    pg.wait_for_timeout(700)
    ok(not info(pg)['ducked'], '遊び方を とじると もとの 大きさ', info(pg))
    if pg.evaluate("__ofuro.screen()") != 'title':
        pg.evaluate("document.getElementById('btn-quit') && document.getElementById('btn-quit').click()"); pg.wait_for_timeout(400)
        if pg.evaluate("__ofuro.screen()") == 'result': pg.click('#btn-title'); pg.wait_for_timeout(300)
    pg.click('#btn-start'); pg.wait_for_timeout(600)
    ok(pg.evaluate('__ofuro.screen()') == 'play' and info(pg)['playing'] == 'bath', 'おふろ（遊んでいる 間）も 同じ曲', info(pg))
    pg.click('#btn-sound2'); pg.wait_for_timeout(800)
    i = info(pg)
    ok(i['playing'] is None and pg.evaluate('OfuroSound.isMuted()'), '「消音」で 音楽も 効果音も 止まる', i)
    pg.click('#btn-sound2'); wait_play(pg, 'bath')
    ok(True, 'もう一度 押すと 曲に もどる')
    pg.click('#btn-quit'); pg.wait_for_timeout(900)
    ok(pg.evaluate('__ofuro.screen()') == 'result' and info(pg)['want'] is None and info(pg)['playing'] is None, '結果の 画面は 音楽なし', info(pg))
    pg.click('#btn-title'); wait_play(pg, 'bath')
    ok(True, 'タイトルに もどると また 曲')
    pg.click('#btn-bgm'); pg.wait_for_timeout(800)
    i = info(pg)
    ok(pg.inner_text('#btn-bgm') == 'BGM オフ' and i['playing'] is None and json.loads(pg.evaluate("localStorage.getItem('ofuro.settings')"))['bgm'] is False, '「BGM オフ」で 止まって のこる', i)
    ok(not pg.evaluate('OfuroSound.isMuted()'), 'BGM オフでも 効果音は オン')
    pg.reload(wait_until='load'); pg.wait_for_timeout(400)
    pg.click('#btn-stage'); pg.wait_for_timeout(900)
    ok(pg.inner_text('#btn-sel-back') != '' and info(pg)['playing'] is None, '読みこみ直しても BGM オフのまま', info(pg))
    pg.click('#btn-sel-back'); pg.wait_for_timeout(200)
    pg.click('#btn-bgm'); wait_play(pg, 'bath')
    ok(True, 'BGM オンに もどすと 曲')
    pg.evaluate("Object.defineProperty(document,'hidden',{configurable:true,get:()=>true}); document.dispatchEvent(new Event('visibilitychange'))"); pg.wait_for_timeout(300)
    ok(info(pg)['state'] == 'suspended', 'タブが 裏に 回ると 止まる', info(pg)['state'])
    pg.evaluate("Object.defineProperty(document,'hidden',{configurable:true,get:()=>false}); document.dispatchEvent(new Event('visibilitychange'))"); pg.wait_for_timeout(300)
    ok(info(pg)['state'] == 'running', 'もどると 再開', info(pg)['state'])
    ok(not errs, 'ページの エラーなし', errs)
    b.close()

print('\n%d NG' % len(fails) if fails else '\nALL OK')
sys.exit(1 if fails else 0)
