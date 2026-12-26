import json,pathlib,numpy as np
from shapely import points
from shapely.strtree import STRtree
r=pathlib.Path('.'); F=json.load(open(r/'northbound-coast-native-1m-top12-pavement-rows-HOLD.json'));R=json.load(open(r/'southbound-coast-native-1m-top12-pavement-rows-HOLD.json'));fs=np.array([v['s']for v in F]);rs=np.array([v['s']for v in R]);P=np.array([v['xy']for v in F]);Q=np.array([v['xy']for v in R]);tree=STRtree(points(Q));j=tree.nearest(points(P)); dist=np.linalg.norm(P-Q[j],axis=1);zF=np.array([v['rawNAP']for v in F]);zR=np.array([v['rawNAP']for v in R]);widthF=np.array([[v['left'],v['right']]for v in F]);widthR=np.array([[v['right'],v['left']]for v in R]);sur=np.array([v['surface']==R[k]['surface']for v,k in zip(F,j)]);dW=np.max(abs(widthF-widthR[j]),axis=1);dZ=abs(zF-zR[j]);T=np.gradient(P,axis=0);U=np.gradient(Q,axis=0);T/=np.linalg.norm(T,axis=1)[:,None];U/=np.linalg.norm(U,axis=1)[:,None];dot=np.sum(T*U[j],axis=1); good=(dist<=.6)&(dW<=.15)&(dZ<=.10)&sur&(dot<-.98);groups=[]
for i in np.flatnonzero(good):
 if not groups or fs[i]-fs[groups[-1][-1]]!=1 or rs[j[groups[-1][-1]]]-rs[j[i]] not in [0,1,2]:groups.append([i])
 else:groups[-1].append(i)
out=[]
for g in sorted(groups,key=len,reverse=True):
 if len(g)<5:continue
 out.append(dict(F=[float(fs[g[0]]),float(fs[g[-1]])],R=[float(rs[j[g[0]]]),float(rs[j[g[-1]]])],rows=len(g),lengthM=len(g)-1,medianNearestRDm=float(np.median(dist[g])),p95WidthAsymDiffM=float(np.percentile(dW[g],95)),p95NAPdifferenceM=float(np.percentile(dZ[g],95)),surface=F[g[0]]['surface']))
result=dict(FsampleRows=len(F),RsampleRows=len(R),Fmatched=int(good.sum()),candidatePairedLengthM=sum(x['lengthM'] for x in out),groups=out);(r/'coast-routewide-direction-pair-screen-HOLD.json').write_text(json.dumps(result,indent=2));print(json.dumps({**result,'groups':out[:15]},indent=2))
