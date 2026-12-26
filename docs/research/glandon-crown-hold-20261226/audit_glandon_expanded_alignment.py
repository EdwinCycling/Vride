import json,numpy as np,pathlib,hashlib,collections
root=pathlib.Path('.');a=np.load(root/'glandon-source-crown-profile-audit.npz');q=json.load(open(root/'glandon-horizontal-alignment-candidates.json'))['rows']; deck={x['row'] for x in json.load(open(root/'glandon-ortho-reviewed-unmapped-decks.json'))};cloud=root/'glandon-expanded-alignment-copc';wins=collections.defaultdict(list)
for j in cloud.glob('window-*-*-job.json'):
 r=json.load(open(j));
 if r.get('status')=='success':
  p=cloud/r['snapshot'];assert hashlib.sha256(p.read_bytes()).hexdigest()==r['snapshotSha256'];pc=np.load(p);m=pc['classification']==2;wins[r['window']].append((np.column_stack([pc['x'][m],pc['y'][m]]),pc['z'][m]))
plan=json.load(open(root/'glandon-expanded-alignment-plan.json'))['windows'];q=[dict(row=i,station=float(a['source_station'][i]),window=w['id'],centreCandidate=[0.0]) for w in plan if w['id'] in wins for i in w['rows']]
result=[]
for row in q:
 if row['row']in deck:continue
 i=row['row'];xy=a['source_coords'][i];n=a['source_normals'][i];pp=np.unique(np.column_stack([np.concatenate([v[0]for v in wins[row['window']]]),np.concatenate([v[1]for v in wins[row['window']]])]),axis=0);dd=pp[:,:2]-xy;cross=dd@n;along=dd@np.array([n[1],-n[0]]);yy=pp[:,2];candidates=[]
 for off in np.arange(-5.5,5.51,.25):
  keep=(abs(along)<=1.4)&(abs(cross-off)<=2.2);A=np.column_stack([np.ones(sum(keep)),along[keep],cross[keep]-off]);z=yy[keep];
  if len(z)<60:continue
  cf=np.linalg.lstsq(A,z,rcond=None)[0];rr=z-A@cf;mad=np.median(abs(rr-np.median(rr)));good=abs(rr-np.median(rr))<=max(.10,3*mad);
  if sum(good)<60 or np.mean(good)<.75:continue
  A=A[good];z=z[good];cf=np.linalg.lstsq(A,z,rcond=None)[0];res=z-A@cf;spread=np.percentile(res,90)-np.percentile(res,10);bins=np.histogram(A[:,2],bins=np.linspace(-2.2,2.2,9))[0];covered=(bins>=3).all() and (A[:,1].min()<-.5 and A[:,1].max()>.5)
  if covered and spread<=.25 and abs(cf[1])<=.22 and abs(cf[2])<=.12: candidates.append(dict(offset=float(off),z=float(cf[0]),AlongPct=float(cf[1]*100),CrossPct=float(cf[2]*100),p80=float(spread),coverage=bins.tolist(),fitCount=len(z),fraction=float(np.mean(good))))
 candidates.sort(key=lambda c:(c['p80']+.012*abs(c['CrossPct'])+.008*abs(c['offset']-row['centreCandidate'][0])));best=candidates[0] if candidates else None
 result.append(dict(row=i,station=row['station'],window=row['window'],best=best,candidates=candidates));print(i,row['window'],'best',(round(best['offset'],2),round(best['p80'],2),round(best['CrossPct'],2))if best else None,len(candidates))
print('robust broad road strip verified',sum(bool(x['best'])for x in result),'of',len(result));json.dump(dict(status='HOLD; geometric evidence only, not pavement classification',rows=result),open(root/'glandon-expanded-alignment-plane-audit.json','w'),indent=2)
