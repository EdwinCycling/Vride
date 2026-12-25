"""Offline decoder and integrity tests for bounded native QA source ribbon."""
import base64,hashlib,json,pathlib,struct,unittest,zlib,math
import numpy as np
from shapely import contains_xy
from shapely.geometry import LineString
from shapely.ops import substring
from pyproj import Transformer
ROOT=pathlib.Path(__file__).resolve().parents[1];D=ROOT/'docs'/'route-candidates'
def load(name):return json.loads((D/name).read_text(encoding='utf-8-sig'))
class RibbonProof(unittest.TestCase):
 def test_no_fake_topology_or_road_z(self):
  source=load('sellaronda-osm-source.json');candidate=load('sellaronda-candidate.json');r=load('pordoi-native-qa-ribbon.json');measured=load('pordoi-corridor-source-check.json'); nodes={n['id']:n for n in source['elements'] if n['type']=='node'};expected_route=candidate['directions']['counterclockwise'];a,b=r['originalNodeWindowIndices'];self.assertEqual([x['osmNodeId'] for x in r['originalAdjacentTopologyNodes']],expected_route['nodeIds'][a:b+1]);self.assertEqual(r['originalTopologyEdgeWayIds'],expected_route['edgeWayIds'][a:b]); self.assertTrue(all(x['roadZ'] is None and x['lat']==nodes[x['osmNodeId']]['lat'] and x['lon']==nodes[x['osmNodeId']]['lon'] for x in r['originalAdjacentTopologyNodes']));self.assertEqual(r['projectedSourceWindow'],[31390,32200]);self.assertEqual(r['lengthM'],810);self.assertEqual(len(r['candidateAtGradeSamples']),82)
  accepted={s['stationProjectedM']:s for s in measured['sections'] if s['candidateAtGradeSurfaceZ'] is not None};
  for s in r['candidateAtGradeSamples']:
   m=accepted[s['projectedChainageM']];self.assertEqual(s['observedAtGradeCandidateZ'],m['candidateAtGradeSurfaceZ']);self.assertEqual(s['epsg25832xy'],m['axisXY']);self.assertEqual(s['independentGroundCellZ'],m['groundDTM']['groundZ'])
  self.assertIsNone(r['hold']['roadZOutsideWindow']);self.assertIsNone(r['hold']['bridgeTunnelRoadZ']);self.assertFalse(r['hold']['publicActivation']); self.assertEqual(r['hold']['previousHeldStation'],31380)
 def test_exact_cropped_dtm_and_ground_contact_comparison(self):
  r=load('pordoi-native-qa-ribbon.json');g=load('pordoi-ribbon-dtm-source.json');cells={};globalcells=set();samples=load('pordoi-corridor-source-check.json');src=load('sellaronda-osm-source.json');route=load('sellaronda-candidate.json')['directions']['counterclockwise'];nodes={n['id']:n for n in src['elements'] if n['type']=='node'};t=Transformer.from_crs(4326,25832,always_xy=True);line=LineString([t.transform(nodes[i]['lon'],nodes[i]['lat']) for i in route['nodeIds']]);corridor=substring(line,*r['projectedSourceWindow']).buffer(g['corridorHalfWidthM']);
  for tile in g['tiles']:
   compressed=base64.b64decode(tile['data']);self.assertEqual(hashlib.sha256(compressed).hexdigest(),tile['compressedSha256']);raw=zlib.decompress(compressed);self.assertEqual(hashlib.sha256(raw).hexdigest(),tile['encodedSha256']);pos=0;count=0;runs=0;a,b,c,d,e,f=tile['transform'];self.assertEqual((a,b,d,e),(.5,0,0,-.5));
   while pos<len(raw):
    row,col,length=struct.unpack_from('<HHH',raw,pos);pos+=6;self.assertTrue(0<=row<tile['height'] and 0<=col<tile['width'] and 1<=length<=tile['width']-col);z=struct.unpack_from('<'+'f'*length,raw,pos);pos+=4*length;runs+=1;count+=length
    for k,value in enumerate(z):
     self.assertTrue(math.isfinite(value) and value!=tile['nodata']);self.assertNotIn((tile['tile'],row,col+k),cells);cells[(tile['tile'],row,col+k)]=value;coord=(math.floor((c+(col+k+.5)*a)*2),math.floor((f+(row+.5)*e)*2));self.assertNotIn(coord,globalcells);globalcells.add(coord)
   self.assertEqual(pos,len(raw));self.assertEqual(count,tile['cellCount']);self.assertEqual(runs,tile['rowRunCount'])
  minx,miny,maxx,maxy=corridor.bounds;ax=np.arange(math.floor(minx*2)/2,math.ceil(maxx*2)/2,.5)+.25;ay=np.arange(math.floor(miny*2)/2,math.ceil(maxy*2)/2,.5)+.25;xx,yy=np.meshgrid(ax,ay);mask=contains_xy(corridor,xx,yy);expected={(math.floor(x*2),math.floor(y*2)) for x,y in zip(xx[mask],yy[mask])};self.assertEqual(globalcells,expected);self.assertEqual(len(cells),79445);self.assertEqual(g['expectedCellCount'],79445);self.assertEqual(g['nodataCellCount'],0)
  for s in samples['sections']:
   if 31390<=s['stationProjectedM']<=32200:
    a=s['groundDTM'];self.assertAlmostEqual(cells[(a['tile'],a['row'],a['col'])],a['groundZ'],places=6)
  self.assertLessEqual(r['sourceGroundDifference']['maxAbsMeters'],.08)
 def test_index_does_not_claim_road_z(self):
  i=load('sellaronda-pat-laz-coverage-index.json');self.assertEqual(i['status'],'local-review-only-coverage-index-not-measurement');self.assertEqual(i['indexMatches'],168);self.assertEqual(i['patTileIndexIntersectionCount'],24);a=i['pordoiWestApproach'];self.assertEqual(a['tileCount'],11);self.assertEqual(a['downloadedTileCount'],2);self.assertEqual(len(a['remainingTileNames']),9);self.assertAlmostEqual(a['patIndexedLengthM'],a['lengthM'],places=3);self.assertTrue(all(not b['pointCloudDownloaded'] for b in i['bolzanoCoveragePolygonsOnly']));self.assertNotIn('route-candidates',(ROOT/'tools'/'build-netlify.cjs').read_text())
if __name__=='__main__':unittest.main()
