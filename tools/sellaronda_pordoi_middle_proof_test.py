"""Offline audit of shadow/occlusion-heavy Pordoi middle corridor."""
import collections,hashlib,json,pathlib,unittest
import numpy as np
from sellaronda_pordoi_corridor_proof import grade_fit
ROOT=pathlib.Path(__file__).resolve().parents[1];D=ROOT/'docs'/'route-candidates'
def load(name):return json.loads((D/name).read_text(encoding='utf-8-sig'))
class MiddleProof(unittest.TestCase):
 def test_actual_raw_measurements_and_holds(self):
  src=load('pordoi-middle-corridor-lidar-source.json');p=load('pordoi-middle-corridor-source-check.json');self.assertEqual(src['license'],'CC BY 4.0');self.assertEqual(sum(len(t['selectedRawIntegerPointsByOrdinal']) for t in src['tiles'].values()),6253);self.assertEqual(p['visualReviewManifestSHA256'],hashlib.sha256((D/'pordoi-middle-review-window.json').read_bytes().replace(b'\r\n',b'\n')).hexdigest());self.assertEqual(len(p['sections']),234)
  def xyz(ref):
   name,i=ref;t=src['tiles'][name];v=t['selectedRawIntegerPointsByOrdinal'][str(i)];self.assertEqual(v[3],2);return np.array([a*b+c for a,b,c in zip(v[:3],t['scaleXYZ'],t['offsetXYZ'])])
  for s in p['sections']:
   center=np.array(s['axisXY']);t=np.array(s['tangentXY']);n=np.array(s['normalXY']); pts=np.array([xyz(r) for r in s['centralRoadlikeClass2Refs']]).reshape((-1,3));du=(pts[:,:2]-center)@t;dv=(pts[:,:2]-center)@n;self.assertTrue(np.all(abs(du)<=2.500001));self.assertTrue(np.all(abs(dv)<=1.200001));fit=grade_fit(du,dv,pts[:,2]);self.assertEqual(sum(s['orthophotoGridMask'])/25,s['orthophotoGridRoadlikeFraction'])
   if fit is None:self.assertIsNone(s['fit']);self.assertIsNone(s['candidateAtGradeSurfaceZ'])
   else:
    self.assertAlmostEqual(fit['z'],s['fit']['z'],places=6);self.assertEqual(s['fit']['inlierRefs'],[s['centralRoadlikeClass2Refs'][j] for j in np.flatnonzero(fit['inliers'])])
    if s['holdReasons']:self.assertIsNone(s['candidateAtGradeSurfaceZ'])
    else:self.assertEqual(round(fit['z'],3),s['candidateAtGradeSurfaceZ'])
  self.assertEqual(p['acceptedSectionCount'],100);self.assertEqual(sum(s['candidateAtGradeSurfaceZ'] is None for s in p['sections']),134);self.assertEqual(sum(b-a for a,b in p['supportedRuns']),710);self.assertEqual(p['longestSupportedAdjacentRunM'],230)
  reasons=collections.Counter(reason for s in p['sections'] for reason in s['holdReasons']);self.assertEqual(reasons['orthophoto-mask-low-confidence'],130);self.assertEqual(reasons['insufficient-robust-measurements'],101)
  for a,b,l in zip(p['sections'],p['sections'][1:],p['adjacentLinks']):
   if a['candidateAtGradeSurfaceZ'] is None or b['candidateAtGradeSurfaceZ'] is None:self.assertIsNone(l['observedGradeFraction']);self.assertIn('missing-section',l['holdReasons'])
   else:self.assertAlmostEqual((b['candidateAtGradeSurfaceZ']-a['candidateAtGradeSurfaceZ'])/(b['stationProjectedM']-a['stationProjectedM']),l['observedGradeFraction'],places=6)
  self.assertIsNone(p['unsupported']['bridgeTunnelZ']);self.assertIsNone(p['unsupported']['outsideReviewWindowZ']);self.assertEqual(p['status'],'local-review-only-not-road-profile');self.assertNotIn('route-candidates',(ROOT/'tools'/'build-netlify.cjs').read_text())
if __name__=='__main__':unittest.main()
