import math
import unittest

from audit_gpx_route_continuity import audit_segments, distance_m


class RouteContinuityTest(unittest.TestCase):
    def test_distance_and_grade_are_sample_based(self):
        a = (52, 4, 10)
        b = (52.0001, 4, 15)
        self.assertAlmostEqual(distance_m(a, b), 11.12, places=1)
        result = audit_segments([[a, b]])
        self.assertEqual(result['gaps'], 0)
        self.assertEqual(result['steepSamples'], 1)

    def test_never_connects_separate_or_invalid_segments(self):
        result = audit_segments([
            [(52, 4, 10), (float('nan'), 4, 10), (53, 4, 10)],
            [(54, 4, None), (54.0001, 4, 12)],
        ])
        self.assertEqual(result['segments'], 2)
        self.assertEqual(result['invalid'], 1)
        self.assertEqual(result['missingElevation'], 1)
        self.assertEqual(result['gaps'], 0)
        self.assertLess(result['lengthM'], 12)
        with self.assertRaises(ValueError):
            audit_segments([], gap_m=math.inf)


if __name__ == '__main__':
    unittest.main()
