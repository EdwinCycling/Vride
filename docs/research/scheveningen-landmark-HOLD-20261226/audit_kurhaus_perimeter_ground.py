import json,pathlib,hashlib,numpy as np,rasterio,math,collections
from shapely.geometry import shape,Point
from shapely.ops import unary_union
r=pathlib.Path('.').resolve();src=r.parent/'vride-testritten-20261221/coast-world-wiring-2e0d4a3-qa-20261223';st=json.load(open(src/'coast-corridor-download-status.json'));p=src/st['79000_458000']['file'];assert hashlib.sha256(p.read_bytes()).hexdigest()==st['79000_458000']['sourceSHA256'];dtm=rasterio.open(p);f=json.load(open(r/'kurhaus-source-footprints-HOLD.json'));G=shape(f['activeBGT']);M=shape(f['model']);meta=json.load(open(r/'kurhaus-active-BGT-ground-alignment-HOLD.json'));base=meta['sourceOriginRDNAP'][2];
# Outside actual model footprint, sample perimeter at 1m buffer using raw AHN6 0.5m cells only.
line=G.buffer(1).boundary;curves=list(line.geoms)if line.geom_type=='MultiLineString'else [line];coords=[]
for curve in curves:
 for s in np.linspace(0,curve.length,max(2,math.ceil(curve.length/2))):
  p=curve.interpolate(s);coords.append([p.x,p.y])
vals=np.array([v[0]for v in dtm.sample(coords)],float);valid=(vals>-9998)&np.isfinite(vals); delta=vals[valid]-base;out=dict(status='HOLD active source footprint outside model base support audit',AHN6SHA256=st['79000_458000']['sourceSHA256'],rawPerimeterSamples=len(vals),finiteSamples=int(valid.sum()),noData=int((~valid).sum()),groundModelBaseNAP=base,groundDifferenceMedianM=float(np.median(delta)),groundDifferenceAbsP95M=float(np.percentile(abs(delta),95)),groundDifferenceAbsMaxM=float(abs(delta).max()),groundNAPMinMax=[float(vals[valid].min()),float(vals[valid].max())],sourceSolidInvalid=True,sourceBaseAdjustmentAllowed=False,contactCertified=False)
(r/'kurhaus-perimeter-source-ground-HOLD.json').write_text(json.dumps(out,indent=2));print(json.dumps(out,indent=2));
