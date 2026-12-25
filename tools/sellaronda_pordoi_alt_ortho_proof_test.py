"""Alternate-date imagery proof: separate evidence and temporal terrain holds."""
import json,pathlib,unittest
import numpy as np
from sellaronda_pordoi_corridor_proof import grade_fit,tracked_manifest_sha256
ROOT=pathlib.Path(__file__).resolve().parents[1];D=ROOT/'docs'/'route-candidates'
def load(name):return json.loads((D/name).read_text(encoding='utf-8-sig'))
class AlternateEvidence(unittest.TestCase):
 def test_no_overwriting_prior_holds_and_no_duplicate_raw_source(self):
  old=load('pordoi-middle-corridor-source-check.json');new=load('pordoi-agea2023-corridor-source-check.json');review=load('pordoi-agea2023-review-window.json'); tiles=load('pordoi-agea2023-tile-manifest.json');self.assertEqual(new['sourceOffer'],old['sourceOffer']);self.assertFalse((D/'pordoi-agea2023-corridor-lidar-source.json').exists());self.assertEqual(new['visualReviewManifestSHA256'],tracked_manifest_sha256(D/'pordoi-agea2023-review-window.json'));self.assertEqual(tiles['targetSha256'],review['orthophotoSha256']);self.assertEqual(len(tiles['sourceTileHashes']),84);self.assertEqual(len({(t['row'],t['col']) for t in tiles['sourceTileHashes']}),84);self.assertEqual(tiles['alphaNonzeroPixels'],tiles['totalPixels']);self.assertEqual(new['acceptedSectionCount'],125);self.assertEqual(old['acceptedSectionCount'],100)
  aa={s['stationProjectedM']:s for s in old['sections'] if s['candidateAtGradeSurfaceZ'] is not None};bb={s['stationProjectedM']:s for s in new['sections'] if s['candidateAtGradeSurfaceZ'] is not None};common=set(aa)&set(bb);self.assertEqual(len(common),81);self.assertEqual(len(set(bb)-set(aa)),44);self.assertEqual(234-len(set(aa)|set(bb)),90);self.assertLessEqual(max(abs(aa[i]['candidateAtGradeSurfaceZ']-bb[i]['candidateAtGradeSurfaceZ']) for i in common),.015)
  temporal=[s for s in new['sections'] if 28900<=s['stationProjectedM']<=29350];self.assertEqual(len(temporal),46);self.assertTrue(all(s['candidateAtGradeSurfaceZ'] is None and 'manual-visual-hold:later-excavation-temporal-terrain-mismatch' in s['holdReasons'] for s in temporal));self.assertTrue(all(s['candidateAtGradeSurfaceZ'] is None for s in [x for x in old['sections'] if x['holdReasons']]))
  self.assertEqual(sum(b-a for a,b in new['supportedRuns']),1010);self.assertEqual(new['longestSupportedAdjacentRunM'],290);self.assertIsNone(new['unsupported']['bridgeTunnelZ']);self.assertIsNone(new['unsupported']['outsideReviewWindowZ'])
 def test_same_raw_source_reconstructs_alt_fit(self):
  new=load('pordoi-agea2023-corridor-source-check.json');source=load(new['sourceOffer']); self.assertEqual(source['license'],'CC BY 4.0')
  def xyz(ref):
   name,i=ref;t=source['tiles'][name];v=t['selectedRawIntegerPointsByOrdinal'][str(i)];self.assertEqual(v[3],2);return np.array([a*b+c for a,b,c in zip(v[:3],t['scaleXYZ'],t['offsetXYZ'])])
  for s in new['sections']:
   pts=np.array([xyz(r) for r in s['centralRoadlikeClass2Refs']]).reshape((-1,3));center=np.array(s['axisXY']);t=np.array(s['tangentXY']);n=np.array(s['normalXY']);du=(pts[:,:2]-center)@t;dv=(pts[:,:2]-center)@n;fit=grade_fit(du,dv,pts[:,2]);self.assertEqual(sum(s['orthophotoGridMask'])/25,s['orthophotoGridRoadlikeFraction']);
   if fit is None:self.assertIsNone(s['fit']);self.assertIsNone(s['candidateAtGradeSurfaceZ'])
   else:
    self.assertAlmostEqual(fit['z'],s['fit']['z'],places=6)
    if s['holdReasons']:self.assertIsNone(s['candidateAtGradeSurfaceZ'])
    else:self.assertEqual(round(fit['z'],3),s['candidateAtGradeSurfaceZ'])
if __name__=='__main__':unittest.main()
