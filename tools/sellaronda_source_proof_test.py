"""Offline gate using only committed source offer."""
import json, pathlib, unittest, math
from pyproj import Transformer
from sellaronda_source_proof import candidate, graph
ROOT=pathlib.Path(__file__).resolve().parents[1]
D=ROOT/'docs'/'route-candidates'
def load(name):return json.loads((D/name).read_text(encoding='utf-8-sig'))
class SourceProof(unittest.TestCase):
 def test_reconstruct_both_directed_loops(self):
  source=load('sellaronda-osm-source.json'); expected=load('sellaronda-candidate.json'); self.assertEqual(source['license'],'ODbL-1.0'); self.assertEqual(candidate(source['elements']),expected['directions']); self.assertEqual(expected['status'],'review-only-not-activated'); self.assertIn('unavailable',expected['roadElevationStatus'])
  for key,order in [('counterclockwise',['Gardena','Sella','Pordoi','Campolongo']),('clockwise',['Campolongo','Pordoi','Sella','Gardena'])]:
   d=expected['directions'][key];self.assertEqual([a['name'] for a in d['passes']],order);self.assertEqual(len(d['nodeIds']),len(d['edgeWayIds'])+1);self.assertTrue(all(a['gapMeters']==0 for a in d['passes']));self.assertEqual(len({s['wayId'] for s in d['rigidStructures']}),21)
 def test_independent_ground_cells_cover_all_route_nodes(self):
  ground=load('sellaronda-ground-cells.json'); source=load('sellaronda-osm-source.json'); expected=load('sellaronda-candidate.json'); self.assertEqual(ground['license'],'CC BY 4.0');self.assertIn('not roadway',ground['kind']);self.assertEqual(ground['epsg'],32632)
  points={n['id']:n for n in source['elements'] if n['type']=='node'}; coords={(r,c):z for r,c,z in ground['samplesRowColMeters']}; self.assertEqual(len(coords),2804);self.assertTrue(all(math.isfinite(z) and z!=ground['nodata'] for z in coords.values())); t=Transformer.from_crs(4326,32632,always_xy=True);a,b,c,d,e,f=ground['transform'];self.assertEqual((a,b,d,e),(10,0,0,-10))
  for r in expected['directions'].values():
   for i in r['nodeIds']:
    n=points[i];x,y=t.transform(n['lon'],n['lat']);key=(math.floor((y-f)/e),math.floor((x-c)/a));self.assertIn(key,coords)
 def test_no_runtime_data(self):
  self.assertFalse((ROOT/'assets'/'route-candidates').exists());self.assertNotIn('route-candidates',(ROOT/'tools'/'build-netlify.cjs').read_text());data=load('sellaronda-source-check.json');self.assertEqual(data['ground']['noDataRoadNodes'],0)
  for b in data['bolzanoBridgeCorroboration']:self.assertEqual(set(b),{'officialId','roadCode','stationKm','maxSpanM','nearestOsmBridgeWay','distanceM'})
if __name__=='__main__':unittest.main()
