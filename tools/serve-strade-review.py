"""Serve only the local Strade review UI and its repository assets."""
import argparse
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parents[1]
TOOLS = {'/tools/strade-bianche-review.html', '/tools/strade-bianche-review-ui.mjs'}
EXTENSIONS = {'.js', '.mjs', '.json', '.webp', '.png', '.jpg', '.glb', '.bin', '.wasm'}


class Handler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map,
                      '.mjs': 'text/javascript', '.js': 'text/javascript'}

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def send_head(self):
        path = unquote(urlsplit(self.path).path)
        parts = path.split('/')
        if any(p in ('.', '..') or p.startswith('.') for p in parts if p):
            self.send_error(404)
            return None
        target = (ROOT / path.lstrip('/')).resolve()
        allowed = path in TOOLS or (
            path.startswith('/assets/') and target.is_relative_to((ROOT / 'assets').resolve())
            and target.suffix.lower() in EXTENSIONS
        )
        if not allowed or not target.is_file():
            self.send_error(404)
            return None
        return super().send_head()

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--port', type=int, default=8731)
    args = parser.parse_args()
    with ThreadingHTTPServer(('127.0.0.1', args.port), Handler) as server:
        print(f'http://127.0.0.1:{server.server_port}/tools/strade-bianche-review.html', flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
