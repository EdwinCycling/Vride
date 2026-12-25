"""Offline audit: raw-integer LAS point reconstruction, holds, and adjacency."""
import hashlib,json,pathlib,unittest,statistics,tempfile
import numpy as np
from sellaronda_pordoi_corridor_proof import grade_fit,tracked_manifest_sha256
ROOT=pathlib.Path(__file__).resolve().parents[1];D=ROOT/'docs'/'route-candidates'
def load(name):return json.loads((D/name).read_text(encoding='utf-8-sig'))
class CorridorProof(unittest.TestCase):
 def setUp(self):
  self.source=load('pordoi-corridor-lidar-source.json');self.proof=load('pordoi-corridor-source-check.json');self.review=load('pordoi-corridor-review-window.json')
 def xyz(self,ref):
  name,i=ref;t=self.source['tiles'][name];raw=t['selectedRawIntegerPointsByOrdinal'][str(i)];self.assertEqual(raw[3],2);return np.array([a*b+c for a,b,c in zip(raw[:3],t['scaleXYZ'],t['offsetXYZ'])])
 def test_manifest_and_source_integrity(self):
  self.assertEqual(self.proof['visualReviewManifestSHA256'],tracked_manifest_sha256(D/'pordoi-corridor-review-window.json'));self.assertEqual(self.proof['orthophotoSourceSHA256'],self.review['orthophotoSha256']);self.assertEqual(self.source['license'],'CC BY 4.0');self.assertEqual(sum(len(t['selectedRawIntegerPointsByOrdinal']) for t in self.source['tiles'].values()),3596)
  for tile in self.source['tiles'].values():
   self.assertEqual(tile['pointCountWholeTile'],sum(tile['classHistogram'].values()));self.assertTrue(all(len(p)==4 and p[3]==2 and all(isinstance(v,int) for v in p) for p in tile['selectedRawIntegerPointsByOrdinal'].values()))
 def test_tracked_manifest_hash_is_line_ending_neutral(self):
  tracked=(D/'pordoi-corridor-review-window.json').read_bytes().replace(b'\r\n',b'\n'); expected=self.proof['visualReviewManifestSHA256']
  with tempfile.TemporaryDirectory() as d:
   p=pathlib.Path(d)/'review.json'
   for data in (tracked,tracked.replace(b'\n',b'\r\n')):
    p.write_bytes(data);self.assertEqual(tracked_manifest_sha256(p),expected)
 def test_reconstruct_measurements_without_raw_files(self):
  for s in self.proof['sections']:
   center=np.array(s['axisXY']);t=np.array(s['tangentXY']);n=np.array(s['normalXY']);pts=np.asarray([self.xyz(ref) for ref in s['centralAllClass2Refs']]);self.assertTrue(np.all(abs((pts[:,:2]-center)@t)<=2.500001));self.assertTrue(np.all(abs((pts[:,:2]-center)@n)<=1.200001));self.assertEqual(sum(s['orthophotoGridMask'])/25,s['orthophotoGridRoadlikeFraction']); self.assertTrue(set(map(tuple,s['centralRoadlikeClass2Refs'])).issubset(set(map(tuple,s['centralAllClass2Refs']))))
   selected=np.asarray([self.xyz(ref) for ref in s['centralRoadlikeClass2Refs']]);du=(selected[:,:2]-center)@t;dv=(selected[:,:2]-center)@n;fit=grade_fit(du,dv,selected[:,2]);self.assertIsNotNone(fit);self.assertAlmostEqual(fit['z'],s['fit']['z'],places=6);self.assertAlmostEqual(fit['longGrade'],s['fit']['longGrade'],places=6);self.assertAlmostEqual(fit['crossSlope'],s['fit']['crossSlope'],places=6);self.assertEqual(s['fit']['inlierRefs'],[s['centralRoadlikeClass2Refs'][j] for j in np.flatnonzero(fit['inliers'])]);
   if s['holdReasons']:self.assertIsNone(s['candidateAtGradeSurfaceZ'])
   else:
    self.assertEqual(round(fit['z'],3),s['candidateAtGradeSurfaceZ']);self.assertGreaterEqual(s['orthophotoGridRoadlikeFraction'],.8); self.assertLessEqual(s['patAxisGapM'],3);self.assertGreaterEqual(s['mappedStructureGapM'],20); self.assertLessEqual(abs(fit['longGrade']),.20);self.assertLessEqual(abs(fit['crossSlope']),.15);self.assertLessEqual(fit['residualP95'],.20)
   for off in s.get('crossSection',[]):
    for ref in off['class2Refs']:
     p=self.xyz(ref);self.assertLessEqual(abs((p[:2]-center)@t),1.250001); self.assertLessEqual(abs((p[:2]-center)@n-off['offsetM']),.500001)
 def test_continuity_preserves_holds_and_no_fake_grade(self):
  ss=self.proof['sections'];links=self.proof['adjacentLinks']; self.assertEqual([(s['stationProjectedM'],s['holdReasons']) for s in ss if s['holdReasons']],[(30860,['cross-slope-outlier']),(31380,['orthophoto-mask-low-confidence'])]);self.assertEqual(self.proof['longestSupportedAdjacentRunM'],810);self.assertEqual(self.proof['supportedRuns'],[[30870,31370],[31390,32200]]);self.assertEqual(self.proof['acceptedSectionCount'],133)
  for a,b,l in zip(ss,ss[1:],links):
   if a['candidateAtGradeSurfaceZ'] is None or b['candidateAtGradeSurfaceZ'] is None:self.assertIsNone(l['observedGradeFraction']);self.assertIn('missing-section',l['holdReasons'])
   else:self.assertAlmostEqual((b['candidateAtGradeSurfaceZ']-a['candidateAtGradeSurfaceZ'])/(b['stationProjectedM']-a['stationProjectedM']),l['observedGradeFraction'],places=6)
  self.assertIsNone(self.proof['unsupported']['bridgeTunnelZ']);self.assertIsNone(self.proof['unsupported']['outsideReviewWindowZ']);self.assertEqual(self.proof['status'],'local-review-only-not-road-profile');self.assertNotIn('route-candidates',(ROOT/'tools'/'build-netlify.cjs').read_text());self.assertFalse((ROOT/'assets'/'route-candidates').exists())
if __name__=='__main__':unittest.main()
