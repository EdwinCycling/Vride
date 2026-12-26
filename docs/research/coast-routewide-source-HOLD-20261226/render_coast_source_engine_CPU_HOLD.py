import json,pathlib,base64,numpy as np
from PIL import Image,ImageDraw
r=pathlib.Path('.').resolve();src=json.load(open(r/'coast-source-context-actual-engine-frame-mesh-HOLD.json'))
W,H=2000,1240;focal=W*.72;NEAR=.18
for section in src:
 P=np.frombuffer(base64.b64decode(section['trianglesF32']),dtype='<f4').reshape(-1,3,3).astype(float);C=np.frombuffer(base64.b64decode(section['colorsU8']),dtype='u1').reshape(-1,3).astype(float);kind=np.frombuffer(base64.b64decode(section['kindU8']),dtype='u1')
 normal=np.cross(P[:,1]-P[:,0],P[:,2]-P[:,0]);length=np.linalg.norm(normal,axis=1);normal/=np.maximum(length,1e-10)[:,None];normal[normal[:,1]<0]*=-1
 sun=np.array([-.45,.85,-.35]);sun/=np.linalg.norm(sun);shade=np.clip(normal@sun,.05,1)
 # Original source-aligned vertex colors, simple soft CPU illumination;
 # actual Three lighting/material shader is not represented by this preview.
 colors=np.uint8(np.clip(C*(.73+.27*shade[:,None]),0,255));frames=[]
 for v in section['views']:
  cam=np.array(v['cam']);look=np.array(v['look']);f=look-cam;f/=np.linalg.norm(f);right=np.cross(f,[0,1,0]);right/=np.linalg.norm(right);up=np.cross(right,f)
  B=P-cam;X=B@right;Y=B@up;D=B@f;Q=np.stack([X,Y,D],-1)
  has=(D.max(axis=1)>NEAR)&(D.mean(axis=1)<165);ids=np.flatnonzero(has)
  order=ids[np.argsort(D[ids].mean(axis=1))[::-1]]
  im=Image.new('RGB',(W,H),'#b2c3cc');draw=ImageDraw.Draw(im)
  for k in order:
   q=Q[k]
   if np.min(q[:,2])<NEAR:
    out=[]
    for j in range(len(q)):
     a,b=q[j],q[(j+1)%len(q)];ai=a[2]>=NEAR;bi=b[2]>=NEAR
     if ai:out.append(a)
     if ai!=bi:out.append(a+(b-a)*((NEAR-a[2])/(b[2]-a[2])))
    if len(out)<3:continue
    q=np.asarray(out)
   xy=np.column_stack([W/2+q[:,0]/q[:,2]*focal,H/2-q[:,1]/q[:,2]*focal])
   if xy[:,0].max()<0 or xy[:,0].min()>W or xy[:,1].max()<0 or xy[:,1].min()>H:continue
   draw.polygon([tuple(t)for t in xy],fill=tuple(int(x)for x in colors[k]))
  im=im.resize((1000,620),Image.Resampling.LANCZOS);d=ImageDraw.Draw(im);d.rectangle((10,10,960,75),fill='#16212a')
  d.text((20,20),'HOLD | ACTUAL CUT ENGINE MESH | '+section['key']+' | non-riding source review',fill='white')
  d.text((20,40),('R'if v['reverse']else'F')+f' | stepped source crown pose {v["offset"]:+}m | 24m source grade {v["grade"]:+.2f}% | camera 1.65m',fill='#bbdbe5')
  d.text((20,57),'Direct 0.5m AHN6 terrain + active BGT; bare off-path NoData remains, representative material only',fill='#bbdbe5')
  nm=f'coast-engine-{section["key"]}-{"R"if v["reverse"]else"F"}-{v["offset"]:+}-HOLD.png';im.save(r/nm);frames.append((v,im));print(nm,flush=True)
 for reverse in [False,True]:
  imgs=[im for v,im in frames if v['reverse']==reverse];mont=Image.new('RGB',(1500,310))
  for i,im in enumerate(imgs):mont.paste(im.resize((500,310),Image.Resampling.LANCZOS),(i*500,0))
  mont.save(r/f'coast-engine-{section["key"]}-{"R"if reverse else"F"}-steps-HOLD.jpg',quality=90)
