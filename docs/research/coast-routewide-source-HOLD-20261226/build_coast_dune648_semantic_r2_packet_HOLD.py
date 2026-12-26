import json,pathlib,base64,numpy as np,hashlib
r=pathlib.Path('.');q=np.load(r/'coast-routewide-context-32512-80m-HOLD.npz');c=np.load(r/'coast-dune648-ortho-semantic-classes-r2-local-HOLD.npz');cl=json.load(open(r/'coast-dune648-ortho-semantic-classes-report-HOLD.json'));trace=json.load(open(r/'coast-dune648-pale-sand-cover-r2-report-HOLD.json'));palette=np.array([cl['palette'][str(i)]for i in range(12)],dtype=float);Q=c['terrainColorClassIDs'];C=c['classIDs'];roi=q['roiMask'];H,W=Q.shape
# Smooth only natural cover bands within their own source family by local 3x3,
# not road/footpath owner class. Original deterministic low-amplitude grain,
# absolute source grid coordinates => tile seam color matches bit-exactly.
V=palette[Q];nat=(Q>=1)&(Q<=8)&roi;acc=np.zeros_like(V);weight=np.zeros(Q.shape);p=np.pad(V,((1,1),(1,1),(0,0)),mode='edge');n=np.pad(nat,1,constant_values=False)
for j in range(3):
 for i in range(3):
  w=(2 if j==1 else 1)*(2 if i==1 else 1);valid=n[j:j+H,i:i+W];acc+=p[j:j+H,i:i+W]*valid[...,None]*w;weight+=valid*w
V[nat]=acc[nat]/weight[nat,None]
xx,yy=np.meshgrid(np.arange(W,dtype=np.uint32),np.arange(H,dtype=np.uint32));noise=(xx*1103515245)^(yy*2654435761);noise^=noise>>16;grain=(noise%5).astype(float)-2.;V=np.uint8(np.clip(np.rint(V+grain[...,None]),0,255));srcPath=r/'coast-source-context-648-80m-ownership-static-HOLD.json';original=json.load(open(srcPath));ctx=json.loads(json.dumps(original));sec=ctx['sections'][0];origin=ctx['originRD'];counts=0;apron=0;shared={};maxColorSeam=0
for i,t in enumerate(sec['terrainTiles']):
 n=t['nx']+1;m=t['nz']+1;gx=int(round((t['x0']+origin[0]-q['X'][0])/.5));gy=int(round((q['Y'][0]-(origin[1]-t['z0']))/.5));valid=np.frombuffer(base64.b64decode(t['validU8']),dtype='u1').reshape(m,n).astype(bool);old=np.frombuffer(base64.b64decode(t['colorU8']),dtype='u1').reshape(m,n,3).copy();part=roi[gy:gy+m,gx:gx+n]&valid;new=old.copy();new[part]=V[gy:gy+m,gx:gx+n][part];counts+=int(part.sum());apron+=int((valid&~part).sum());t['colorU8']=base64.b64encode(new.tobytes()).decode()
 # Exact shared source grid vertices same class color, no per-tile variation.
 for j in range(m):
  for k in range(n):
   if not valid[j,k] or (j not in [0,m-1]and k not in [0,n-1]):continue
   key=(gy+j,gx+k);v=new[j,k]
   if key in shared:maxColorSeam=max(maxColorSeam,int(np.max(abs(v.astype(int)-shared[key].astype(int)))))
   else:shared[key]=v.copy()
 assert all(t[x]==original['sections'][0]['terrainTiles'][i][x]for x in ['heightLeF32','validU8','normalLeF32','x0','z0','nx','nz','step'])
assert maxColorSeam==0
sec['semanticCoverReview']=dict(schema='vride.coastal-semantic-cover-review.v1',reviewOnly=True,sourceYear=2026,classificationBlockM=2.,noPhototexture=True,cyclewayBaseSRGB=[148,150,144],semiPavedBaseSRGB=[205,202,188],terrainColorGuard='exact cut interior only, exterior ownership unchanged',interpolatedSourceColors=True)
out=r/'coast-source-context-648-80m-semantic-r2-static-HOLD.json';out.write_text(json.dumps(ctx,separators=(',',':')));report=dict(status='HOLD_SEMANTIC_COLOR_ONLY_NO_GEOMETRY_CHANGE',sourcePacketSHA256=hashlib.sha256(srcPath.read_bytes()).hexdigest(),outputSHA256=hashlib.sha256(out.read_bytes()).hexdigest(),sharedSourceEdgeColorMaxByteDifference=maxColorSeam,semanticTiles=len(sec['terrainTiles']),validSemanticTileVertexCount=counts,apronRetainedPriorColorVertices=apron,exactHeightValidityNormalsUnchanged=True,exactSourceShoulderOwnershipUnchanged=(sec['shoulderOwnership']==original['sections'][0]['shoulderOwnership']),exactScrubSeedsUnchanged=(sec['lowScrub']==original['sections'][0]['lowScrub']),cutInteriorChangedColor=trace['cutInteriorChangedColor'],outsideGuardOverrideCount=trace['outsideGuardOverrideCount'],paleTraceRefinementAreaM2=trace['newPaleRefinementAreaM2'],classPalette=cl['palette']);(r/'coast-dune648-semantic-r2-packet-report-HOLD.json').write_text(json.dumps(report,indent=2));print(json.dumps(report,indent=2))

