"""Run from the repository root with Python Playwright and local Chrome."""
import argparse
import json
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
folder = root / 'assets/landscape-objects/herriot'
parser = argparse.ArgumentParser()
parser.add_argument('--manifest', action='store_true', help='Regenerate catalog measurements')
parser.add_argument('--images', type=Path, help='Directory for eight ride views and contact sheet')
args = parser.parse_args()
errors = []

class Handler(SimpleHTTPRequestHandler):
    extensions_map = {'.mjs':'text/javascript', '.js':'text/javascript'}

    def __init__(self, *a, **kw):
        super().__init__(*a, directory=str(root), **kw)

    def log_message(self, *a):
        pass

with ThreadingHTTPServer(('127.0.0.1',0), Handler) as server, sync_playwright() as pw:
    threading.Thread(target=server.serve_forever, daemon=True).start()
    browser = pw.chromium.launch(channel='chrome',headless=True,args=['--enable-unsafe-swiftshader'])
    page = browser.new_page(viewport={'width':1600,'height':900})
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda msg: errors.append(msg.text) if msg.type=='error' else None)
    page.on('response', lambda res: errors.append(res.url) if res.status>=400 else None)
    base = f'http://127.0.0.1:{server.server_port}/tools/herriot-preview.html?manual'
    page.goto(base)
    page.wait_for_function('window.show!==undefined', timeout=15000)
    data = page.evaluate('audit()')
    data['files'] = {str(p.relative_to(root).as_posix()):p.stat().st_size for p in sorted(folder.glob('*.mjs'))}
    for a in data['assets']:
        for path in a['dependencies']:
            data['files'][path] = (root/path).stat().st_size
    catalog = folder/'manifest.json'
    if errors:
        raise RuntimeError(errors)
    if args.manifest:
        content = json.dumps(data,ensure_ascii=False,separators=(',',':')).replace('},{"id":"yorkshire.1940.', '},\n{"id":"yorkshire.1940.')
        catalog.write_bytes((content+'\n').encode())
    elif data != json.loads(catalog.read_text(encoding='utf-8')):
        raise RuntimeError('Catalog differs from audit')
    print(len(data['assets']), 'designs', flush=True)
    if args.images:
        args.images.mkdir(parents=True,exist_ok=True)
        for name in ('market','pub','farm','valley','bridge','pass','inn','meadow','sheet'):
            if name=='sheet':
                page.set_viewport_size({'width':2200,'height':3100})
            print(name, page.evaluate('n=>show(n)',name), flush=True)
            page.locator('canvas').screenshot(path=args.images/f'Dales-{name}.jpg',quality=94,timeout=60000)
    browser.close()
    server.shutdown()
if errors:
    raise RuntimeError(errors)
