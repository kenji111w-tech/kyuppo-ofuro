#!/usr/bin/env python3
"""キュッポのおふろ：ステージ（v3・60面。100 まで ふやす）の 確かめ（Playwright・chromium ＋ node のボット）
使い方: python3 tests/test_stages100.py        （BOT=0 で ボットの 確かめを とばす）
- どのステージも 読みこめる・お題の 文が 帯に 入る・しかけ（いわ・かめ・せん）の 動き
- エンドレス／今日の1回 には しかけが 出ない（並びは v2 と 同じ）
- ステージえらび：1ページ 2章（20面）・ページ送り・3つの 画面サイズ
- 記録の 引きつぎ：見直した ステージの ★だけ 消す・前の ★は ofuro.stars.v2・進んだ ところは そのまま・お知らせは 1回
- 音楽は 画面で 切りかわる（えらび・おふろ＝bath、結果＝なし）
- どのステージも greedy ボットが 8回の うち 1回は クリアできる（tools/verify.js）"""
import functools, http.server, json, os, pathlib, socketserver, subprocess, sys, threading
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
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store'); super().end_headers()
srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(Q, directory=str(REPO)))
srv.daemon_threads = True
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = 'http://127.0.0.1:%d/index.html' % srv.server_address[1]

# ボットは 先に 裏で 走らせておく（2本）
bots = []
if os.environ.get('BOT', '1') != '0':
    for start in (1, 2):
        bots.append(subprocess.Popen(['node', str(REPO / 'tools' / 'verify.js'), str(start), '999', '8', '2'], stdout=subprocess.PIPE, text=True))

def open_page(b, w=390, h=844, init='', mute=True, args=None):
    ctx = b.new_context(viewport={'width': w, 'height': h}, has_touch=True, is_mobile=True, locale='ja-JP', timezone_id='Asia/Tokyo')
    ctx.route(KIT.PATTERN, KIT._sync_handler)
    ctx.add_init_script("try{ if(!sessionStorage.getItem('__seed')){ localStorage.setItem('ofuro.settings', JSON.stringify({mute:%s,tutDone:true})); %s sessionStorage.setItem('__seed','1'); } }catch(e){}" % ('true' if mute else 'false', init))
    pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: m.type == 'error' and not KIT.is_kit_noise(m) and errs.append(m.text))
    pg.goto(BASE, wait_until='load'); pg.wait_for_timeout(500)
    return ctx, pg, errs
def ls(pg, k):
    v = pg.evaluate("localStorage.getItem('ofuro.%s')" % k)
    return None if v is None else json.loads(v)

STAMP_JS = '''() => { const s = document.querySelector('.kyb-stamp'); if (!s) return ['刻印なし']; const r = s.getBoundingClientRect(), bad = [];
  document.querySelectorAll('#scr-select button').forEach(e => { if (!e.getClientRects().length) return; const q = e.getBoundingClientRect();
    if (q.left < r.right && q.right > r.left && q.top < r.bottom + 4 && q.bottom + 4 > r.top) bad.push(e.id || e.textContent); });
  if (document.documentElement.scrollWidth > innerWidth + 0.5) bad.push('横スクロール'); return bad; }'''

with sync_playwright() as p:
    b = p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required'])

    print('[どのステージも 読みこめる]')
    ctx, pg, errs = open_page(b, w=320, h=568)
    COUNT = pg.evaluate('OfuroStages.COUNT')
    ok(COUNT >= 60 and COUNT % 10 == 0, 'ステージの数 %d（10 の 倍数・60 以上）' % COUNT)
    ok(pg.evaluate('OfuroStages.CHAPTERS.length * OfuroStages.PER_CHAPTER') == COUNT, '章の 見出しが ステージの数と 合う')
    r = pg.evaluate('''(()=>{ const ST=OfuroStages, S=OfuroSim, bad=[], kinds={}; let prev='';
      for(let n=1;n<=ST.COUNT;n++){ const ru=ST.rules(n-1), g=ru.goal, t=ST.goalText(g);
        kinds[g.k]=(kinds[g.k]||0)+1;
        if(!t || /undefined|NaN/.test(t)) bad.push([n,'お題の文',t]);
        if(!(ru.limit>=8 && ru.limit<=90)) bad.push([n,'落とせる数',ru.limit]);
        if(!(ru.water>=100 && ru.water<=210 && ru.rate>0 && ru.rate<=1.2 && ru.dropW>0 && ru.grow>0)) bad.push([n,'お湯',ru.water,ru.rate]);
        const same = g.k+(g.t==null?'':g.t)+(g.c||''); if(same===prev && n>2 && (n-1)%ST.PER_CHAPTER!==0) bad.push([n,'前と同じ お題',same]); prev=same;
        if(g.k==='type'){ const set = ru.set || [...Array(ru.types).keys()]; if(set.indexOf(g.t)<0) bad.push([n,'お題の種類が 出ない',g.t]); }
        if(g.k==='drain' && !(ru.plugEvery>0 && ru.drain>0 && Math.floor(ru.limit/ru.plugEvery)>=g.n+1)) bad.push([n,'せんが 足りない']);
        (ru.rocks||[]).forEach(q=>{ if(q.x-q.r<S.TL-1||q.x+q.r>S.TR+1||q.h-q.r<-1||q.h+q.r>S.FLOOR-S.RIM-60) bad.push([n,'いわの 場所',q]); });
        const s=new S.Sim({seed:n, rules:ru}); for(let i=0;i<6;i++){ s.cool=0; s.drop(60+i*47); for(let k=0;k<120;k++) s.step(1/240); }
        if(!isFinite(s.level) || s.toys.some(t=>!isFinite(t.x+t.y))) bad.push([n,'計算']);
      }
      return {bad, kinds}; })()''')
    ok(not r['bad'], 'お題・落とせる数・お湯・いわの 場所・計算（章の 中で 同じ お題が 2面 つづかない）', r['bad'])
    ok(all(r['kinds'].get(k, 0) >= 4 for k in ('groups', 'type', 'chain', 'big', 'score', 'drain')), 'お題は 6種類を まぜる', r['kinds'])
    r = pg.evaluate('''(()=>{ const ST=OfuroStages, bad=[]; ST.list.forEach((s,i)=>{ const g=s.goal, min = g.k==='groups' ? 3*g.n : g.k==='type' ? g.n : 3;
        if(!(s.s3>s.s2 && s.s2>=1 && s.s3<=s.limit-min)) bad.push([i+1,s.limit,s.s3,s.s2,min]);
        if(ST.stars(s.limit,i)!==3 || ST.stars(s.s3,i)!==3 || ST.stars(s.s3-1,i)!==2 || ST.stars(s.s2,i)!==2 || ST.stars(s.s2-1,i)!==1 || ST.stars(0,i)!==1) bad.push([i+1,'stars']); }); return bad; })()''')
    ok(not r, '★3 は どのステージでも 取れる 数（「あわを n回」は 3n個で ★3 に 届く）・★3 > ★2 ≧ 1', r)
    bad = []
    for n in list(range(1, COUNT + 1)):
        pg.evaluate("__ofuro.start('stage', %d)" % n)
        if pg.evaluate("document.getElementById('goalbar').scrollWidth > document.getElementById('goalbar').clientWidth + 1 || document.getElementById('goal-no').textContent !== '%d' || document.getElementById('goal-text').scrollWidth > document.getElementById('goal-text').clientWidth + 1" % n): bad.append(n)
    ok(not bad, '320px でも お題の 帯に 文が 入る（全ステージ）', bad)
    ok(not errs, 'エラー 0', errs)
    ctx.close()

    print('[しかけ：いわ・かめ・せん]')
    ctx, pg, errs = open_page(b)
    r = pg.evaluate('''(()=>{ const S=OfuroSim; const s=new S.Sim({seed:5, rules:{rate:0, dropW:0, rocks:[{x:180,h:150,r:22}], limit:99, goal:{k:'groups',n:99}}});
      const q=s.rocks[0], q0=JSON.stringify(q); let minGap=1e9; const xs=[180,175,186,180,120,240,180,182];
      for(const x of xs){ s.cool=0; s.queue[0]=s.drops%2?1:3; s.queue[1]=2; s.drop(x); for(let k=0;k<300;k++){ s.step(1/240); for(const t of s.toys) minGap=Math.min(minGap, Math.hypot(t.x-q.x,t.y-q.y)-t.r-q.r); } }
      const lv0=new S.Sim({seed:5, rules:{rate:0,dropW:0}}).level, s2=new S.Sim({seed:5, rules:{rate:0,dropW:0,water:200,rocks:[{x:180,h:150,r:22}]}}); for(let k=0;k<480;k++) s2.step(1/240);
      return {same: JSON.stringify(q)===q0, minGap, y:q.y, floor:S.FLOOR, n:s.toys.length, rise: (S.FLOOR-s2.level)-200}; })()''')
    ok(r['same'] and abs(r['y'] - (r['floor'] - 150)) < 1e-9, 'いわは 動かない（底から 150 の 高さ）', r)
    ok(r['minGap'] > -4 and r['n'] >= 5, 'おもちゃは いわに めりこまない（いちばん 近くて %.1f）' % r['minGap'], r)
    ok(1.0 < r['rise'] < 2.0, '沈んだ いわは お湯を 押しのける（+%.2f）' % r['rise'], r)
    r = pg.evaluate('''(()=>{ const S=OfuroSim, T=OfuroToys; const s=new S.Sim({seed:6, rules:{rate:0, dropW:0, set:[0,5], limit:99, goal:{k:'type',t:5,n:3}}});
      s.queue[0]=5; s.cool=0; const k1=s.drop(100); s.queue[0]=0; s.cool=0; const d=s.drop(250); for(let k=0;k<240*4;k++) s.step(1/240);
      const a={ky:k1.y, kr:k1.r, dy:d.y, lv:s.level, floor:S.FLOOR};
      [150,200].forEach(x=>{ s.queue[0]=5; s.cool=0; s.drop(x); for(let k=0;k<240*3;k++) s.step(1/240); });
      a.over=s.over; a.tp=s.typePops[5]; a.name=T.TYPES[5].name; a.left=s.toys.length; return a; })()''')
    ok(abs(r['ky'] - (r['floor'] - r['kr'])) < 2 and r['dy'] < r['lv'] + 20, 'かめは 底に しずむ・ぷかどりは 浮く', r)
    ok(r['over'] == 'clear' and r['tp'] == 3 and r['name'] == 'かめ', '底の かめ 3つで あわ（お題「かめを 3個」クリア）', r)
    r = pg.evaluate('''(()=>{ const S=OfuroSim; const mk=()=>new S.Sim({seed:7, rules:{rate:0, dropW:0, water:150, plugEvery:4, drain:14, limit:99, goal:{k:'drain',n:2}}});
      const s=mk(), flags=[]; for(let i=0;i<9;i++){ flags.push([s.plugAt(0), s.plugAt(1)]); s.cool=0; s.queue[0]=i%4===3?1:[0,2,3][i%3]; const t=s.drop(60+(i%5)*55); flags[i].push(t.plug); for(let k=0;k<200;k++) s.step(1/240); }
      // せんつき 1つ＋ふつう 2つを あわに
      const s2=mk(); for(let k=0;k<240;k++) s2.step(1/240);
      const H=x=>S.FLOOR-x.level, h0=H(s2); [120,168,216].forEach((x,i)=>{ const t=s2.add(1,x,s2.level); t.plug=i===1; });
      for(let k=0;k<240*2;k++) s2.step(1/240); const h1=H(s2), d1=s2.drained, o1=s2.over;
      [120,168,216].forEach((x,i)=>{ const t=s2.add(1,x,s2.level); t.plug=true; }); for(let k=0;k<240*2;k++) s2.step(1/240);
      const s3=new S.Sim({seed:7, rules:{rate:0, dropW:0, water:75, plugEvery:4, drain:14}}); [120,168,216].forEach(x=>{ s3.add(1,x,s3.level).plug=true; }); for(let k=0;k<240*2;k++) s3.step(1/240);
      return {flags, h0, h1, d1, o1, d2:s2.drained, o2:s2.over, low:H(s3), min:S.MIN_WATER}; })()''')
    ok(all(f[0] == f[2] for f in r['flags']) and [f[2] for f in r['flags']] == [False, False, False, True, False, False, False, True, False] and r['flags'][2][1] is True, 'せんの しるしは 4個ごと・「つぎ」にも 見える', r['flags'])
    ok(9 < r['h0'] - r['h1'] < 15 and r['d1'] == 1 and r['o1'] is None, 'せんつきを あわにすると 水位が 下がる（%.1f → %.1f）' % (r['h0'], r['h1']), r)
    ok(r['d2'] == 4 and r['o2'] == 'clear', 'お題「せんを 2個 ぬく」クリア', r)
    ok(r['low'] >= r['min'] - 0.5, '水位は 下限（%d）より 下がらない（%.1f）' % (r['min'], r['low']), r)
    # エンドレス・今日の1回 には しかけが 出ない／並びは v2 と 同じ
    r = pg.evaluate('''(()=>{ const S=OfuroSim; const s=new S.Sim({seed:__ofuro.dailySeed('2026-12-14')}); const seq=[]; let plug=false;
      for(let i=0;i<200;i++){ seq.push(s.queue[0]); plug=plug||s.plugAt(0)||s.plugAt(1); s.queue.shift(); s.drops++; s.queue.push(s.pick()); }
      return {max:Math.max(...seq), plug, rocks:s.rocks.length, head:seq.slice(0,24).join(''), ru:[s.rules.water,s.rules.rate,s.rules.dropW,s.rules.grow,s.rules.growMax]}; })()''')
    ok(r['max'] == 4 and not r['plug'] and r['rocks'] == 0, 'エンドレス／今日の1回 に かめ・せん・いわ は 出ない', r)
    ok(r['head'] == '021000302232020240404214' and r['ru'] == [110, 0.2, 0.1, 0.012, 1.25], '今日の1回 の 並び・ルールは v2 と 同じ（2026-12-14）', r)
    # 画面：せんの しるしが「つぎ」に 出る・いわが 描かれる
    pg.evaluate("__ofuro.start('stage', 51)"); pg.wait_for_timeout(200)
    px = pg.evaluate('''(()=>{ const s=__ofuro.sim(); const grab=()=>{ const c=document.getElementById('next-cv'); return c.toDataURL().length; };
      const a=grab(); s.drops=s.rules.plugEvery-2; return [a, s.plugAt(1)]; })()''')
    pg.wait_for_timeout(200)
    ok(px[1] and pg.evaluate("document.getElementById('next-cv').toDataURL().length") != px[0], '「つぎ」の 絵に せんの しるしが つく')
    ok(pg.inner_text('#goal-text') == 'せんを 2個 ぬく', 'お題の 帯「せんを 2個 ぬく」', pg.inner_text('#goal-text'))
    ok(not errs, 'エラー 0', errs)
    ctx.close()

    print('[ステージえらび：ページ・3つの 画面サイズ]')
    for (w, h) in [(320, 568), (375, 667), (390, 844)]:
        tag = '%dx%d' % (w, h)
        ctx, pg, errs = open_page(b, w=w, h=h)
        pg.click('#btn-stage'); pg.wait_for_timeout(250)
        ok(pg.locator('#sel-grid button').count() == 20 and pg.locator('#sel-grid .sel-ch').count() == 2, tag + ' 1ページに 2章・20ステージ')
        ok(pg.is_disabled('#sel-prev') and not pg.is_disabled('#sel-next') and pg.inner_text('#sel-page') == '1〜20', tag + ' はじめは 1ページ目')
        nb = pg.locator('#sel-next').bounding_box()
        ok(nb['y'] + nb['height'] <= h and nb['x'] + nb['width'] <= w + 0.5, tag + ' ページ送りが 画面に 入る', nb)
        ok(nb['height'] >= 40 and pg.locator('#sel-grid button').first.bounding_box()['height'] >= 44, tag + ' ボタンは 押しやすい 大きさ', nb)
        ok(not pg.evaluate(STAMP_JS), tag + ' 刻印が ボタンに 重ならない', pg.evaluate(STAMP_JS))
        ok(pg.evaluate("[...document.querySelectorAll('.sel-ch')].every(e=>e.scrollWidth<=e.clientWidth+1)"), tag + ' 章の 見出しが はみ出さない')
        pages = COUNT // 20
        for k in range(1, pages):
            pg.click('#sel-next'); pg.wait_for_timeout(120)
        ok(pg.inner_text('#sel-page') == '%d〜%d' % (COUNT - 19, COUNT) and pg.is_disabled('#sel-next') and pg.locator('#sel-grid button').last.get_attribute('data-n') == str(COUNT), tag + ' さいごの ページ', pg.inner_text('#sel-page'))
        ok(pg.locator('#sel-dots i').count() == pages, tag + ' ページの 点 %d' % pages)
        pg.click('#sel-grid button >> nth=0', force=True); pg.wait_for_timeout(150)
        ok(pg.evaluate('__ofuro.screen()') == 'select', tag + ' まだの ステージは はじまらない')
        ok(not errs, tag + ' エラー 0', errs)
        ctx.close()

    print('[記録の 引きつぎ（v2 → v3）]')
    CHANGED = None
    old = {str(i): (3 if i % 2 else 2) for i in range(1, 13)}
    ctx, pg, errs = open_page(b, init="localStorage.setItem('ofuro.stars', %s); localStorage.setItem('ofuro.best','777');" % json.dumps(json.dumps(old)))
    CHANGED = pg.evaluate('OfuroStages.CHANGED')
    ok(len(CHANGED) >= 1 and all(1 <= n <= 30 for n in CHANGED), '見直しで 変えた ステージ（1〜30 の 中）: %s' % CHANGED)
    want = {k: v for k, v in old.items() if int(k) not in CHANGED}
    gone = sorted(int(k) for k in old if int(k) in CHANGED)
    ok(ls(pg, 'stars') == want, '変えた ステージの ★だけ 消える', ls(pg, 'stars'))
    ok(ls(pg, 'stars.v2') == old, '前の ★は ofuro.stars.v2 に 丸ごと のこる')
    ok(ls(pg, 'reach') == 13 and ls(pg, 'rev') == 3 and ls(pg, 'best') == 777, '進んだ ところ（13 まで）・自己ベストは そのまま', [ls(pg, 'reach'), ls(pg, 'rev')])
    ok(all(pg.evaluate('__ofuro.unlocked(%d)' % n) for n in range(1, 14)) and not pg.evaluate('__ofuro.unlocked(14)'), '1〜13 は 遊べる・14 は まだ')
    ok('つぎは 13' in pg.inner_text('#stage-sub'), 'つぎは 13（★を 消した 前の ステージには もどさない）', pg.inner_text('#stage-sub'))
    pg.click('#btn-stage'); pg.wait_for_timeout(250)
    ok(pg.is_visible('#sel-notice') and all(str(n) in pg.inner_text('#sel-notice-text') for n in gone) and str(COUNT) in pg.inner_text('#sel-notice-text'), 'お知らせ（ふえた・作りなおした ステージ）が 出る', pg.inner_text('#sel-notice-text'))
    nbx = pg.locator('#sel-next').bounding_box()
    ok(nbx['y'] + nbx['height'] <= 844, 'お知らせが 出ていても ページ送りが 画面に 入る', nbx)
    cls = pg.evaluate("[...document.querySelectorAll('#sel-grid button')].map(b=>b.className)")
    ok(all(c != 'lock' for c in cls[:13]) and cls[13] == 'lock', 'えらびの 画面：13 まで 押せる', cls[:15])
    pg.click('#sel-notice-ok'); pg.wait_for_timeout(100)
    ok(not pg.is_visible('#sel-notice') and ls(pg, 'notice') is None, '「わかった」で 消える')
    pg.reload(wait_until='load'); pg.wait_for_timeout(400)
    ok(ls(pg, 'stars') == want and ls(pg, 'stars.v2') == old, '開き直しても もう 消さない（1回だけ）')
    pg.click('#btn-stage'); pg.wait_for_timeout(200)
    ok(not pg.is_visible('#sel-notice'), 'お知らせは 1回だけ')
    # クリアで 進む（reach）
    pg.evaluate("__ofuro.start('stage', 13)"); pg.wait_for_timeout(100)
    pg.evaluate("(()=>{const s=__ofuro.sim(); s.rules.goal={k:'groups',n:1}; s.toys.length=0; [130,184,238].forEach(x=>__ofuro.place(0,x,s.level));})()")
    pg.wait_for_function('__ofuro.screen()==="result"', timeout=6000)
    ok(ls(pg, 'reach') == 14 and pg.evaluate('__ofuro.unlocked(14)'), 'クリアすると つぎが 遊べる（reach 14）', ls(pg, 'reach'))
    keys = pg.evaluate('Object.keys(localStorage)')
    ok(all(k.startswith('ofuro.') for k in keys), 'localStorage の キーは ofuro. だけ', keys)
    ok(not errs, 'エラー 0', errs)
    ctx.close()
    ctx, pg, errs = open_page(b)
    ok(ls(pg, 'rev') == 3 and ls(pg, 'stars.v2') is None and ls(pg, 'notice') is None and ls(pg, 'reach') is None, 'はじめての 人：写しも お知らせも なし')
    pg.click('#btn-stage'); pg.wait_for_timeout(200)
    ok(not pg.is_visible('#sel-notice') and pg.evaluate("[...document.querySelectorAll('#sel-grid button')].filter(b=>b.classList.contains('lock')).length") == 19, 'はじめは ステージ1 だけ')
    ctx.close()
    # 31 より先まで 進んだ 人：つぎの ステージの ページが 開く
    far = {str(i): 2 for i in range(1, 31)}
    ctx, pg, errs = open_page(b, init="localStorage.setItem('ofuro.stars', %s); localStorage.setItem('ofuro.rev','3'); localStorage.setItem('ofuro.reach','31');" % json.dumps(json.dumps(far)))
    ok('つぎは 31' in pg.inner_text('#stage-sub') and ('/ %d' % (COUNT * 3)) in pg.inner_text('#stage-sub'), 'タイトル：★の 合計と つぎは 31', pg.inner_text('#stage-sub'))
    pg.click('#btn-stage'); pg.wait_for_timeout(200)
    ok(pg.inner_text('#sel-page') == '21〜40' and pg.locator('#sel-grid button.next').get_attribute('data-n') == '31', 'えらび：21〜40 の ページが 開き 31 が つぎ', pg.inner_text('#sel-page'))
    ok('いわ' in pg.inner_text('#sel-grid'), '章の 見出し「いわの おふろ」')
    pg.click('#sel-grid button.next'); pg.wait_for_timeout(300)
    ok(pg.evaluate('__ofuro.screen()') == 'play' and pg.evaluate('__ofuro.sim().rocks.length') >= 1 and pg.inner_text('#goal-no') == '31', 'ステージ31 が 始まり いわが ある')
    ok(not errs, 'エラー 0', errs)
    ctx.close()

    print('[音楽は 画面で 切りかわる]')
    ctx, pg, errs = open_page(b, mute=False)
    wait = lambda name: pg.wait_for_function("(()=>{const i=__ofuro.music(); return i && i.playing===%s})()" % json.dumps(name), timeout=20000)
    pg.click('#btn-stage'); wait('bath')
    ok(True, 'ステージえらびで 曲（bath）')
    pg.click('#sel-next'); pg.wait_for_timeout(300)
    ok(pg.evaluate('__ofuro.music().playing') == 'bath', 'ページを 送っても 曲は つづく')
    pg.evaluate("__ofuro.start('stage', 41)"); pg.wait_for_timeout(400)
    ok(pg.evaluate('__ofuro.music().playing') == 'bath', 'おふろ（ステージ41）も 同じ曲')
    pg.click('#btn-quit'); pg.wait_for_timeout(900)
    i = pg.evaluate('__ofuro.music()')
    ok(pg.evaluate('__ofuro.screen()') == 'result' and i['want'] is None and i['playing'] is None, '結果は 音楽なし', i)
    pg.click('#btn-select'); wait('bath')
    ok(True, 'ステージえらびに もどると また 曲')
    ok(not errs, 'エラー 0', errs)
    ctx.close()
    b.close()

if bots:
    print('[どのステージも greedy ボットが クリアできる（8回の うち 1回 以上）]')
    rows = []
    for pr in bots:
        out, _ = pr.communicate(timeout=3000)
        rows += [json.loads(l) for l in out.splitlines() if l.startswith('{')]
    rows.sort(key=lambda r: r['n'])
    ok(len(rows) >= 60, 'ボットが 全ステージを 遊んだ（%d）' % len(rows))
    bad = [r['n'] for r in rows if not r['clear']]
    ok(not bad, 'クリアできない ステージは ない', bad)
    first = sum(1 for r in rows if r['tries'] == 1)
    print('     1回目で クリア: %d / %d' % (first, len(rows)))

print('\n%d NG' % len(fails) if fails else '\nALL OK')
sys.exit(1 if fails else 0)
