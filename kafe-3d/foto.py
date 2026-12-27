import sys, asyncio, http.server, threading, functools, json, time
from playwright.sync_api import sync_playwright
H = functools.partial(http.server.SimpleHTTPRequestHandler, directory='hasil')
class Q(http.server.SimpleHTTPRequestHandler):
    def __init__(s,*a,**k): super().__init__(*a, directory='hasil', **k)
    def log_message(s,*a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1',8099), Q); threading.Thread(target=srv.serve_forever, daemon=True).start()
def halaman(w=390,h=760,dpr=1.5,url='?foto=1&gerak=0'):
    p = sync_playwright().start()
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    g = b.new_page(viewport={'width':w,'height':h}, device_scale_factor=dpr)
    g.on('console', lambda m: print('konsol', m.type, m.text[:400])); g.on('pageerror', lambda e: print('ERR', str(e)[:500]))
    g.goto('http://127.0.0.1:8099/index.html'+url)
    g.wait_for_selector('body.siap, body.gagal', timeout=120000); g.wait_for_timeout(600)
    return p, b, g
