"""Exercise the local Vride route picker with Playwright and installed Chrome.

Run from the repository root with Python and the playwright package installed.
No account, trainer, external network or production data is used.
"""
from pathlib import Path
from urllib.parse import unquote, urlparse
import mimetypes
import os
import shutil

from playwright.sync_api import sync_playwright


def main():
    root = Path(__file__).resolve().parents[2]
    origin = 'http://127.0.0.1:4179'
    chrome = os.environ.get('VRIDE_CHROME') or shutil.which('chrome') or shutil.which('google-chrome')
    if not chrome:
        candidate = Path(r'C:\Program Files\Google\Chrome\Application\chrome.exe')
        chrome = str(candidate) if candidate.exists() else None
    with sync_playwright() as playwright:
            browser = playwright.chromium.launch(executable_path=chrome, headless=True,
                args=['--enable-webgl', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
            context = browser.new_context(service_workers='block', viewport={'width': 1100, 'height': 800})

            def local_only(route):
                url = route.request.url
                path = (root / unquote(urlparse(url).path).lstrip('/')).resolve()
                if not url.startswith(origin + '/') or not path.is_relative_to(root) or not path.is_file() or '.git' in path.parts:
                    route.abort()
                elif any(url.split('?')[0].endswith(p) for p in
                         ('/account-bootstrap.js', '/account-ui.js', '/firebase/companion-desktop.js')):
                    route.fulfill(content_type='text/javascript', body='window.vrideAccountUid=null;')
                elif url.split('?')[0].endswith('/ride.html'):
                    html = (root / 'ride.html').read_text(encoding='utf-8')
                    marker = '// Open the ordinary picker directly only from an explicit local preview link.'
                    assert marker in html
                    route.fulfill(content_type='text/html; charset=utf-8', body=html.replace(
                        marker, 'window.__vridePickerReady=true;\n' + marker))
                else:
                    mime = 'text/javascript' if path.suffix in ('.js', '.mjs') else mimetypes.guess_type(str(path))[0] or 'application/octet-stream'
                    route.fulfill(path=str(path), content_type=mime)

            context.route('**/*', local_only)
            page = context.new_page()
            page.on('pageerror', lambda error: print('Browserfout:', error, flush=True))
            page.goto(origin + '/ride.html?course=world&trial=tt-ventoux-bedoin-up&testTrainer=1&testPowerWatts=0',
                      wait_until='domcontentloaded', timeout=180000)
            page.wait_for_function('window.__vridePickerReady && window.__ICSA_BOOT?.firstFrameAt', timeout=180000)
            if not page.locator('#routeLibraryDialog').is_visible():
                page.evaluate("document.querySelector('#openRouteLibrary').click()")
            collection = page.locator('[data-rl-collection="mont-ventoux"]')
            collection.wait_for(timeout=180000)
            collection.click()
            page.wait_for_function("document.querySelector('[data-rl-collection=mont-ventoux]')?.getAttribute('aria-pressed')==='true'")
            # The picker renders results in pages of 24.
            for _ in range(5):
                more = page.locator('.rl-more:visible')
                if not more.count():
                    break
                more.click()
            cards = page.locator('.rl-grid .rl-card')
            ids = cards.evaluate_all('(cards) => cards.map(c => c.dataset.rlRoute)')
            assert len(ids) == 29 and len(set(ids)) == 29, ids
            for route_id in ids:
                page.locator(f'.rl-grid [data-rl-route="{route_id}"]').click()
                detail = page.locator('.rl-detail')
                assert detail.is_visible() and detail.locator('h3').inner_text().strip(), route_id
                assert detail.locator('.rl-chart-slot').count() == 1, route_id
                assert detail.locator('[data-rl-action="start"], [data-rl-action="start-trial"]').count() >= 1, route_id
                detail.locator('[data-rl-action="back"]').click()
            print(f'Routekiezer gecontroleerd: {len(ids)} selecteerbare Ventoux-varianten.')
            browser.close()


if __name__ == '__main__':
    main()
