"""Independent robust crown plane fit to official class2/class17 points at held road rows."""
import json,pathlib,numpy as np,hashlib,collections
root=pathlib.Path('.');cloud=root/'glandon-unresolved-copc';a=np.load(root/'glandon-source-crown-profile-audit.npz');features={q['part']:q for q in json.load(open(root/'glandon-bdtopo-feature-match.json',encoding='utf-8'))['matched']};surface={q['row']:q for q in json.load(open(root/'glandon-unresolved-surface-audit.json',encoding='utf-8'))['rows']};plan=json.load(open(root/'glandon-unresolved-crown-acquisition-plan.json',encoding='utf-8'));coords=a['source_coords'];p=a['source_feature_part'].astype(int);normals=a['source_normals'];station=a['station'];source_z=a['source_road_ngf'];windows=collections.defaultdict(list);stopped=[]
for j in cloud.glob('window-*-*-job.json'):
 q=json.load(open(j,encoding='utf-8'));
 if not q.get('window'):continue
 if q['status']!='success':stopped.append((q['window'],q['metadataId'],q.get('reason')));continue
 f=cloud/q['snapshot'];assert hashlib.sha256(f.read_bytes()).hexdigest()==q['snapshotSha256'];pc=np.load(f);windows[q['window']].append((q,pc))

def plane(px,z,xy,normal):
 radial=np.sum((px-xy)**2,axis=1)<4.0**2;dd=px[radial]-xy;cross=dd@normal;along=dd@np.array([normal[1],-normal[0]]);yy=z[radial];keep=(np.abs(along)<=1.5)&(np.abs(cross)<=.8);along,cross,yy=along[keep],cross[keep],yy[keep];
 if len(yy)<8:return None
 A=np.column_stack([np.ones(len(yy)),along,cross]);coeff=np.linalg.lstsq(A,yy,rcond=None)[0];res=yy-A@coeff;med=np.median(res);mad=np.median(abs(res-med));valid=abs(res-med)<=max(.08,3*mad);
 if sum(valid)<8:return None
 A=A[valid];yy=yy[valid];along=along[valid];cross=cross[valid];coeff=np.linalg.lstsq(A,yy,rcond=None)[0];res=yy-A@coeff;spread=float(np.percentile(res,90)-np.percentile(res,10));coverage=bool(np.min(along)<-.25 and np.max(along)>.25 and np.min(cross)<-.2 and np.max(cross)>.2)
 return dict(points=len(yy),crownNGF=float(coeff[0]),alongSlopePct=float(coeff[1]*100),crossSlopePct=float(coeff[2]*100),spreadP80M=spread,centerWithinSamples=coverage,passedPlane=bool(coverage and spread<=.25 and abs(coeff[1])<=.25 and abs(coeff[2])<=.15))

results=[]
for w in plan['windows']:
 snapshots=windows.get(w['id'],[])
 if not snapshots:continue
 xyz={};source_hashes=[q['snapshotSha256']for q,_ in snapshots];rows=sorted(set(n for q,_ in snapshots for n in q['targetRows']));
 for cls in (2,17):
  xy=np.concatenate([np.column_stack([pc['x'][pc['classification']==cls],pc['y'][pc['classification']==cls]])for _,pc in snapshots]);zz=np.concatenate([pc['z'][pc['classification']==cls]for _,pc in snapshots]);xyz[cls]=(xy,zz)
 for i in rows:
  tag=features[p[i]]['onGround'];fits={cls:plane(*xyz[cls],coords[i],normals[i]) for cls in (2,17)};srf=surface[i];reliable=None;basis=None
  if tag=='1':
   f=fits[17]
   if f and f['passedPlane'] and abs(f['crownNGF']-srf['surfaceTopCenterNGF'])<=.35:reliable=f;basis='class17 measured deck crown corroborates MNS'
   if reliable is None:
    f=fits[2]
    if f and f['passedPlane'] and abs(f['crownNGF']-srf['surfaceTopCenterNGF'])<=.25 and abs(srf['surfaceMinusGround'])<=.35:reliable=f;basis='class2 road top at abutment / ground-like position1; no underside claim'
   # At a deck-to-road classification boundary neither class alone may
   # straddle the exact centre. Combine only where independent plane estimates
   # agree and both are on the same measured MNS top, then re-fit full coverage.
   a2,a17=fits[2],fits[17]
   if reliable is None and a2 and a17 and max(a2['spreadP80M'],a17['spreadP80M'])<=.15 and abs(a2['crownNGF']-a17['crownNGF'])<=.15 and max(abs(a2['crownNGF']-srf['surfaceTopCenterNGF']),abs(a17['crownNGF']-srf['surfaceTopCenterNGF']))<=.25:
    f=plane(np.concatenate([xyz[2][0],xyz[17][0]]),np.concatenate([xyz[2][1],xyz[17][1]]),coords[i],normals[i])
    if f and f['passedPlane']:reliable=f;basis='measured class2+17 classification boundary, both independent planes same MNS road top'
  else:
   f=fits[2]
   if f and f['passedPlane'] and (abs(f['crownNGF']-srf['groundCenterNGF'])<=.35 or f['points']>=20 and f['spreadP80M']<=.1):reliable=f;basis='class2 measured ground crown'
  row=dict(row=i,station=float(station[i]),feature=features[p[i]]['cleabs'],window=w['id'],roadPosition=tag,sourceHashes=source_hashes,sourceRoadNGF=float(source_z[i]),groundMNT05m=srf['groundCenterNGF'],surfaceMNS05m=srf['surfaceTopCenterNGF'],class2=fits[2],class17=fits[17],accepted=bool(reliable),basis=basis,crownNGF=reliable['crownNGF'] if reliable else None,crownEGM2008=(reliable['crownNGF']+float(a['datum_shift'][i]))if reliable else None);results.append(row)
  print(w['id'],round(station[i],1),tag,'accepted',basis,'c2',None if not fits[2] else (fits[2]['points'],round(fits[2]['crownNGF']-srf['groundCenterNGF'],2),round(fits[2]['spreadP80M'],2)), 'c17',None if not fits[17] else (fits[17]['points'],round(fits[17]['crownNGF']-srf['surfaceTopCenterNGF'],2),round(fits[17]['spreadP80M'],2)))
print('windows cloud covered',len(windows),'rows measured',len(results),'accepted',sum(q['accepted']for q in results),'raised accepted',sum(q['accepted']and q['roadPosition']=='1'for q in results),'stopped',stopped)
(root/'glandon-unresolved-copc-audit.json').write_text(json.dumps(dict(status='HOLD until all ambiguous crown/deck regions resolved',rows=results,stopped=stopped),indent=2),encoding='utf-8')
