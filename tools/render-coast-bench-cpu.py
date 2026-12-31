"""Diagnostic CPU projection of baseline and current actual shared coast bench.
Requires NumPy + Pillow; no WebGL. Baseline module transient only."""
from pathlib import Path
import json,subprocess,sys
import numpy as np
from PIL import Image,ImageDraw
root=Path(__file__).resolve().parents[1]
base=sys.argv[1]
temp=root/'assets'/'simulated-coast-furniture-baseline-temp.mjs'
data=None
try:
 with temp.open('xb') as f:f.write(subprocess.check_output(['git','show',base+':assets/simulated-coast-furniture.mjs'],cwd=root))
 script="""import * as T from './assets/vendor/three/0.160.0/build/three.module.js';import {mergeGeometries} from './assets/vendor/three/0.160.0/examples/jsm/utils/BufferGeometryUtils.js';let all=[];for(const [id,file] of [['baseline','./assets/simulated-coast-furniture-baseline-temp.mjs'],['candidate','./assets/simulated-coast-furniture.mjs']]){let {mountCoastFurniture}=await import(file);let scene=new T.Scene();mountCoastFurniture(T,mergeGeometries,scene,{items:[{id:'p',type:'bench',x:0,y:0,z:0,yaw:0,tint:1}],stats:{}},{registerDensity:m=>{let a=m.geometry.attributes;all.push({id,p:[...a.position.array],n:[...a.normal.array],col:[...a.color.array]})}})}console.log(JSON.stringify(all));"""
 data=json.loads(subprocess.check_output(['node','--input-type=module','-e',script],cwd=root))
finally:
 if temp.exists(): temp.unlink()
def norm(x):return x/np.linalg.norm(x)
W,H=600,340;scale=235;light=norm(np.array([-.65,.9,.7]))
def srgb(a):a=np.clip(a,0,1);return np.uint8(255*np.where(a<=.00313,12.92*a,1.055*a**(1/2.4)-.055))
def render(info):
 image=np.full((H,W,3),[199,204,199],np.uint8);depth=np.full((H,W),-np.inf)
 face=norm(np.array([.50,.32,.80]));r=norm(np.cross([0,1,0],face));up=np.cross(face,r)
 p=np.array(info['p']).reshape(-1,3)
 q=np.column_stack([W/2+(p@r)*scale,H-70-(p@up)*scale,p@face,np.array(info['col']).reshape(-1,3),np.array(info['n']).reshape(-1,3)])
 for v in q.reshape(-1,3,9):
  lo=np.maximum([0,0],np.floor(v[:,:2].min(0)).astype(int));hi=np.minimum([W,H],np.ceil(v[:,:2].max(0)).astype(int))
  if np.any(hi<=lo):continue
  e,f=v[1]-v[0],v[2]-v[0];det=e[0]*f[1]-e[1]*f[0]
  if abs(det)<.01:continue
  x,y=np.meshgrid(np.arange(lo[0],hi[0])+.5,np.arange(lo[1],hi[1])+.5)
  b=((x-v[0,0])*f[1]-(y-v[0,1])*f[0])/det;g=(e[0]*(y-v[0,1])-e[1]*(x-v[0,0]))/det
  z=v[0,2]+e[2]*b+f[2]*g;d=depth[lo[1]:hi[1],lo[0]:hi[0]];ok=(b>=0)&(g>=0)&(b+g<=1)&(z>d)
  if not ok.any():continue
  bary=np.stack((1-b-g,b,g),axis=-1)[ok];colors=bary@v[:,3:6];norms=bary@v[:,6:9];shade=.50+.5*np.maximum(0,norms@light)
  image[lo[1]:hi[1],lo[0]:hi[0]][ok]=srgb(colors*shade[:,None]);d[ok]=z[ok]
 im=Image.fromarray(image);ImageDraw.Draw(im).text((12,8),info['id'],fill=(30,30,30));return im
out=Image.new('RGB',(W*2,H))
for i,info in enumerate(data):out.paste(render(info),(i*W,0))
out.save(Path(sys.argv[2]),quality=94)
