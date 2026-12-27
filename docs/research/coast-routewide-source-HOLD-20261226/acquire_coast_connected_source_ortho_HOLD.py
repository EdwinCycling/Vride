import pathlib,json,requests,io,hashlib,time,numpy as np
from PIL import Image,ImageDraw
from audit_coast_connected_candidate_screen_HOLD import polygons, F
R=pathlib.Path('.')
refs=[]
for s in [3500.,3528.,4107.5,7685.]:
 xy=np.array([np.interp(s,F[:,0],F[:,i])for i in [1,2]])
 bbox=[xy[0]-45,xy[1]-45,xy[0]+45,xy[1]+45];n=720
 params={'service':'WMS','request':'GetMap','version':'1.3.0','crs':'EPSG:28992','bbox':','.join(map(str,bbox)),'width':n,'height':n,'layers':'2026_orthoHR','styles':'','format':'image/png'}
 try:
  response=requests.get('https://service.pdok.nl/hwh/luchtfotorgb/wms/v1_0',params=params,timeout=(8,30));response.raise_for_status();im=Image.open(io.BytesIO(response.content)).convert('RGB');assert im.size==(n,n);im.save(R/f'coast-connected-{s}-ortho-local-HOLD.png')
  overlay=im.copy(); d=ImageDraw.Draw(overlay)
  def px(p):return ((p[0]-bbox[0])/90*n,(bbox[3]-p[1])/90*n)
  samples=np.arange(s-42,s+42,.5);A=np.column_stack([np.interp(samples,F[:,0],F[:,i])for i in [1,2]])
  items,tree,G,K=polygons(A);rect=G.intersection(__import__('shapely').geometry.box(*bbox))
  for g in ([rect]if rect.geom_type=='Polygon'else getattr(rect,'geoms',[])):
   if g.geom_type!='Polygon':continue
   d.line([px(p)for p in g.exterior.coords],fill='#00ffff',width=2)
  d.line([px(p)for p in A],fill='#ff2e99',width=2);p=px(xy);d.ellipse((p[0]-5,p[1]-5,p[0]+5,p[1]+5),fill='#ffff00');overlay.save(R/f'coast-connected-{s}-ortho-overlay-local-HOLD.png')
  refs.append({'station':s,'sourceURL':response.url,'sha256':hashlib.sha256(response.content).hexdigest(),'bytes':len(response.content),'boundsRD':bbox})
  print('reference',s,len(response.content),flush=True)
 except Exception as e: print('HOLD',s,str(e),flush=True);refs.append({'station':s,'error':str(e)})
 time.sleep(.2)
(R/'coast-connected-source-ortho-manifest-HOLD.json').write_text(json.dumps(refs,indent=2))
