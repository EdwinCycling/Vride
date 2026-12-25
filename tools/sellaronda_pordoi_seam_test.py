"""Regression checks for the local render-only Pordoi seam artifact."""
import json,pathlib,unittest,math,base64,zlib
from sellaronda_pordoi_corridor_proof import tracked_manifest_sha256
ROOT=pathlib.Path(__file__).resolve().parents[1]/'docs/route-candidates'
def load(name):return json.loads((ROOT/name).read_text())
class SeamTest(unittest.TestCase):
 def setUp(self):
  self.o=load('pordoi-seam-render-overlay.json');self.p=load('pordoi-seam-pavement-support.json')
 def test_source_immutable(self):
  for name,expected in self.o['immutableSourceManifestHashes'].items():self.assertEqual(tracked_manifest_sha256(ROOT/name),expected)
  self.assertFalse(self.o['stats']['sourceRoadElevationsChanged']);self.assertFalse(self.o['stats']['sourceGroundElevationsChanged'])
 def test_exact_area_and_holds(self):
  o,p=self.o,self.p;s=o['stats'];self.assertAlmostEqual(s['footprintAreaM2'],s['clippedTerrainAreaM2'],places=6)
  self.assertLess(s['maxOutsideSourcePlaneDeltaM'],1e-6);self.assertLess(s['maxSeamVerticalDeltaM'],.25)
  self.assertEqual(o['heldLinkStartStations'],[l['fromStation'] for l in p['links'] if not l['clipSupported']])
  self.assertEqual(s['supportedLinks']+s['heldLinks'],810);self.assertEqual(s['roadTriangles'],2*s['supportedLinks']);self.assertIsNone(o['sourceFullPavementWidth'])
  for n,count in [('candidateRoadTriangleVertices',s['roadTriangles']*3),('residualTriangleVertices',s['clippedResidualTriangles']*3),('verticalBoundarySkirtVertices',s['skirtsTriangles']*3)]:
   d=o[n+'Encoded'];self.assertEqual(d['count'],count);self.assertEqual(len(zlib.decompress(base64.b64decode(d['data']))),count*24)
  self.assertEqual(len({tuple(k) for k in o['skipTriangleKeys']}),s['originalIntersectedTriangles'])
 def test_native_contact(self):
  a=load('pordoi-seam-browser-result.json');self.assertEqual(a['errors'],[])
  s=a['stats'];self.assertEqual(s['sourceCells'],371970);self.assertEqual(s['comparisonSamples'],2433)
  self.assertEqual(s['renderedRoadTriangles'],1568);self.assertEqual(s['missingComparisonSamples'],0)
  self.assertGreaterEqual(len(s['nativeContactProbes']),20)
  for p in s['nativeContactProbes']:
   self.assertEqual(p['terrainHits'],0);self.assertGreaterEqual(p['roadHits'],1);self.assertLess(p['roadErrorM'],.0002)
if __name__=='__main__':unittest.main()
