"""Synthetic raster and GPX tests. No fixture represents the race route."""
import hashlib
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest

import numpy as np
import rasterio
from rasterio.transform import from_origin
from pyproj import Transformer


def load_module(name, filename):
    spec = importlib.util.spec_from_file_location(name, Path(__file__).with_name(filename))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


lidar = load_module('strade_lidar', 'strade-bianche-lidar.py')
gpx = load_module('strade_gpx', 'read-strade-bianche-gpx.py')


class StradeSourceTests(unittest.TestCase):
    def test_gpx_requires_one_continuous_track(self):
        data = b'<gpx xmlns="http://www.topografix.com/GPX/1/1"><trk><trkseg><trkpt lat="43" lon="11"/><trkpt lat="43.001" lon="11"/></trkseg></trk></gpx>'
        self.assertEqual(len(gpx.read_track(data)), 2)
        with self.assertRaises(ValueError):
            gpx.read_track(b'<!DOCTYPE gpx><gpx/>')
        with self.assertRaises(ValueError):
            gpx.read_track(data.replace(b'</trkseg>', b'</trkseg><trkseg/>'))

    def test_coverage_hashes_and_profile(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            e, n = Transformer.from_crs('EPSG:4326', 'EPSG:32632', always_xy=True).transform(11.3316, 43.3186)
            paths = []
            for name, height in [('dtm', 100), ('dsm', 102)]:
                path = root/(name+'.tif')
                with rasterio.open(path, 'w', driver='GTiff', width=100, height=100, count=1,
                                   dtype='float32', crs='EPSG:32632', nodata=-9999,
                                   transform=from_origin(e-100, n+100, 2, 2)) as ds:
                    ds.write(np.full((100, 100), height, dtype='float32'), 1)
                paths.append(str(path))
            points = [{'lat': 43.3186, 'lon': 11.3316}, {'lat': 43.3187, 'lon': 11.3316}]
            source = {'url': 'https://example.test/fixture', 'license': 'test only',
                      'attribution': 'synthetic', 'verticalDatum': 'test datum',
                      'acquired': '2021', 'resolutionM': 2}
            metadata = {'dtm': source, 'dsm': source}
            report = lidar.build(points, paths[:1], paths[1:], metadata, None, 2, 16, 5, True)
            self.assertTrue(report['complete'])
            destination = root/'tiles'
            lidar.build(points, paths[:1], paths[1:], metadata, destination, 2, 16, 5,
                        route_sha256='a'*64)
            manifest = json.loads((destination/'manifest.json').read_text(encoding='utf-8'))
            self.assertEqual(manifest['routeSha256'], 'a'*64)
            self.assertEqual(json.loads((destination/'profile.json').read_text())['heights'], [100, 100])
            for tile in manifest['tiles']:
                self.assertEqual(hashlib.sha256((destination/tile['file']).read_bytes()).hexdigest(), tile['sha256'])
            with self.assertRaises(ValueError):
                lidar.build(points, paths[:1], paths[1:], metadata, destination, 2, 16, 5)
            with self.assertRaises(ValueError):
                lidar.build(points, paths[:1], paths[1:], {
                    'dtm': source, 'dsm': {**source, 'verticalDatum': 'other'}}, root/'other', 2, 16, 5)
            far = [{'lat': 43.33, 'lon': 11.34}, {'lat': 43.331, 'lon': 11.34}]
            report = lidar.build(far, paths[:1], paths[1:], metadata, None, 2, 16, 5, True)
            self.assertFalse(report['complete'])
            with self.assertRaises(ValueError):
                lidar.build(far, paths[:1], paths[1:], metadata, root/'missing', 2, 16, 5)
            self.assertFalse((root/'missing').exists())


if __name__ == '__main__':
    unittest.main()
