"""Capture the real Vride WebGL scene at five Ventoux stations.

Usage: python tools/ventoux/capture-ride-frames.py --output C:\\path\\to\\images
Requires Playwright and Chrome. Only local files are served. A simulated
trainer and test-only seek/look hooks are used. No production code is changed.
"""
import argparse
import base64
import json
import mimetypes
import os
import shutil
import subprocess
from pathlib import Path
from urllib.parse import unquote, urlparse

from playwright.sync_api import sync_playwright

HOOK = """if(testTrainerEnabled&&WORLD_ROUTE&&courseParams.get('qaVentoux')==='1'){
 window.__ventouxQA={start(){ $('startRide').click();if(!window.icsaActivity)startActivityNow('local-qa');if(window.icsaActivity)window.icsaActivity.paused=true;return !!window.icsaActivity;},
 seek(d,look,eye){window.__ventouxLook=look;window.__ventouxEye=eye;window.__ventouxFrame=null;window.__ventouxCount=0;window.__ventouxWantFrame=true;
 const r=worldSelectedTrial??worldSelectedCircuit;worldRouteRuntime=worldRouteRuntimeModule.createWorldRouteRuntime({graph:worldRouteRuntimeGraph,startNodeId:r.start,itinerary:r.legs,finite:!!worldSelectedTrial});
 if(d>0)worldRouteRuntime.advance(d);const s=worldRouteRuntime.getState();st.s=s.progressMeters;st.dist=s.progressMeters;st.v=0;return s;}};}"""


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--chrome', default=os.environ.get('VRIDE_CHROME') or shutil.which('google-chrome'))
    landmarks = ['simpson-omhoog', 'simpson-omlaag', 'simpson-rijrichting', 'klimbord', 'topbord']
    details = ['simpson-detail', 'klimbord-detail', 'topbord-detail']
    parser.add_argument('--landmarks', action='store_true', help='Capture the memorial and signs')
    parser.add_argument('--inspection', action='store_true', help='Capture close inspection views')
    parser.add_argument('--only', choices=['bos', 'splitsing', 'chalet', 'maanlandschap', 'finish'] + landmarks + details)
    args = parser.parse_args()
    root = Path(__file__).resolve().parents[2]
    out = args.output.resolve()
    out.mkdir(parents=True, exist_ok=True)
    chrome = args.chrome
    if not chrome:
        candidate = Path(r'C:\Program Files\Google\Chrome\Application\chrome.exe')
        chrome = str(candidate) if candidate.exists() else None
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=chrome, headless=True,
            args=['--enable-webgl', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        context = browser.new_context(viewport={'width': 1024, 'height': 576}, device_scale_factor=1, service_workers='block')

        def serve(route):
            url = urlparse(route.request.url)
            path = (root / unquote(url.path).lstrip('/')).resolve()
            if url.hostname != '127.0.0.1' or not path.is_relative_to(root) or not path.is_file() or '.git' in path.parts:
                route.abort()
                return
            if url.path in ('/account-bootstrap.js', '/account-ui.js', '/firebase/companion-desktop.js'):
                route.fulfill(content_type='text/javascript', body='window.vrideAccountUid=null;')
                return
            if url.path == '/ride.html':
                html = path.read_text(encoding='utf-8')
                marker = "worldRouteChoice = { startId, direction: circuit || trial ? 'forward' : direction, routeId: trial?.id || circuit?.id || null, race: window.vrideWorldRaceConfig };"
                assert marker in html
                html = html.replace(marker, marker + '\n' + HOOK)
                marker = 'const ventouxRendered=riding&&ventouxWorldScene?.frame('
                assert marker in html
                html = html.replace(marker, 'if(window.__ventouxEye)camera.position.set(...window.__ventouxEye); if(window.__ventouxLook)camera.lookAt(new V3(...window.__ventouxLook));\n  ' + marker)
                route.fulfill(content_type='text/html; charset=utf-8', body=html)
                return
            if url.path == '/assets/ventoux-runtime/world-scene.mjs':
                src = path.read_text(encoding='utf-8')
                marker = 'scene.renderExternal(camera,bike,offset,lighting);return true;'
                assert marker in src
                src = src.replace(marker, """scene.renderExternal(window.__ventouxEye?camera.clone(false):camera,window.__ventouxEye?null:bike,offset,lighting);
                  if(window.__ventouxWantFrame&&++window.__ventouxCount>=3){
                    window.__ventouxFrame=renderer.domElement.toDataURL('image/png');window.__ventouxWantFrame=false;
                  }return true;""")
                route.fulfill(content_type='text/javascript', body=src)
                return
            mime = 'text/javascript' if path.suffix in ('.js', '.mjs') else mimetypes.guess_type(str(path))[0] or 'application/octet-stream'
            route.fulfill(path=str(path), content_type=mime)

        context.route('**/*', serve)
        page = context.new_page()
        frames = [
            {'name': name, 'distance': distance, 'look': look, 'trial': 'tt-ventoux-bedoin-up'}
            for name, distance, look in [
                ('bos', 8625, None), ('splitsing', 15280, None),
                ('chalet', 15260, [26184.294, 1424, 4625.416]),
                ('maanlandschap', 19700, None), ('finish', 21180, [22816.679, 1924, 2356.145]),
            ]
        ]
        if args.landmarks or args.inspection or args.only in landmarks + details:
            frames = json.loads(subprocess.check_output(
                ['node', str(root / 'tools/ventoux/landmark-frames.mjs')], cwd=root, text=True))
            if not args.only:
                frames = [f for f in frames if (f['name'] in details) == args.inspection]
        measurements = []
        current_trial = None
        for frame in frames:
            name, distance, look, trial = (frame[k] for k in ('name', 'distance', 'look', 'trial'))
            if args.only and name != args.only:
                continue
            if trial != current_trial:
                page.goto('http://127.0.0.1:4179/ride.html?course=world&trial=' + trial +
                          '&testTrainer=1&testPowerWatts=0&qaVentoux=1',
                          wait_until='domcontentloaded', timeout=180000)
                page.wait_for_function('window.__ventouxQA && window.__ICSA_BOOT?.firstFrameAt', timeout=180000)
                assert page.evaluate('window.__ventouxQA.start()')
                current_trial = trial
            state = page.evaluate('([d,look,eye])=>window.__ventouxQA.seek(d,look,eye)', [distance, look, frame.get('eye')])
            page.wait_for_function('window.__ventouxFrame!==null', timeout=240000)
            data = page.evaluate('window.__ventouxFrame')
            (out / ('Ventoux-' + name + '.png')).write_bytes(base64.b64decode(data.split(',', 1)[1]))
            measurements.append({'landscape': name, 'distanceMeters': distance,
                                 'elevationMeters': state['position']['elevationMeters'], 'lookTarget': look})
            print(name, flush=True)
        (out / ('Ventoux-beeldposities' + ('-' + args.only if args.only else '') + '.json')).write_text(
            json.dumps(measurements, indent=2), encoding='utf-8')
        browser.close()


if __name__ == '__main__':
    main()
