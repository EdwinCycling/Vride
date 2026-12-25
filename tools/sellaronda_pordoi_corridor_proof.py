"""Conservative measured at-grade road candidate over source road geometry.

Uses a manually reviewed orthophoto window, published LAS class-2 returns,
independent official 2-D road axis, and explicit holds. Never mutates original
road coordinates, interpolates rejected road-Z, or supplies trainer grade.
"""
import argparse,hashlib,json,math,pathlib,sqlite3,re
import laspy,numpy as np,rasterio
from PIL import Image
from pyproj import Transformer
from shapely import from_wkb
from shapely.geometry import LineString,box
from shapely.ops import unary_union,substring

SOURCE_EPSG=25832
TILE_NAMES=('5h715051520','5h715551520')
ORTHO_BOUNDS=(715000,5152000,716000,5152500)
START,END,STEP=30860,32200,10
# Thresholds are deliberately conservative visual/measurement gates, not a road-class classifier.
MIN_POINTS=8
MAX_AXIS_GAP=3.0
MIN_STRUCTURE_BUFFER=20.0
MIN_PIXELS=0.8
MAX_LOCAL_GRADE=0.20
MAX_CROSS_SLOPE=0.15
MAX_RESIDUAL_P95=0.20
MAX_CONSECUTIVE_GRADE_JUMP=0.06

def tracked_manifest_sha256(path):
 # Only Git-tracked review manifests are line-ending neutral; raw source data hashes stay byte-exact.
 return hashlib.sha256(path.read_bytes().replace(b'\r\n',b'\n')).hexdigest()

class Orthophoto:
 def __init__(self,path,bounds,threshold=None):
  self.threshold=threshold or {'meanMin':150,'meanMax':245,'satMax':.32};assert 140<=self.threshold['meanMin']<self.threshold['meanMax']<=245 and 0<self.threshold['satMax']<=.32;self.rgb=np.asarray(Image.open(path).convert('RGB')).astype(np.float32);self.bounds=bounds;self.h,self.w=self.rgb.shape[:2];self.dx=(bounds[2]-bounds[0])/self.w;self.dy=(bounds[3]-bounds[1])/self.h
 def sample(self,xy):
  ix=np.floor((xy[:,0]-self.bounds[0])/self.dx).astype(int);iy=np.floor((self.bounds[3]-xy[:,1])/self.dy).astype(int); valid=(ix>=0)&(ix<self.w)&(iy>=0)&(iy<self.h); rgb=np.zeros((len(xy),3),dtype=float);rgb[valid]=self.rgb[iy[valid],ix[valid]];return rgb,valid
 def roadlike(self,xy):
  rgb,valid=self.sample(xy); mx=rgb.max(axis=1);sat=(mx-rgb.min(axis=1))/np.maximum(mx,1);mean=rgb.mean(axis=1);return valid&(mean>=self.threshold['meanMin'])&(mean<=self.threshold['meanMax'])&(sat<=self.threshold['satMax'])

def grade_fit(du,dv,z):
 """Robust observed-plane statistic; does not modify any measurement."""
 if len(z)<MIN_POINTS:return None
 A=np.c_[np.ones(len(z)),du,dv]; zz=z-np.median(z); good=np.ones(len(z),dtype=bool)
 for _ in range(3):
  if good.sum()<MIN_POINTS:return None
  coef=np.linalg.lstsq(A[good],zz[good],rcond=None)[0];res=zz-A@coef;med=np.median(res[good]);mad=np.median(abs(res[good]-med)); keep=abs(res-med)<=max(.09,3*1.4826*mad)
  if np.array_equal(keep,good):break
  good=keep
 if good.sum()<MIN_POINTS:return None
 coef=np.linalg.lstsq(A[good],zz[good],rcond=None)[0];res=zz-A@coef
 return {'z':float(coef[0]+np.median(z)),'longGrade':float(coef[1]),'crossSlope':float(coef[2]),'residualP95':float(np.quantile(abs(res[good]),.95)),'allResidualP95':float(np.quantile(abs(res),.95)),'inliers':good,'extentDu':float(np.ptp(du[good])),'extentDv':float(np.ptp(dv[good])),'condition':float(np.linalg.cond(A[good]))}

def run(raw,out,manifest=None):
 manifest=manifest or out/'pordoi-corridor-review-window.json'
 review=json.loads(manifest.read_text(encoding='utf-8-sig'));assert review['status']=='visually-reviewed-source-window-not-activation'
 start,end=review['reviewWindow'];step=review['samplingStepM'];tiles=tuple(review['tiles']);ortho_bounds=tuple(review['orthophotoBounds']);orthophoto=review['orthophoto'];refs_pat=review['officialPatRoadRefs'];direction=review['routeDirection']
 assert pathlib.Path(orthophoto).name==orthophoto and all(pathlib.Path(t).name==t for t in tiles)
 assert hashlib.sha256((raw/orthophoto).read_bytes()).hexdigest()==review['orthophotoSha256'],'different orthophoto requires independent visual review'
 assert end>start and (end-start)%step==0 and 5<=step<=15 and refs_pat and review['orthophotoObservation']
 prefix=review.get('outputPrefix','pordoi-corridor');assert re.fullmatch(r'[a-z0-9-]+',prefix)
 manual_holds=review.get('manualHoldSpans',[]);assert all(start<=h['fromStation']<=h['toStation']<=end and h['reason'] for h in manual_holds)
 src=json.loads((out/'sellaronda-osm-source.json').read_text()); candidate=json.loads((out/'sellaronda-candidate.json').read_text()); route=candidate['directions'][direction]; nodes={n['id']:n for n in src['elements'] if n['type']=='node'};t=Transformer.from_crs(4326,SOURCE_EPSG,always_xy=True); loc={i:t.transform(nodes[i]['lon'],nodes[i]['lat']) for i in route['nodeIds']};line=LineString([loc[i] for i in route['nodeIds']]);section=substring(line,start,end);boundary=box(*ortho_bounds)
 assert boundary.covers(section),'source route outside orthophoto coverage'; ortho=Orthophoto(raw/orthophoto,ortho_bounds,review.get('orthophotoPixelThreshold'))
 assert ortho.dx==ortho.dy==.5,'source ortho grid expected 0.5m'
 # Independent PAT centerline, not a road-Z source.
 pat=[]
 for blob,ref in sqlite3.connect(raw/'viabilita_gestione_pat.gpkg').execute('select shape,cod_ser from viabilita_gestione_pat_v where cod_ser in ('+','.join(['?']*len(refs_pat))+')',refs_pat):
  h=8+{0:0,1:32,2:48,3:48,4:64}[(blob[3]>>1)&7]; g=from_wkb(blob[h:]).intersection(boundary)
  if not g.is_empty:pat.append(g)
 official=unary_union(pat)
 structures=[LineString([loc[route['nodeIds'][s['edgeIndex']]],loc[route['nodeIds'][s['edgeIndex']+1]]]) for s in route['rigidStructures']];struct=unary_union(structures)
 # Preserve actual raw point ordinals and integer XYZ, separated by tile/source.
 sha=lambda f:hashlib.sha256((raw/f).read_bytes()).hexdigest()
 tile_data={};source_tiles={};rasters={}; minx,miny,maxx,maxy=section.bounds
 for name in tiles:
  f=raw/(name+'.laz');la=laspy.read(f);assert la.header.parse_crs().to_epsg()==SOURCE_EPSG
  x=np.asarray(la.x);y=np.asarray(la.y);z=np.asarray(la.z);cls=np.asarray(la.classification); keep=np.flatnonzero((cls==2)&(x>=minx-12)&(x<=maxx+12)&(y>=miny-12)&(y<=maxy+12)); tile_data[name]=(la,keep,np.c_[x[keep],y[keep]],z[keep]);
  source_tiles[name]={'pointCountWholeTile':la.header.point_count,'classHistogram':{str(int(k)):int(v) for k,v in zip(*np.unique(cls,return_counts=True))},'scaleXYZ':la.header.scales.tolist(),'offsetXYZ':la.header.offsets.tolist(),'selectedRawIntegerPointsByOrdinal':{},'sha256LAZ':sha(name+'.laz'),'sha256DTM':sha(name+'_DTM.asc')}
  with rasterio.open(raw/(name+'_DTM.asc')) as dem:
   assert dem.res==(.5,.5) and dem.width==dem.height==1000;rasters[name]=(dem.transform,dem.bounds,dem.read(1),dem.nodata)
 def ground(xy):
  for name,(transform,bounds,arr,nodata) in rasters.items():
   x,y=xy
   if bounds.left<=x<bounds.right and bounds.bottom<y<=bounds.top:
    col,row=(~transform)*(x,y);r,c=math.floor(row),math.floor(col);z=float(arr[r,c]);return {'tile':name,'row':r,'col':c,'groundZ':None if z==nodata else z}
  return None
 def batch(center,tan,norm,radius=9):
  refs=[]; coords=[]; heights=[]
  for name,(_,idx,xy,z) in tile_data.items():
   keep=(abs(xy[:,0]-center[0])<=radius)&(abs(xy[:,1]-center[1])<=radius);rows=np.flatnonzero(keep);refs.extend([(name,int(i)) for i in idx[rows]]);coords.append(xy[rows]);heights.append(z[rows])
  xy=np.concatenate(coords);z=np.concatenate(heights);delta=xy-center;return refs,xy,z,delta@tan,delta@norm
 def retain(refs,idx):
  result=[]
  for j in idx:
   name,i=refs[int(j)];la=tile_data[name][0];source_tiles[name]['selectedRawIntegerPointsByOrdinal'][str(i)]=[int(la.X[i]),int(la.Y[i]),int(la.Z[i]),int(la.classification[i])];result.append([name,i])
  return result
 sections=[]
 for st in range(start,end+1,step):
  center=np.array(line.interpolate(st).coords[0]);v=np.array(line.interpolate(st+1).coords[0])-np.array(line.interpolate(st-1).coords[0]);v=v/np.linalg.norm(v);n=np.array([-v[1],v[0]]);p=__import__('shapely').geometry.Point(center);axis_gap=p.distance(official);structure_gap=p.distance(struct)
  # Central pavement-like pixels, calibrated on actual visibly mapped paved serpentine and visually checked across entire source window.
  grid=np.array([center+u*v+w*n for u in (-2,-1,0,1,2) for w in (-1,-.5,0,.5,1)]); ortho_mask=ortho.roadlike(grid); fraction=ortho_mask.mean();
  refs,xy,z,du,dv=batch(center,v,n); central=(abs(du)<=2.5)&(abs(dv)<=1.2); original=np.flatnonzero(central); inside=ortho.roadlike(xy[original]); selected=original[inside];fit=grade_fit(du[selected],dv[selected],z[selected]); reasons=[]
  if axis_gap>MAX_AXIS_GAP:reasons.append('pat-axis-gap')
  if structure_gap<MIN_STRUCTURE_BUFFER:reasons.append('mapped-structure-buffer')
  if fraction<MIN_PIXELS:reasons.append('orthophoto-mask-low-confidence')
  for h in manual_holds:
   if h['fromStation']<=st<=h['toStation']:reasons.append('manual-visual-hold:'+h['reason'])
  if fit is None:reasons.append('insufficient-robust-measurements')
  else:
   if fit['extentDu']<3 or fit['extentDv']<1 or fit['condition']>10:reasons.append('measurement-spread-insufficient')
   if abs(fit['longGrade'])>MAX_LOCAL_GRADE:reasons.append('local-grade-outlier')
   if abs(fit['crossSlope'])>MAX_CROSS_SLOPE:reasons.append('cross-slope-outlier')
   if fit['residualP95']>MAX_RESIDUAL_P95 or fit['allResidualP95']>.35:reasons.append('surface-fit-residual')
   if fit['inliers'].sum()<.8*len(selected):reasons.append('too-many-excluded-returns')
  frame={'stationProjectedM':st,'axisXY':center.tolist(),'tangentXY':v.tolist(),'normalXY':n.tolist(),'patAxisGapM':round(axis_gap,3),'mappedStructureGapM':round(structure_gap,3),'orthophotoGridRoadlikeFraction':round(float(fraction),3),'orthophotoGridMask':[bool(x) for x in ortho_mask],'centralAllClass2Refs':retain(refs,original),'centralRoadlikeClass2Refs':retain(refs,selected),'candidateAtGradeSurfaceZ':None,'holdReasons':reasons,'fit':None,'groundDTM':ground(center)}
  if fit is not None:
   frame['fit']={k:round(value,6) for k,value in fit.items() if k!='inliers'};frame['fit']['inlierRefs']=retain(refs,selected[fit['inliers']]);
   if not reasons:frame['candidateAtGradeSurfaceZ']=round(fit['z'],3)
  # Every 50m and endpoints preserve actual ground-only full cross-section observations. Not roadway at outer offsets.
  if (st-start)%50==0 or st==end:
   frame['crossSection']=[{'offsetM':off,'class2Refs':retain(refs,np.flatnonzero((abs(du)<=1.25)&(abs(dv-off)<=.5))),'groundDTM':ground(center+off*n)} for off in (-7,-5,-3,-1,0,1,3,5,7)]
  sections.append(frame)
 # Connectivity is a measured adjacent-sample gate only. No interpolation over holds or profile smoothing.
 links=[]
 for a,b in zip(sections,sections[1:]):
  dz=None;grade=None;hold=[]
  if a['candidateAtGradeSurfaceZ'] is None or b['candidateAtGradeSurfaceZ'] is None:hold.append('missing-section')
  else:
   dz=b['candidateAtGradeSurfaceZ']-a['candidateAtGradeSurfaceZ'];grade=dz/(b['stationProjectedM']-a['stationProjectedM'])
   if abs(grade)>MAX_LOCAL_GRADE:hold.append('adjacent-grade-outlier')
  links.append({'fromStation':a['stationProjectedM'],'toStation':b['stationProjectedM'],'observedDeltaZ':round(dz,3) if dz is not None else None,'observedGradeFraction':round(grade,6) if grade is not None else None,'holdReasons':hold})
 for a,b in zip(links,links[1:]):
  if a['observedGradeFraction'] is not None and b['observedGradeFraction'] is not None and abs(a['observedGradeFraction']-b['observedGradeFraction'])>MAX_CONSECUTIVE_GRADE_JUMP: b['holdReasons'].append('adjacent-grade-jump')
 runs=[]; runstart=None
 for l in links:
  if l['holdReasons']:
   if runstart is not None:runs.append([runstart,l['fromStation']]);runstart=None
  elif runstart is None:runstart=l['fromStation']
 if runstart is not None:runs.append([runstart,links[-1]['toStation']])
 # Robust 30–50m grade statistics only for fully supported adjacent links, no smoothing/adjustment of measured heights.
 for i,f in enumerate(sections):
  nearby=links[max(0,i-2):min(len(links),i+3)];f['robustNearbyGradeFraction']=round(float(np.median([l['observedGradeFraction'] for l in nearby])),6) if len(nearby)>=3 and all(not l['holdReasons'] for l in nearby) else None
 proof={'status':'local-review-only-not-road-profile','meaning':'Measured class2 candidate at-grade road surfaces in independently visually checked orthophoto window, not certified road class/Z or interpolated runtime road profile. Null means unsupported.','visualReviewManifestSHA256':tracked_manifest_sha256(manifest),'visualReviewManifest':manifest.name,'routeDirection':direction,'officialPatRoadRefs':refs_pat,'sourceOffer':review.get('reuseSourceOffer',prefix+'-lidar-source.json'),'roadGeometryLicense':'ODbL-1.0, OpenStreetMap contributors; sellaronda-osm-source.json','officialReferenceLicense':'CC BY 4.0, Provincia Autonoma di Trento / SIAT','pointAndGroundLicense':'CC BY 4.0, Provincia Autonoma di Trento / Servizio Geologico','stationing':'EPSG25832 projected chainage, not total geodetic ring mileage','reviewWindow':[start,end],'samplingStepM':step,'orthophotoBounds':list(ortho_bounds),'orthophotoSourceSHA256':sha(orthophoto),'orthophotoResolutionM':ortho.dx,'orthophotoPavementLikeThreshold':{**ortho.threshold,'minimumCentralFraction':MIN_PIXELS,'meaning':'visually corroborated spectral confidence, not surveyed road polygon'},'thresholds':{'maxPatAxisGapM':MAX_AXIS_GAP,'structureBufferM':MIN_STRUCTURE_BUFFER,'minPoints':MIN_POINTS,'maxLocalGrade':MAX_LOCAL_GRADE,'maxCrossSlope':MAX_CROSS_SLOPE,'maxResidualP95':MAX_RESIDUAL_P95,'maxAdjacentGradeJump':MAX_CONSECUTIVE_GRADE_JUMP},'unsupported':{'bridgeTunnelZ':None,'outsideReviewWindowZ':None,'routeRemainingOutsideWindowM':round(route['distanceMeters']-(end-start),1)},'acceptedSectionCount':sum(s['candidateAtGradeSurfaceZ'] is not None for s in sections),'supportedRuns':runs,'longestSupportedAdjacentRunM':max([b-a for a,b in runs],default=0),'sections':sections,'adjacentLinks':links}
 source={'license':'CC BY 4.0','attribution':'Provincia Autonoma di Trento / Servizio Geologico, LiDAR dato grezzo PAT 2014/2018, p_TN:427eccce-b315-4316-adc6-c99ac2324c96','crs':'EPSG:25832 / ITALGEO2005 orthometric vertical datum per raw metadata','tiles':source_tiles}
 if review.get('reuseSourceOffer'):
  source_name=review['reuseSourceOffer'];assert pathlib.Path(source_name).name==source_name
  assert json.loads((out/source_name).read_text())==source,'source offer differs; do not silently reuse'
 else: (out/(prefix+'-lidar-source.json')).write_text(json.dumps(source,separators=(',',':'),ensure_ascii=True)+'\n',encoding='utf-8')
 (out/(prefix+'-source-check.json')).write_text(json.dumps(proof,separators=(',',':'),ensure_ascii=True)+'\n',encoding='utf-8')
 print('accepted',proof['acceptedSectionCount'],'/',len(sections),'runs',runs,'longest',proof['longestSupportedAdjacentRunM'],'selected raw points',sum(len(t['selectedRawIntegerPointsByOrdinal']) for t in source_tiles.values()))
 print('section holds',[(s['stationProjectedM'],s['holdReasons'],s['patAxisGapM'],s['orthophotoGridRoadlikeFraction']) for s in sections if s['holdReasons']]);print('link holds',[(l['fromStation'],l['holdReasons'],l['observedGradeFraction']) for l in links if l['holdReasons']]);return proof
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('--raw',type=pathlib.Path,required=True);p.add_argument('--out',type=pathlib.Path,required=True);p.add_argument('--manifest',type=pathlib.Path);a=p.parse_args();run(a.raw,a.out,a.manifest)
