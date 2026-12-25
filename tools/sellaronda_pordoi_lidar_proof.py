"""Bounded measured point proof on a visually identified at-grade Pordoi road corridor."""
import argparse,hashlib,json,math,pathlib,sqlite3
import laspy,numpy as np,rasterio
from pyproj import Transformer
from shapely import from_wkb
from shapely.geometry import LineString,Point,box
from shapely.ops import unary_union

def main():
 p=argparse.ArgumentParser();p.add_argument('--raw',type=pathlib.Path,required=True);p.add_argument('--out',type=pathlib.Path,required=True);a=p.parse_args();d=a.out
 raw=a.raw; src=json.loads((d/'sellaronda-osm-source.json').read_text()); candidate=json.loads((d/'sellaronda-candidate.json').read_text()); route=candidate['directions']['counterclockwise']; nodes={n['id']:n for n in src['elements'] if n['type']=='node'}; t=Transformer.from_crs(4326,25832,always_xy=True); loc={i:t.transform(nodes[i]['lon'],nodes[i]['lat']) for i in route['nodeIds']}; line=LineString([loc[i] for i in route['nodeIds']]); tile=box(715500,5152000,716000,5152500); chunks=line.intersection(tile); seg=max(chunks.geoms,key=lambda x:x.length); assert 526<seg.length<528
 # Visually checked PAT 2015 orthophoto: conservative western 100m before parking area, no clipping/structures.
 assert math.dist(tuple(seg.coords[0]),(715500.0,5152208.6273940215))<0.01
 pordoi=raw/'5h715551520.laz'; las=laspy.read(pordoi); assert las.header.parse_crs().to_epsg()==25832; assert las.header.point_count==1111647
 count={str(int(k)):int(v) for k,v in zip(*np.unique(np.asarray(las.classification),return_counts=True))}; x=np.asarray(las.x);y=np.asarray(las.y);z=np.asarray(las.z);cls=np.asarray(las.classification)
 # Actual dataset road association, not a road-specific LAS class: ground returns in a 2.4m central mapped asphalt strip.
 # Only class 2 accepted. 1/6/7 are explicitly excluded. Unknown bridge/tunnel heights are never assigned.
 gps=[]
 for blob,ref in sqlite3.connect(raw/'viabilita_gestione_pat.gpkg').execute('select shape,cod_ser from viabilita_gestione_pat_v where cod_ser=?',('SS 48',)):
  head=8+{0:0,1:32,2:48,3:48,4:64}[(blob[3]>>1)&7]; geom=from_wkb(blob[head:]); clip=geom.intersection(tile);
  if not clip.is_empty:gps.append(clip)
 official=unary_union(gps)
 structures=[LineString([loc[route['nodeIds'][s['edgeIndex']]],loc[route['nodeIds'][s['edgeIndex']+1]]]) for s in route['rigidStructures']]
 struct=unary_union(structures)
 # Store only measured point raw integer XYZ and class in separate CC BY sample database. No source alterations.
 points={}; sections=[]
 with rasterio.open(raw/'5h715551520_DTM.asc') as dem:
  assert dem.res==(0.5,0.5); assert dem.width==1000 and dem.height==1000
  ras=dem.read(1); assert dem.nodata==-9999
  for s in range(10,101,10):
   p0=seg.interpolate(s); v=np.array(seg.interpolate(s+0.5).coords[0])-np.array(seg.interpolate(s-0.5).coords[0]);v=v/np.linalg.norm(v); normal=np.array([-v[1],v[0]]);px,py=p0.coords[0]; rs=np.array([px,py]); near=(np.abs(x-px)<9)&(np.abs(y-py)<9)&(cls==2); inds=np.flatnonzero(near); delta=np.c_[x[inds]-px,y[inds]-py]; du=delta@v; dv=delta@normal
   choices=[]
   for off in (-7,-5,-3,-1,0,1,3,5,7):
    sample=inds[(abs(du)<=1.25)&(abs(dv-off)<=0.5)]; data=z[sample]; center=rs+normal*off; row,col=dem.index(*center); ground=float(ras[row,col]) if 0<=row<dem.height and 0<=col<dem.width and ras[row,col]!=dem.nodata else None
    for i in sample:points[int(i)]=[int(las.X[i]),int(las.Y[i]),int(las.Z[i]),int(cls[i])]
    choices.append({'lateralMeters':off,'samplePointOrdinals':[int(i) for i in sample],'medianObservedGroundZ':round(float(np.median(data)),3) if len(data)>=3 else None,'observedSpreadM':round(float(np.ptp(data)),3) if len(data)>=3 else None,'dtmCellRowCol':[row,col],'dtmGroundZ':ground})
   main=inds[(abs(du)<=1.25)&(abs(dv)<=1.2)];data=z[main]; gap=p0.distance(official); clearance=p0.distance(struct)
   for i in main:points[int(i)]=[int(las.X[i]),int(las.Y[i]),int(las.Z[i]),int(cls[i])]
   spread=float(np.ptp(data)) if len(data) else math.inf; iqr=float(np.quantile(data,.75)-np.quantile(data,.25)) if len(data)>=4 else math.inf
   # Need sufficient locally coplanar measured ground returns inside mapped asphalt, official axis corroboration and structural buffer.
   eligible=len(data)>=5 and gap<=3 and clearance>=15 and iqr<=0.35 and spread<=0.75
   sections.append({'stationTileSegmentMeters':s,'stationFullRingProjectedMeters':round(line.project(p0),3),'roadAxisXY':[px,py],'tangentXY':v.tolist(),'normalXY':normal.tolist(),'officialPat2dAxisGapM':round(gap,3),'nearestMappedStructureM':round(clearance,3),'centralClass2PointOrdinals':[int(i) for i in main],'centralObservedIqrM':round(iqr,3) if math.isfinite(iqr) else None,'centralObservedSpreadM':round(spread,3) if math.isfinite(spread) else None,'candidateAtGradeSurfaceZ':round(float(np.median(data)),3) if eligible else None,'crossSectionGround':choices})
  source={'license':'CC BY 4.0','attribution':'Provincia Autonoma di Trento / Servizio Geologico, LiDAR dato grezzo PAT 2014/2018, p_TN:427eccce-b315-4316-adc6-c99ac2324c96','crs':'EPSG:25832 / ITALGEO2005 orthometric vertical datum per source metadata','tile':'5h715551520','pointFormat':str(las.header.point_format),'pointCountWholeTile':las.header.point_count,'classHistogram':count,'scaleXYZ':las.header.scales.tolist(),'offsetXYZ':las.header.offsets.tolist(),'selectedRawIntegerPointsByOrdinal':points}
 def sha(f): return hashlib.sha256((raw/f).read_bytes()).hexdigest()
 proof={'status':'local-review-only-not-road-profile','meaning':'Candidate measured class-2 ground returns in visually identified at-grade mapped asphalt center strip; not certified road-class/dedicated road-Z, no bridge/tunnel heights, no grade or runtime geometry modifications.','dataLicenses':{'OSM_axis_and_station_geometry':'ODbL-1.0, OpenStreetMap contributors; source offer sellaronda-osm-source.json','PAT_ground_cell_observations':'CC BY 4.0, Provincia Autonoma di Trento / Servizio Geologico; p_TN:79c6cdf0-c73a-46ba-870c-704bf4e27ac3','PAT_point_statistics':'CC BY 4.0; raw sample source pordoi-lidar-class2-source.json','PAT_centerline_proximity':'CC BY 4.0, Provincia Autonoma di Trento / SIAT'},'tile':'5h715551520','tileRingLengthM':round(chunks.length,3),'reviewWindowTileSegmentM':[10,100],'totalAcceptedSections':sum(v['candidateAtGradeSurfaceZ'] is not None for v in sections),'unsupported':{'remainderOfRingMeters':round(route['distanceMeters']-90,1),'bridgeTunnelWayCount':len({s['wayId'] for s in route['rigidStructures']}),'roadZOutsideWindow':None,'bridgeTunnelRoadZ':None},'sourceHashes':{'LAZ':sha('5h715551520.laz'),'DTM_ASC':sha('5h715551520_DTM.asc'),'PAT_orthophoto_WMS':sha('pordoi-ortho.png'),'PAT_2D_roads':sha('viabilita_gestione_pat.gpkg')},'surveyPrecisionMetadata':{'horizontalAccuracyM':0.5,'verticalAccuracyM_95pct':0.25,'verticalDatum':'ITALGEO2005','warning':'survey accuracy not derived candidate road accuracy; OSM/PAT alignment uncertainty remains'},'sections':sections}
 for f,o in [('pordoi-lidar-class2-source.json',source),('pordoi-at-grade-source-check.json',proof)]: (d/f).write_text(json.dumps(o,separators=(',',':'),ensure_ascii=True)+'\n',encoding='utf-8')
 print([(x['stationTileSegmentMeters'],len(x['centralClass2PointOrdinals']),x['officialPat2dAxisGapM'],x['centralObservedSpreadM'],x['candidateAtGradeSurfaceZ']) for x in sections]);print('accepted',proof['totalAcceptedSections'],'selected points',len(points))
if __name__=='__main__':main()
