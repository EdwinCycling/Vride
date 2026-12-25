"""Offline audit of measured point-derived candidates; never allows bridge Z."""
import json,pathlib,unittest,statistics,math
import numpy as np
ROOT=pathlib.Path(__file__).resolve().parents[1]; D=ROOT/'docs'/'route-candidates'
def load(name): return json.loads((D/name).read_text(encoding='utf-8-sig'))
class PordoiSourceProof(unittest.TestCase):
 def test_no_fake_measurements(self):
  src=load('pordoi-lidar-class2-source.json'); p=load('pordoi-at-grade-source-check.json');raw=src['selectedRawIntegerPointsByOrdinal'];s=src['scaleXYZ'];o=src['offsetXYZ'];self.assertEqual(src['license'],'CC BY 4.0');self.assertEqual(len(raw),428);self.assertEqual(src['pointCountWholeTile'],sum(src['classHistogram'].values()));self.assertTrue(all(v[3]==2 and all(isinstance(q,int) for q in v) for v in raw.values()))
  def xyz(i):return np.array([q*k+b for q,k,b in zip(raw[str(i)][:3],s,o)])
  for sec in p['sections']:
   center=np.array(sec['roadAxisXY']);t=np.array(sec['tangentXY']);n=np.array(sec['normalXY']);ids=sec['centralClass2PointOrdinals'];self.assertGreaterEqual(len(ids),5); pts=[xyz(i) for i in ids];self.assertTrue(all(abs((a[:2]-center)@t)<=1.25001 and abs((a[:2]-center)@n)<=1.20001 for a in pts)); zs=[a[2] for a in pts];self.assertAlmostEqual(sec['candidateAtGradeSurfaceZ'],statistics.median(zs),places=3);self.assertLessEqual(max(zs)-min(zs),.75);self.assertLessEqual(sec['officialPat2dAxisGapM'],3);self.assertGreaterEqual(sec['nearestMappedStructureM'],15)
   for off in sec['crossSectionGround']:
    ids=off['samplePointOrdinals'];pts=[xyz(i) for i in ids];self.assertTrue(all(abs((a[:2]-center)@t)<=1.25001 and abs((a[:2]-center)@n-off['lateralMeters'])<=.50001 for a in pts));self.assertIsInstance(off['dtmGroundZ'],float)
    if len(pts)>=3:self.assertAlmostEqual(off['medianObservedGroundZ'],statistics.median([a[2] for a in pts]),places=3)
    else:self.assertIsNone(off['medianObservedGroundZ'])
  self.assertEqual(p['totalAcceptedSections'],10)
 def test_hold_state_and_public_exclusion(self):
  p=load('pordoi-at-grade-source-check.json');self.assertEqual(p['status'],'local-review-only-not-road-profile');self.assertIsNone(p['unsupported']['bridgeTunnelRoadZ']);self.assertIsNone(p['unsupported']['roadZOutsideWindow']);self.assertEqual(p['unsupported']['bridgeTunnelWayCount'],21);self.assertGreater(p['unsupported']['remainderOfRingMeters'],51000);self.assertNotIn('route-candidates',(ROOT/'tools'/'build-netlify.cjs').read_text());self.assertFalse((ROOT/'assets'/'route-candidates').exists())
if __name__=='__main__':unittest.main()
