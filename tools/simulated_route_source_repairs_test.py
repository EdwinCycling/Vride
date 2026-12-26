import copy, json, math, unittest
from pathlib import Path
from simulated_route_source_repairs import repair_simulated_source, MARMOTTE_GLANDON_REVISION
ROOT=Path(__file__).resolve().parents[1]
class RepairTest(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.routes=json.loads((ROOT/'assets/beta-route-packages/france/manifest.json').read_text(encoding='utf-8'))['routes']
  cls.marmotte=next(r for r in cls.routes if r['id']=='beta-marmotte-glandon')
 def test_exact_spur_removed_only_on_virtual_copy(self):
  raw=copy.deepcopy(self.marmotte);candidate=repair_simulated_source(raw)
  self.assertEqual(raw,self.marmotte);self.assertEqual(candidate['mapParts'],raw['mapParts'][:295]+raw['mapParts'][297:]);self.assertEqual(candidate['mapParts'][294][-1],candidate['mapParts'][295][0]);self.assertEqual(candidate['geometryRevision'],MARMOTTE_GLANDON_REVISION)
  x,y=raw['mapParts'][295];self.assertAlmostEqual(math.dist(x,y)*2,292.3945963939933,places=5)
 def test_changed_fingerprint_fails_closed_even_if_pair_is_identical(self):
  raw=copy.deepcopy(self.marmotte);raw['mapParts'][0][0][0]+=.001
  with self.assertRaises(ValueError):repair_simulated_source(raw)
 def test_changed_pair_fails_closed(self):
  raw=copy.deepcopy(self.marmotte);raw['mapParts'][296][1][0]+=.01
  with self.assertRaises(ValueError):repair_simulated_source(raw)
 def test_other_sources_unchanged(self):
  for route in self.routes:
   if route['id']!='beta-marmotte-glandon':self.assertIs(repair_simulated_source(route),route)
if __name__=='__main__':unittest.main()
