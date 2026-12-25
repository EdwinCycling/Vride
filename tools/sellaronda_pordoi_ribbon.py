"""Bounded native QA input, not a ride: exact original topology + measured Z
samples + separate raw DTM cells. No terrain correction/interpolation."""
import argparse,base64,hashlib,json,math,pathlib,struct,zlib
import numpy as np,rasterio
from pyproj import Transformer
from shapely import contains_xy
from shapely.geometry import LineString,Point
from shapely.ops import substring

def run(raw,out,half_width=12,terrain_name="pordoi-ribbon-dtm-source.json",terrain_only=False):
 assert 12<=half_width<=60 and pathlib.Path(terrain_name).name==terrain_name
 c=json.loads((out/'sellaronda-candidate.json').read_text());source=json.loads((out/'sellaronda-osm-source.json').read_text());p=json.loads((out/'pordoi-corridor-source-check.json').read_text());route=c['directions'][p['routeDirection']];nodes={n['id']:n for n in source['elements'] if n['type']=='node'};t=Transformer.from_crs(4326,25832,always_xy=True); ids=route['nodeIds'];xy=np.array([t.transform(nodes[i]['lon'],nodes[i]['lat']) for i in ids]);line=LineString(xy);station=np.r_[0,np.cumsum(np.linalg.norm(np.diff(xy,axis=0),axis=1))]
 a,b=max(p['supportedRuns'],key=lambda x:x[1]-x[0]);assert (a,b)==(31390,32200);path=substring(line,a,b);assert abs(path.length-(b-a))<1e-6
 # The selected interval is already supported. Surrounding original topology gets no road-Z beyond the measured window.
 i0=max(0,int(np.searchsorted(station,a-25,side='right')-1));i1=min(len(ids)-1,int(np.searchsorted(station,b+25,side='left')));road=[{'osmNodeId':ids[i],'projectedChainageM':float(station[i]),'lon':nodes[ids[i]]['lon'],'lat':nodes[ids[i]]['lat'],'epsg25832xy':xy[i].tolist(),'roadZ':None} for i in range(i0,i1+1)]
 sample=[]
 for s in p['sections']:
  if a<=s['stationProjectedM']<=b:
   assert s['candidateAtGradeSurfaceZ'] is not None and not s['holdReasons']
   sample.append({'projectedChainageM':s['stationProjectedM'],'epsg25832xy':s['axisXY'],'observedAtGradeCandidateZ':s['candidateAtGradeSurfaceZ'],'independentGroundCellZ':s['groundDTM']['groundZ'],'roadCandidateMinusGroundM':round(s['candidateAtGradeSurfaceZ']-s['groundDTM']['groundZ'],6),'fitInlierCount':len(s['fit']['inlierRefs'])})
 assert len(sample)==82
 # Bounded exact raster-cell strip. Every included value is an original PAT cell (float32), not resampled.
 # 12m each side of the original path; rounded ends expose adjacent context only. Outer data has no roadway semantics.
 corridor=path.buffer(half_width);bounds=corridor.bounds;tiles=[];global_cells=set();nodata_count=0;zmin=math.inf;zmax=-math.inf
 for name in ('5h715051520','5h715551520'):
  file=raw/(name+'_DTM.asc'); rawhash=hashlib.sha256(file.read_bytes()).hexdigest()
  with rasterio.open(file) as dem:
   assert dem.res==(.5,.5) and dem.width==dem.height==1000 and dem.nodata==-9999;pixels=dem.read(1); rs=np.arange(max(0,dem.index(bounds[0],bounds[3])[0]-1),min(dem.height,dem.index(bounds[2],bounds[1])[0]+2)); cs=np.arange(max(0,dem.index(bounds[0],bounds[3])[1]-1),min(dem.width,dem.index(bounds[2],bounds[1])[1]+2)); cmesh,rmesh=np.meshgrid(cs,rs);xs=dem.transform.c+(cmesh+.5)*dem.transform.a;ys=dem.transform.f+(rmesh+.5)*dem.transform.e;inside=contains_xy(corridor,xs,ys)
   encoded=bytearray();runs=0;count=0
   for row,mask in zip(rs,inside):
    cols=cs[mask]; groups=np.split(cols,np.where(np.diff(cols)!=1)[0]+1) if len(cols) else []
    for group in groups:
     vals=np.asarray(pixels[row,group],dtype='<f4'); encoded.extend(struct.pack('<HHH',int(row),int(group[0]),len(group)));encoded.extend(vals.tobytes());runs+=1;count+=len(group);nodata_count+=int(np.sum(vals==dem.nodata));valid=vals[vals!=dem.nodata];
     if len(valid):zmin=min(zmin,float(valid.min()));zmax=max(zmax,float(valid.max()))
     for col in group:
      x,y=dem.xy(int(row),int(col));global_cells.add((math.floor(x*2),math.floor(y*2)))
   compressed=zlib.compress(bytes(encoded),9);tiles.append({'tile':name,'sourceSha256':rawhash,'transform':list(dem.transform)[:6],'width':dem.width,'height':dem.height,'nodata':dem.nodata,'cellCount':count,'rowRunCount':runs,'binaryLayout':'repeated uint16LE row,startCol,count + count float32LE exact source values','compression':'zlib-deflate-base64','encodedSha256':hashlib.sha256(bytes(encoded)).hexdigest(),'compressedSha256':hashlib.sha256(compressed).hexdigest(),'data':base64.b64encode(compressed).decode()})
 # Check no gaps on .5m global grid in complete buffer, not merely in received tiles.
 ax=np.arange(math.floor(bounds[0]*2)/2,math.ceil(bounds[2]*2)/2,.5)+.25;ay=np.arange(math.floor(bounds[1]*2)/2,math.ceil(bounds[3]*2)/2,.5)+.25;xx,yy=np.meshgrid(ax,ay);mask=contains_xy(corridor,xx,yy);expected={(math.floor(x*2),math.floor(y*2)) for x,y in zip(xx[mask],yy[mask])};assert expected==global_cells,(len(expected),len(global_cells),len(expected-global_cells));assert nodata_count==0;assert sum(t["cellCount"] for t in tiles)==len(expected)
 # DTM tiles use exact raster-cell centres. Coordinates and heights remain independent from road sample hypotheses.
 terrain={'status':'local-review-only-native-qa-source','license':'CC BY 4.0','attribution':'Provincia Autonoma di Trento / Servizio Geologico, PAT 2014/2018 DTM, p_TN:79c6cdf0-c73a-46ba-870c-704bf4e27ac3','epsg':25832,'verticalDatum':'ITALGEO2005','cellSizeM':.5,'corridorHalfWidthM':half_width,'sourceWindow':[a,b],'expectedCellCount':len(expected),'nodataCellCount':nodata_count,'minGroundZ':zmin,'maxGroundZ':zmax,'tiles':tiles}
 ribbon={'status':'local-review-only-native-qa-input-not-ride','routeGeometryLicense':'ODbL-1.0, OpenStreetMap contributors; sellaronda-osm-source.json','roadCandidateSource':'pordoi-corridor-source-check.json / pordoi-corridor-lidar-source.json','terrainSource':'pordoi-ribbon-dtm-source.json','projectedSourceWindow':[a,b],'lengthM':b-a,'originalAdjacentTopologyNodes':road,'originalTopologyEdgeWayIds':route['edgeWayIds'][i0:i1],'originalNodeWindowIndices':[i0,i1],'candidateAtGradeSamples':sample,'localRenderTransformSuggestion':{'originE':715000,'originN':5152500,'verticalOrigin':2150,'x':'E-originE','z':'originN-N','y':'orthometricZ-verticalOrigin','warning':'coordinate frame only, not a route or source mutation'},'hold':{'roadZOutsideWindow':None,'bridgeTunnelRoadZ':None,'previousHeldStation':31380,'unsupportedRemainingRing':True,'publicActivation':False},'sourceGroundDifference':{'maxAbsMeters':max(abs(s['roadCandidateMinusGroundM']) for s in sample),'measurementMeaning':'point-derived candidate vs actual separately provided .5m source DTM cells, not runtime contact/collision proof'}}
 (out/terrain_name).write_text(json.dumps(terrain,separators=(',',':'),ensure_ascii=True)+'\n',encoding='utf-8')
 if not terrain_only: (out/'pordoi-native-qa-ribbon.json').write_text(json.dumps(ribbon,separators=(',',':'),ensure_ascii=True)+'\n',encoding='utf-8')
 print('ribbon',a,b,'original nodes',len(road),'samples',len(sample),'raw ground cells',len(expected),'ground nodata',nodata_count,'max measured candidate-ground delta',ribbon['sourceGroundDifference']['maxAbsMeters'],'encoded size',sum(len(t['data']) for t in tiles))
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('--raw',type=pathlib.Path,required=True);p.add_argument('--out',type=pathlib.Path,required=True);p.add_argument('--half-width',type=int,default=12);p.add_argument('--terrain-name',default='pordoi-ribbon-dtm-source.json');p.add_argument('--terrain-only',action='store_true');a=p.parse_args();run(a.raw,a.out,a.half_width,a.terrain_name,a.terrain_only)
