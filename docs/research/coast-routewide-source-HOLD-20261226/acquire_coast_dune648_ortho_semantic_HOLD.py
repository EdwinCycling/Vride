import json,pathlib,requests,io,hashlib,time,numpy as np
from PIL import Image
r=pathlib.Path('.');q=np.load(r/'coast-routewide-context-32512-80m-HOLD.npz');x=q['X'];y=q['Y'];mask=q['roiMask'];RGB=np.zeros((*mask.shape,3),dtype=np.uint8);valid=np.zeros(mask.shape,dtype=bool);manifest=[];block=512
# bounded actual source WMS on native grid, 0.25m image sampled into 0.5m cells;
# raw aerial pixels retained locally only, no photo texture or raw public output.
for j in range(0,len(y),block):
 for i in range(0,len(x),block):
  n=min(block,len(x)-i);m=min(block,len(y)-j);roi=mask[j:j+m,i:i+n]
  if not roi.any():continue
  bbox=[float(x[i]-.25),float(y[j+m-1]-.25),float(x[i+n-1]+.25),float(y[j]+.25)];params={'service':'WMS','request':'GetMap','version':'1.3.0','crs':'EPSG:28992','bbox':','.join(map(str,bbox)),'width':2*n,'height':2*m,'layers':'2026_orthoHR','styles':'','format':'image/png'}
  try:
   response=requests.get('https://service.pdok.nl/hwh/luchtfotorgb/wms/v1_0',params=params,timeout=(8,40));response.raise_for_status();im=Image.open(io.BytesIO(response.content)).convert('RGB');assert im.size==(2*n,2*m);a=np.asarray(im);cells=np.uint8(np.rint(a.reshape(m,2,n,2,3).mean(axis=(1,3))));RGB[j:j+m,i:i+n]=cells;valid[j:j+m,i:i+n]=(cells.max(axis=2)>12)&(cells.min(axis=2)<251);manifest.append(dict(status=response.status_code,url=response.url,boundsRD=bbox,shape=[m,n],bytes=len(response.content),sha256=hashlib.sha256(response.content).hexdigest()));print(j,i,len(response.content),flush=True)
  except Exception as e:manifest.append(dict(error=str(e),boundsRD=bbox,shape=[m,n]));print('HELD source crop',j,i,e,flush=True)
  time.sleep(.15)
np.savez_compressed(r/'coast-dune648-ortho-semantic-source-local-HOLD.npz',X=x,Y=y,meanRGB=RGB,valid=valid,roiMask=mask);report=dict(schema='vride.source-semantic-cover-evidence.v1',status='HOLD_PRIVATE_SOURCE_CLASSIFICATION',source='Official 2026 PDOK RGB aerial WMS',sourceOnly=True,sourcePixelResolutionM=.25,aggregatedCellM=.5,requests=manifest,roiNativeCells=int(mask.sum()),finiteImageCells=int((mask&valid).sum()),rawPhotoNotPublic=True);(r/'coast-dune648-ortho-semantic-source-report-HOLD.json').write_text(json.dumps(report,indent=2));print('coverage',report['finiteImageCells'],report['roiNativeCells'],flush=True)
