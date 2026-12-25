"""Conservative 1m station pavement interior lookup from inspected PAT image.
No certified pavement polygons; do not extend beyond measured central plane."""
import argparse,hashlib,json,pathlib,numpy as np
from shapely.geometry import LineString
from shapely import contains_xy
from sellaronda_pordoi_corridor_proof import Orthophoto,tracked_manifest_sha256

def run(raw,out):
 review=out/'pordoi-corridor-review-window.json';r=json.loads(review.read_text());photo=raw/r['orthophoto'];assert hashlib.sha256(photo.read_bytes()).hexdigest()==r['orthophotoSha256'];ortho=Orthophoto(photo,r['orthophotoBounds']);ribbon=json.loads((out/'pordoi-native-qa-ribbon.json').read_text());nodes=ribbon['originalAdjacentTopologyNodes'];chain=np.array([p['projectedChainageM'] for p in nodes]);xy=np.array([p['epsg25832xy'] for p in nodes]);a,b=ribbon['projectedSourceWindow'];sections=[]
 def pos(s):return np.array([np.interp(s,chain,xy[:,0]),np.interp(s,chain,xy[:,1])])
 # 1.2m is measurement strip limit, NOT claimed full road width. Contiguous spectral/visual interior support only.
 for s in range(a,b+1):
  center=pos(s);vec=pos(s+.5)-pos(s-.5);v=vec/np.linalg.norm(vec);n=np.array([-v[1],v[0]]);columns=[]
  for off in (-1.2,-.9,-.6,-.3,0,.3,.6,.9,1.2):
   pixels=ortho.roadlike(np.array([center+u*v+off*n for u in (-.5,0,.5)]));columns.append({'offsetM':off,'roadlikeFlags':[bool(x) for x in pixels],'supported':bool(pixels[1] and pixels.sum()>=2)})
  left=right=0.;holds=[]
  if columns[4]['supported']:
   for k in range(3,-1,-1):
    if not columns[k]['supported']:break
    left=-columns[k]['offsetM']
   for k in range(5,9):
    if not columns[k]['supported']:break
    right=columns[k]['offsetM']
  if left<.6 or right<.6:holds.append('visible-central-pavement-too-narrow-or-occluded')
  sections.append({'stationProjectedM':s,'sourceAxisXY':center.tolist(),'normalXY':n.tolist(),'pavementInteriorLeftM':left if not holds else None,'pavementInteriorRightM':right if not holds else None,'holdReasons':holds,'pixelSupport':columns,'outerRoadEdgesUnverified':True})
 links=[{'fromStation':a['stationProjectedM'],'toStation':b['stationProjectedM'],'clipSupported':not a['holdReasons'] and not b['holdReasons']} for a,b in zip(sections,sections[1:])]; result={'status':'local-render-diagnostic-pavement-interior-only','reviewManifestHash':tracked_manifest_sha256(review),'rawOrthophotoSha256':r['orthophotoSha256'],'measuredLateralLimitM':1.2,'stationWindow':[a,b],'sourcePixelGridM':.5,'supportRule':'central pixel roadlike + >=2/3 longitudinal samples; contiguous columns from source axis; no support beyond measured ±1.2m; min each side .6m','sourceFullPavementWidth':None,'sections':sections,'links':links,'supported1mLinks':sum(l['clipSupported'] for l in links),'heldStations':sum(bool(s['holdReasons']) for s in sections),'narrowedStations':sum(not s['holdReasons'] and min(s['pavementInteriorLeftM'],s['pavementInteriorRightM'])<1.2 for s in sections)};(out/'pordoi-seam-pavement-support.json').write_text(json.dumps(result,separators=(',',':'))+'\n');print({k:v for k,v in result.items() if k not in ('sections','links')})
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('--raw',type=pathlib.Path,required=True);p.add_argument('--out',type=pathlib.Path,required=True);a=p.parse_args();run(a.raw,a.out)
