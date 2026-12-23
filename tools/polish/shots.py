"""キュッポのおふろ 磨き（設定書 v1）の 前後の 写真（390x844）→ shots/polish/<name>_<ver>.png ＋ contact_sheet.png
使い方: python3 tools/polish/shots.py [before] [after]
before は `git archive <rev> | tar -x -C /home/claude/polish_srv_ofuro/before`、after は この リポジトリへの リンク"""
import functools, http.server, socketserver, sys, threading, pathlib, base64, json
REPO = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO / 'tests'))
import kyuppo_kit_pw as KIT
from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw, ImageFont
ROOT = '/home/claude/polish_srv_ofuro'
OUT = REPO / 'shots' / 'polish'; OUT.mkdir(parents=True, exist_ok=True)
VERS = sys.argv[1:] or ['before', 'after']
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def end_headers(self): self.send_header('Cache-Control', 'no-store'); super().end_headers()
srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(Q, directory=ROOT)); srv.daemon_threads = True
threading.Thread(target=srv.serve_forever, daemon=True).start()
PORT = srv.server_address[1]
STARS = json.dumps({str(i): (i % 3) + 1 for i in range(1, 47)})
def snap(pg, name, ver): pg.screenshot(path=str(OUT / ('%s_%s.png' % (name, ver))))
FILL = "[[0,80,520],[1,140,540],[2,210,520],[3,280,530],[4,110,470],[1,230,460],[5,180,580]]"
with sync_playwright() as p:
    b = p.chromium.launch()
    for ver in VERS:
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True, locale='ja-JP', timezone_id='Asia/Tokyo')
        ctx.route(KIT.PATTERN, KIT._sync_handler)
        ctx.add_init_script("try{ if(!sessionStorage.getItem('__seed')){ localStorage.setItem('ofuro.settings', JSON.stringify({mute:true,bgm:false,tutDone:true})); localStorage.setItem('ofuro.rev','3'); localStorage.setItem('ofuro.count','100'); localStorage.setItem('ofuro.stars', '%s'); localStorage.setItem('ofuro.best','4120'); sessionStorage.setItem('__seed','1'); } }catch(e){} window.__ofuroSeed=777; Math.random=(()=>{let s=7;return()=>((s=(s*16807)%%2147483647)/2147483647);})();" % STARS)
        pg = ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto('http://127.0.0.1:%d/%s/index.html' % (PORT, ver), wait_until='load')
        pg.wait_for_timeout(2600); snap(pg, '1_title', ver)
        pg.click('#btn-stage'); pg.wait_for_timeout(500); snap(pg, '2_select', ver)
        for n in (5, 85):
            pg.evaluate('__ofuro.start("stage", %d)' % n); pg.wait_for_timeout(300)
            pg.evaluate("(()=>{ %s.forEach(a=>__ofuro.place(a[0],a[1],a[2])); })()" % FILL)
            pg.wait_for_timeout(2500); snap(pg, '3_stage%02d' % n, ver)
        pg.evaluate('__ofuro.start("normal")'); pg.wait_for_timeout(300)
        pg.evaluate("(()=>{ %s.forEach(a=>__ofuro.place(a[0],a[1],a[2])); __ofuro.place(0,95,420); __ofuro.place(0,60,400); })()" % FILL)
        pg.wait_for_timeout(1500); snap(pg, '4_endless', ver)
        pg.evaluate("(()=>{ for(let i=0;i<9;i++) __ofuro.place(i%5,60+i*28,250); })()"); pg.wait_for_timeout(2200); snap(pg, '5_danger', ver)
        pg.evaluate("__ofuro.finish('stack')"); pg.wait_for_timeout(1300); snap(pg, '6_result', ver)
        pg.evaluate('__ofuro.start("stage", 1)'); pg.wait_for_timeout(200); pg.evaluate("__ofuro.finish('clear')"); pg.wait_for_timeout(1300); snap(pg, '7_result_clear', ver)
        if ver == 'after':
            url = pg.evaluate('''()=>{ const cv=document.createElement('canvas'); cv.width=1200; cv.height=720; const c=cv.getContext('2d'); c.fillStyle='#E4F4F7'; c.fillRect(0,0,1200,720);
              const M=['normal','blink','focused','happy','excited','worried','surprised','sleepy']; c.font='bold 18px sans-serif'; c.textAlign='center'; c.fillStyle='#3A2630';
              M.forEach((m,j)=>c.fillText(m,170+j*135,28));
              OfuroToys.TYPES.forEach((t,i)=>{ c.textAlign='right'; c.fillText(t.name,90,75+i*98); c.textAlign='center'; M.forEach((m,j)=>OfuroToys.draw(c,i,170+j*135,70+i*98,34,0,1,m)); });
              return cv.toDataURL('image/png'); }''')
            (OUT / 'faces_after.png').write_bytes(base64.b64decode(url.split(',')[1]))
        print(ver, 'errors', errs); ctx.close()
    b.close()
names = sorted({f.name.rsplit('_', 1)[0] for f in OUT.glob('*_*.png') if not f.name.startswith(('contact', 'faces'))})
TW = 195; TH = 422
font = ImageFont.truetype('/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc', 16)
COLS = 3; cellw = TW * 2 + 24; cellh = TH + 30
rows = (len(names) + COLS - 1) // COLS
sheet = Image.new('RGB', (COLS * cellw + 10, rows * cellh + 10), '#20202a'); d = ImageDraw.Draw(sheet)
for i, n in enumerate(names):
    x0 = 10 + (i % COLS) * cellw; y0 = 10 + (i // COLS) * cellh
    d.text((x0, y0), n + '（左：前／右：後）', fill='#fff', font=font)
    for j, v in enumerate(['before', 'after']):
        f = OUT / ('%s_%s.png' % (n, v))
        if f.exists(): sheet.paste(Image.open(f).convert('RGB').resize((TW, TH)), (x0 + j * (TW + 6), y0 + 24))
sheet.save(OUT / 'contact_sheet.png')
print('sheet', OUT / 'contact_sheet.png')
