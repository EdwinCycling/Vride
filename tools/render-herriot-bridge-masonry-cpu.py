"""Diagnostic software render, actual library mesh, no WebGL. Requires numpy/Pillow."""
import json,subprocess
from pathlib import Path
import numpy as np
from PIL import Image,ImageDraw
root=Path(__file__).resolve().parents[1]
script="""import {createHerriot} from './assets/landscape-objects/herriot/index.mjs';const kit=createHerriot();let o=await kit.make('bridgeRiver',{lod:'near',variant:0});let m=[];o.traverse(v=>{if(v.isMesh){let a=v.geometry.attributes;m.push({name:v.name,pos:[...a.position.array],norm:[...a.normal.array],col:[...a.color.array],uv:[...a.uv.array],idx:[...v.geometry.index.array]})}});console.log(JSON.stringify(m));await kit.dispose();"""
meshes=json.loads(subprocess.check_output(['node','--input-type=module','-e',script],cwd=root))
tex=np.asarray(Image.open(root/'assets/landscape-objects/herriot/bridge-masonry-color.webp').convert('RGB'))/255
def linear(x):return np.where(x<=.04045,x/12.92,((x+.055)/1.055)**2.4)
def srgb(x):x=np.clip(x,0,1);return np.uint8(255*np.where(x<.0031308,12.92*x,1.055*x**(1/2.4)-.055))
tex=linear(tex)
def norm(x):return x/np.linalg.norm(x)
W,H=960,540
def render(eye,target):
 eye=np.array(eye);f=norm(np.array(target)-eye);r=norm(np.cross(f,[0,1,0]));up=np.cross(r,f)
 image=np.full((H,W,3),[164,180,185],np.uint8);depth=np.full((H,W),np.inf)
 focal=H/.95
 light=norm(np.array([-.57,.86,-.55]))
 meshes2=meshes+[{'name':'road','pos':[-10.41,.006,-2.35,10.41,.006,-2.35,10.41,.006,2.35,-10.41,.006,2.35],'norm':[0,1,0]*4,'col':[.116,.104,.096]*4,'uv':[0,0]*4,'idx':[0,1,2,0,2,3]}]
 for m in meshes2:
  p=np.array(m['pos']).reshape(-1,3)-eye
  v=np.column_stack([p@r,p@up,p@f,np.array(m['col']).reshape(-1,3),np.array(m['norm']).reshape(-1,3),np.array(m['uv']).reshape(-1,2)])
  for ii in np.array(m['idx']).reshape(-1,3):
   poly=list(v[ii]);clipped=[]
   for a,b in zip(poly,poly[1:]+poly[:1]):
    if a[2]>=.2:clipped.append(a)
    if (a[2]>=.2)!=(b[2]>=.2):clipped.append(a+(b-a)*((.2-a[2])/(b[2]-a[2])))
   for k in range(1,len(clipped)-1):
    q=np.array([clipped[0],clipped[k],clipped[k+1]])
    screen=np.column_stack((W/2+focal*q[:,0]/q[:,2],H/2-focal*q[:,1]/q[:,2]))
    lo=np.maximum([0,0],np.floor(screen.min(0)).astype(int));hi=np.minimum([W,H],np.ceil(screen.max(0)).astype(int))
    if np.any(hi<=lo):continue
    u,w=screen[1]-screen[0],screen[2]-screen[0];det=u[0]*w[1]-u[1]*w[0]
    if abs(det)<.01:continue
    X,Y=np.meshgrid(np.arange(lo[0],hi[0])+.5,np.arange(lo[1],hi[1])+.5)
    b=((X-screen[0,0])*w[1]-(Y-screen[0,1])*w[0])/det;c=(u[0]*(Y-screen[0,1])-u[1]*(X-screen[0,0]))/det
    a=1-b-c;inv=a/q[0,2]+b/q[1,2]+c/q[2,2];z=np.divide(1,inv,out=np.full_like(inv,np.inf),where=inv>0)
    d=depth[lo[1]:hi[1],lo[0]:hi[0]]
    ok=(a>=0)&(b>=0)&(c>=0)&(z<d)
    if not ok.any():continue
    bary=np.stack((a[ok],b[ok],c[ok]),axis=1)/q[:,2];bary/=bary.sum(axis=1,keepdims=True)
    colors=bary@q[:,3:6];norms=bary@q[:,6:9]
    if m['name']=='bridge-masonry':
     uv=bary@q[:,9:];x=np.floor(uv[:,0]*512).astype(int)%512;y=np.floor(uv[:,1]*512).astype(int)%512;colors*=tex[y,x]
    shade=.53+.47*np.maximum(0,(norms@light));colors*=shade[:,None]
    pix=image[lo[1]:hi[1],lo[0]:hi[0]];pix[ok]=srgb(colors);d[ok]=z[ok]
 return Image.fromarray(image)
if __name__=='__main__':
 import sys
 out=Path(sys.argv[1]) if len(sys.argv)>1 else root/'bridge-masonry-preview.jpg'
 a=render([0,1.65,0],[10,1.5,0]);b=render([-12,5,-18],[0,-1,0])
 canvas=Image.new('RGB',(W,H*2));canvas.paste(a,(0,0));canvas.paste(b,(0,H));canvas.save(out,quality=95)
