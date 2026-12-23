#!/usr/bin/env python3
"""ステージの 見本の 写真（shots/stages/・コミットしない）。greedy ボットが 途中まで 遊んだ ところを ページで なぞって 撮り、1枚に ならべる。
使い方: python3 tools/contact.py [開始=31] [終わり=COUNT] [落とす数=16]"""
import functools, http.server, json, pathlib, socketserver, subprocess, sys, threading
REPO = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO / 'tests'))
import kyuppo_kit_pw as KIT
from playwright.sync_api import sync_playwright
from PIL import Image
a = int(sys.argv[1]) if len(sys.argv) > 1 else 31
z = int(sys.argv[2]) if len(sys.argv) > 2 else 0
K = sys.argv[3] if len(sys.argv) > 3 else '16'
OUT = REPO / 'shots' / 'stages'; OUT.mkdir(parents=True, exist_ok=True)
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *x): pass
srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(Q, directory=str(REPO)))
srv.daemon_threads = True
threading.Thread(target=srv.serve_forever, daemon=True).start()
with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True, locale='ja-JP')
    ctx.route(KIT.PATTERN, lambda r: r.abort())
    ctx.add_init_script("try{localStorage.setItem('ofuro.settings', JSON.stringify({mute:true,tutDone:true}));}catch(e){}")
    pg = ctx.new_page(); pg.goto('http://127.0.0.1:%d/index.html' % srv.server_address[1], wait_until='load'); pg.wait_for_timeout(400)
    if not z: z = pg.evaluate('OfuroStages.COUNT')
    plan = json.loads(subprocess.check_output(['node', str(REPO / 'tools' / 'replay.js'), str(a), str(z), K]))
    files = []
    for n in range(a, z + 1):
        q = plan[str(n)]
        pg.evaluate("""(q)=>{ window.__ofuroSeed=q.seed; __ofuro.start('stage', q.n); const s=__ofuro.sim(); let k=0;
          for(let i=0;i<q.steps && !s.over;i++){ if(k<q.moves.length && q.moves[k][0]===i){ s.drop(q.moves[k][1]); k++; } s.step(1/240); } }""", dict(q, n=n))
        pg.wait_for_timeout(2000)   # お題の 帯・キュッポの ひとことが 消えるまで
        f = OUT / ('stage%03d.png' % n); pg.screenshot(path=str(f)); files.append(f)
    # えらびの 画面（ぜんぶ クリア済みに して 各ページ）
    pg.evaluate("(()=>{const m={}; for(let i=1;i<=OfuroStages.COUNT;i++) m[i]=1+i%3; localStorage.setItem('ofuro.stars', JSON.stringify(m)); localStorage.setItem('ofuro.reach', String(OfuroStages.COUNT)); })()")
    pg.reload(wait_until='load'); pg.wait_for_timeout(400); pg.click('#btn-stage'); pg.wait_for_timeout(300)
    for k in range(pg.evaluate('Math.ceil(OfuroStages.COUNT/20)')):
        pg.evaluate("(k)=>{ while(__ofuro.selPage()>k) document.getElementById('sel-prev').click(); while(__ofuro.selPage()<k) document.getElementById('sel-next').click(); }", k)
        pg.wait_for_timeout(150); pg.screenshot(path=str(OUT / ('select-page%d.png' % (k + 1))))
    b.close()
# 10面ずつ 1枚に（5×2・半分の 大きさ）
for c in range(0, len(files), 10):
    part = files[c:c + 10]; W, H = 195, 422
    sheet = Image.new('RGB', (W * 5, H * ((len(part) + 4) // 5)), '#ffffff')
    for i, f in enumerate(part): sheet.paste(Image.open(f).convert('RGB').resize((W, H)), ((i % 5) * W, (i // 5) * H))
    name = OUT / ('sheet-%03d-%03d.png' % (a + c, a + c + len(part) - 1)); sheet.save(name); print(name)
