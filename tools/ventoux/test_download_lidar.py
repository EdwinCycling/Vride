"""Offline tests for the resumable downloader. No external requests."""
import io
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from download_lidar import download, fetch_tile, request_url

TILE = {'id': '0882_6345', 'filename': 'LHD_FXX_0882_6345_MNT_O_0M50_LAMB93_IGN69.tif'}


class Response(io.BytesIO):
    def __init__(self, value):
        super().__init__(value)
        self.headers = {'Content-Length': str(len(value))}


class DownloadTest(unittest.TestCase):
    def test_official_url(self):
        url = request_url(TILE)
        self.assertTrue(url.startswith('https://data.geopf.fr/wms-r?'))
        self.assertIn('BBOX=881999.75,6344000.25,882999.75,6345000.25', url)
        self.assertIn('FILENAME=' + TILE['filename'], url)

    def test_valid_download_and_resume(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            fetch_tile(TILE, folder, lambda *args, **kwargs: Response(bytes.fromhex('49492a00')+b'terrain'))
            sidecar = json.loads((folder / TILE['filename']).with_suffix('.request.json').read_text())
            self.assertEqual(sidecar['byteLength'], 11)
            result = download([TILE], folder, sleep=lambda _: None,
                              fetch=lambda *args: self.fail('Existing tile fetched again'))
            self.assertEqual(result['downloaded'], 0)

    def test_invalid_response_leaves_no_tile(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            with self.assertRaisesRegex(ValueError, 'not a TIFF'):
                fetch_tile(TILE, folder, lambda *args, **kwargs: Response(b'<xml>error'))
            self.assertEqual(list(folder.iterdir()), [])

    def test_retry_and_batch_pause(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder, waits, calls = Path(tmp), [], []
            def fetch(tile, dest):
                calls.append(tile['id'])
                if len(calls) == 1:
                    raise OSError('temporary')
                (dest / tile['filename']).write_bytes(bytes.fromhex('49492a00')+b'terrain')
                return {'sha256': 'test'}
            second = {'id': '0883_6345', 'filename': 'LHD_FXX_0883_6345_MNT_O_0M50_LAMB93_IGN69.tif'}
            result = download([TILE, second], folder, batch_size=1, pause=9, delay=1,
                              retries=2, sleep=waits.append, fetch=fetch)
            self.assertEqual(result, {'downloaded': 2, 'failures': []})
            self.assertEqual(waits, [2, 1, 9, 1])

    def test_failed_tile_is_reported(self):
        with tempfile.TemporaryDirectory() as tmp:
            def fail(*args):
                raise OSError('offline')
            result = download([TILE], tmp, retries=1, continue_on_error=True,
                              sleep=lambda _: None, fetch=fail)
            self.assertEqual(result['downloaded'], 0)
            self.assertEqual(result['failures'][0]['id'], TILE['id'])


if __name__ == '__main__':
    unittest.main()
