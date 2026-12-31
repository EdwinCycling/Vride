import importlib.util
from http.server import ThreadingHTTPServer
from pathlib import Path
from threading import Thread
import unittest
from urllib.error import HTTPError
from urllib.request import urlopen

spec = importlib.util.spec_from_file_location('strade_server', Path(__file__).with_name('serve-strade-review.py'))
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class ReviewServerTest(unittest.TestCase):
    def test_only_review_and_asset_files_are_served(self):
        with ThreadingHTTPServer(('127.0.0.1', 0), module.Handler) as server:
            thread = Thread(target=server.serve_forever, daemon=True)
            thread.start()
            base = f'http://127.0.0.1:{server.server_port}'
            try:
                for path in ('/tools/strade-bianche-review.html', '/tools/strade-bianche-review-ui.mjs',
                             '/assets/strade-bianche-review-scene.mjs?v=1'):
                    with urlopen(base + path) as response:
                        self.assertEqual(response.status, 200)
                        self.assertEqual(response.headers['Cache-Control'], 'no-store')
                for path in ('/.env.example', '/.vride-local/secret.json', '/assets/%2e%2e/.env.example',
                             '/tools/serve-strade-review.py', '/assets/'):
                    with self.assertRaises(HTTPError) as error:
                        urlopen(base + path)
                    self.assertEqual(error.exception.code, 404)
            finally:
                server.shutdown()
                thread.join()


if __name__ == '__main__':
    unittest.main()
