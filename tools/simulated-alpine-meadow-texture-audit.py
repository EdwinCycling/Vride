"""CPU repeat audit for actual shared grass/rock photographs; no GL or new assets."""
from pathlib import Path
import numpy as np
from PIL import Image
R=Path(__file__).resolve().parents[1]

def tex(name): return (np.asarray(Image.open(R/'assets'/name).convert('RGB')).astype(np.float32)/255)**2.2

def sample(im,u,v):
 h,w=im.shape[:2];x=(u%1)*w-.5;y=(v%1)*h-.5;i=np.floor(x).astype(int);j=np.floor(y).astype(int);a=(x-i)[...,None];b=(y-j)[...,None];return im[j%h,i%w]*(1-a)*(1-b)+im[j%h,(i+1)%w]*a*(1-b)+im[(j+1)%h,i%w]*(1-a)*b+im[(j+1)%h,(i+1)%w]*a*b

def gc(rgb):return .6*rgb+.4*rgb[:,1,None]*np.array([.63,1.20,.47])
g=tex('leafy_grass_diff_2k.jpg');rock=tex('rock_face_03_diff_1k.jpg');lum=np.array([.30,.58,.12]);
def old(x,z):return gc(.85*sample(g,x/4,z/4)+.15*sample(g,x/4*.137,z/4*.137))*(.91+.18*(sample(rock,x/4*.009,z/4*.009)@np.array([.333]*3)))[:,None]
def new(x,z):
 ax=.8*x-.6*z;az=.6*x+.8*z;bx=.358*x+.934*z;bz=-.934*x+.358*z;au=(ax+23*np.sin(az*.014+.7))/173;av=(az+19*np.sin(ax*.011-.53))/173;bu=(bx+8*np.sin(bz*.037+1.4))/47.3;bv=(bz+7*np.sin(bx*.029-.32))/47.3
 gp=.76*sample(g,bu*2.7,bv*2.7)+.24*sample(g,au*2.9,av*2.9);m=.68*(sample(rock,au,av)@lum)+.32*(sample(rock,bu,bv)@lum);return .10*old(x,z)+.90*gc(gp)*(.91+.18*m)[:,None]
def corr(a,b):return float(np.corrcoef(a@lum,b@lum)[0,1])
for cx,cz,label in [(-14370,12630,'Huez'),(-3650,-400,'Sella'),(12000,-10000,'French far slope')]:
 rng=np.random.default_rng(20261227);x=cx+rng.uniform(-450,450,10000);z=cz+rng.uniform(-450,450,10000);a=old(x,z);b=new(x,z);results=[(dx,dz,corr(a,old(x+dx,z+dz)),corr(b,new(x+dx,z+dz))) for dx,dz in [(4,0),(0,4),(12,0),(0,12)]];print(label,'recurrence',results,'luma means',float((a@lum).mean()),float((b@lum).mean()));assert all(old_r>.85 and abs(new_r)<.35 for _,_,old_r,new_r in results);assert abs(float((a@lum).mean()/(b@lum).mean())-1)<.1
