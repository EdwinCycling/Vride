"""Diagnostic orthographic CPU render of actual optional resident meshes.
Requires NumPy and Pillow. No WebGL/browser or production scene."""
from pathlib import Path
import json,subprocess,sys
import numpy as np
from PIL import Image,ImageDraw
root=Path(__file__).resolve().parents[1]
script="""import {createHerriot} from './assets/landscape-objects/herriot/index.mjs';import {T} from './assets/landscape-objects/herriot/workshop.mjs';const kit=createHerriot();let all=[];for(let id of ['visitor','resident'])for(let phase of [0,.16,.34,.66]){const o=await kit.make(id,{lod:'near',variant:1,articulated:true});o.userData.update(phase,0,'walk',{phase,speed:id==='visitor'?1.25:.7});o.updateMatrixWorld(true);let list=[];o.traverse(v=>{if(!v.isMesh)return;let a=v.geometry.attributes,p=[],n=[],c=new T.Vector3(),m=new T.Matrix3().getNormalMatrix(v.matrixWorld);for(let i=0;i<a.position.count;i++){c.fromBufferAttribute(a.position,i).applyMatrix4(v.matrixWorld).toArray(p,p.length);c.fromBufferAttribute(a.normal,i).applyNormalMatrix(m).toArray(n,n.length)}list.push({p,n,col:[...a.color.array],idx:[...v.geometry.index.array]})});all.push({id,phase,list})};console.log(JSON.stringify(all));await kit.dispose();"""
data=json.loads(subprocess.check_output(['node','--input-type=module','-e',script],cwd=root))
def norm(x):return x/np.linalg.norm(x)
W,H=250,340;scale=150;light=norm(np.array([-.65,.9,.7]))
def srgb(a):a=np.clip(a,0,1);return np.uint8(255*np.where(a<=.00313,12.92*a,1.055*a**(1/2.4)-.055))
def render(info):
 image=np.full((H,W,3),[181,185,176],np.uint8);depth=np.full((H,W),-np.inf)
 face=norm(np.array([.88,.16,.46]));r=norm(np.cross([0,1,0],face));up=np.cross(face,r)
 for m in info['list']:
  p=np.array(m['p']).reshape(-1,3);q=np.column_stack([W/2+(p@r)*scale,H-26-(p@up)*scale,p@face,np.array(m['col']).reshape(-1,3),np.array(m['n']).reshape(-1,3)])
  for ii in np.array(m['idx']).reshape(-1,3):
   v=q[ii];lo=np.maximum([0,0],np.floor(v[:,:2].min(0)).astype(int));hi=np.minimum([W,H],np.ceil(v[:,:2].max(0)).astype(int))
   if np.any(hi<=lo):continue
   e,f=v[1]-v[0],v[2]-v[0];det=e[0]*f[1]-e[1]*f[0]
   if abs(det)<.01:continue
   x,y=np.meshgrid(np.arange(lo[0],hi[0])+.5,np.arange(lo[1],hi[1])+.5)
   b=((x-v[0,0])*f[1]-(y-v[0,1])*f[0])/det;g=(e[0]*(y-v[0,1])-e[1]*(x-v[0,0]))/det
   z=v[0,2]+e[2]*b+f[2]*g;d=depth[lo[1]:hi[1],lo[0]:hi[0]];ok=(b>=0)&(g>=0)&(b+g<=1)&(z>d)
   if not ok.any():continue
   bary=np.stack((1-b-g,b,g),axis=-1)[ok];colors=bary@v[:,3:6];norms=bary@v[:,6:9];shade=.50+.5*np.maximum(0,norms@light)
   image[lo[1]:hi[1],lo[0]:hi[0]][ok]=srgb(colors*shade[:,None]);d[ok]=z[ok]
 im=Image.fromarray(image);ImageDraw.Draw(im).text((5,5),f"{info['id']}  phase {info['phase']}",fill=(30,30,30));return im
out=Image.new('RGB',(W*4,H*2))
for i,info in enumerate(data):out.paste(render(info),((i%4)*W,(i//4)*H))
out.save(Path(sys.argv[1]),quality=94)
