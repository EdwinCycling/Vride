"""Capture local WebGL checkpoints. Run with an installed Chromium and Playwright."""
import argparse
import base64
import json
from pathlib import Path
from playwright.sync_api import sync_playwright

p=argparse.ArgumentParser()
p.add_argument('--url',default='http://127.0.0.1:43025/tools/albula/preview.html')
p.add_argument('--browser',default='/usr/bin/chromium')
p.add_argument('--output',type=Path,required=True)
p.add_argument('--train-checks',action='store_true')
p.add_argument('--only',default='',help='Comma-separated checkpoint names')
a=p.parse_args()
a.output.mkdir(parents=True,exist_ok=True)
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=a.browser,headless=True,
        args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    page=browser.new_page(viewport={'width':900,'height':520},device_scale_factor=1)
    errors=[]
    page.on('pageerror',lambda e: (errors.append(str(e)),print('Page error',e,flush=True)))
    page.on('console',lambda m: (errors.append(m.text),print('Console error',m.text,flush=True)) if m.type=='error' else None)
    print('Opening preview',flush=True)
    page.goto(a.url,wait_until='domcontentloaded',timeout=120000)
    page.wait_for_function('window.preview && window.preview.ready()',timeout=180000)
    print('Preview ready',flush=True)
    checkpoints=[('surava',0,.08,False,None),('bergun',2,.08,False,None),
                 ('pass',3,.97,False,None),('palpuogna',3,.3082,True,None),
                 ('palpuogna-terug',3,.3356,True,None),
                 ('la-punt',4,.94,False,None)]
    if a.train_checks:
        sights=json.loads(Path(__file__).with_name('sightline-checks.json').read_text())
        checkpoints.extend((f'train-{i+1}',s['edge'],s['fraction'],s['reverse'],s['trainSeconds'])
                           for i,s in enumerate(sights[:3]))
    for name,edge,frac,reverse,train_time in checkpoints:
        if a.only and name not in a.only.split(','):continue
        if train_time is not None:
            page.evaluate('(t)=>window.preview.setTrainTime(t)',train_time)
        page.evaluate('([e,f,r])=>window.preview.seek(e,f,r)',[edge,frac,reverse])
        page.wait_for_function('window.preview.ready()',timeout=180000)
        page.wait_for_timeout(1800)
        print('Drawing',name,flush=True)
        encoded=page.evaluate("() => {window.preview.draw();return document.querySelector('canvas').toDataURL('image/png').split(',')[1]}")
        (a.output/(name+'.png')).write_bytes(base64.b64decode(encoded))
        print(name,page.evaluate('window.preview.diagnostics()'),flush=True)
    print('Browser errors:',errors,flush=True)
    browser.close()
    if errors: raise SystemExit(1)
