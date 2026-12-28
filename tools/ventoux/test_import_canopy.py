import unittest
import numpy as np
from import_canopy import extract_peaks, source_url


class CanopyTests(unittest.TestCase):
    def test_peaks_keep_height_and_suppress_neighbours(self):
        y, x = np.mgrid[:25, :25]
        a = np.maximum(11 - ((x-6)**2 + (y-7)**2)*.55,
                       8 - ((x-18)**2 + (y-17)**2)*.65)
        peaks = extract_peaks(a)
        self.assertEqual([(p[0], p[1], p[2]) for p in peaks], [(6, 7, 11), (18, 17, 8)])
        self.assertTrue(all(2.4 <= p[3] <= 14 for p in peaks))

    def test_nodata_and_low_vegetation_are_excluded(self):
        a = np.full((8, 8), -9999, dtype=np.float32)
        a[3, 3] = 2.8
        self.assertEqual(extract_peaks(a), [])

    def test_source_has_lambert_grid_and_ign_layer(self):
        url = source_url([883000, 6339000, 884000, 6340000])
        self.assertIn('data.geopf.fr', url)
        self.assertIn('MNH', url)
        self.assertIn('EPSG%3A2154', url)


if __name__ == '__main__':
    unittest.main()
