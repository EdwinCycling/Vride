import json,pathlib,numpy as np,hashlib
from PIL import Image
r=pathlib.Path('.');raw=json.load(open(r/'report.json'));report=dict(status='Actual native browser proof, held local source only',contexts=[],comparisons=[],motionComparisons=[],frames=[])
for v in raw:
 report['contexts'].append(dict(mode=v['mode'],direction=v['direction'],pageErrors=v['pageErrors'],pavementRays=len(v['raycasts']),maxPavementErrorM=max(x['error']for x in v['raycasts']),ownershipRays=len(v['ownershipRaycasts']),maxOwnershipErrorM=max(x['error']for x in v['ownershipRaycasts']),ownershipHitKinds=sorted({x['owner']for x in v['ownershipRaycasts']}),cameraPoses=v['poses'],renderBenchMs=[x['singleRenderAndFinishMs']for x in v['bench']],motionMeshes=[x['mesh']for x in v['motion']]))
def pix(fname):
 a=np.asarray(Image.open(r/fname).convert('RGB')).astype(np.int16);return a[130:] # exclude HUD, all sky below retained
for d in ['F','R']:
 for i in range(3):
  a=pix(f'native-{d}-{i}.png');b=pix(f'static-{d}-{i}.png');e=np.max(abs(a-b),axis=2);report['comparisons'].append(dict(direction=d,site=i,meanMaxChannelAbs=float(np.mean(e)),p95MaxChannelAbs=float(np.percentile(e,95)),p99MaxChannelAbs=float(np.percentile(e,99)),pixelsOver16Pct=float(np.mean(e>16)*100),pixelsOver32Pct=float(np.mean(e>32)*100)))
 for i in range(1,5):
  a=pix(f'native-{d}-motion-{i-1}.png');b=pix(f'native-{d}-motion-{i}.png');c=pix(f'static-{d}-motion-{i-1}.png');e=pix(f'static-{d}-motion-{i}.png');delta=np.max(abs((b-a)-(e-c)),axis=2);report['motionComparisons'].append(dict(direction=d,step=i,p95DifferenceOfMotion=float(np.percentile(delta,95)),p99DifferenceOfMotion=float(np.percentile(delta,99)),pixelsOver16Pct=float(np.mean(delta>16)*100)))
for f in sorted(r.glob('*.png')):report['frames'].append(dict(file=f.name,sha256=hashlib.sha256(f.read_bytes()).hexdigest()))
(r/'browser-proof-summary-HOLD.json').write_text(json.dumps(report,indent=2));print(json.dumps({k:v if k not in ['contexts','frames']else len(v)for k,v in report.items()},indent=2))
