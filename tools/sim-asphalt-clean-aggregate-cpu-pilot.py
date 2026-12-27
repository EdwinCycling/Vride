# CPU-only material experiment from installed CC0 Poly Haven Asphalt02 scan.
# Retain diffuse/normal matching, actual 3m source scale, no external images.
from pathlib import Path
from PIL import Image,ImageFilter
import numpy as np,json,hashlib,argparse
ROOT=Path(__file__).resolve().parents[1];parser=argparse.ArgumentParser();parser.add_argument('--out',required=True,type=Path);out=parser.parse_args().out;out.mkdir(parents=True,exist_ok=True)
diff=ROOT/'assets/asphalt_02_diff_2k.jpg';nor=ROOT/'assets/asphalt_02_nor_gl_2k.jpg';D=np.array(Image.open(diff).convert('RGB'),dtype=np.float32);N=np.array(Image.open(nor).convert('RGB'),dtype=np.float32)/127.5-1;assert D.shape==N.shape==(2048,2048,3)
# Reject visibly linear dark patches: original scan has two prominent longitudinal
# lines. Sample central source region away from cracks; score candidates via blurred
# dark-tail anisotropy so no prominent diagonal enters a replacement aggregate patch.
L=np.array(Image.open(diff).convert('L').filter(ImageFilter.GaussianBlur(2)),dtype=float);base=np.array(Image.open(diff).convert('L').filter(ImageFilter.GaussianBlur(22)),dtype=float);ratio=L-base;rng=np.random.default_rng(20261226)
SIZE=2048;PATCH=320;HOP=256;assert SIZE%HOP==0
candidates=[]
for j in range(1200):
 x=int(rng.integers(350,1100-PATCH));y=int(rng.integers(20,1880-PATCH));q=ratio[y:y+PATCH,x:x+PATCH];dark=(q<-17);score=float(np.quantile(np.maximum(dark.mean(axis=0),dark.mean(axis=1)),.98)+dark.mean()*1.5);candidates.append((score,x,y))
candidates.sort();pool=candidates[:240];coords=[];A=np.zeros_like(D);B=np.zeros_like(N);W=np.zeros((SIZE,SIZE),dtype=np.float32);t=np.ones(PATCH,dtype=np.float32);fade=np.sin(np.linspace(0,np.pi/2,64,dtype=np.float32))**2;t[:64]=fade;t[-64:]=fade[::-1];win=t[:,None]*t[None,:];
for i in range(SIZE//HOP):
 for j in range(SIZE//HOP):
  # Periodic overlapping quilt with bounded random crop and matched normal.
  score,x,y=pool[int(rng.integers(len(pool)))];coords.append((x,y,score));ii=(np.arange(PATCH)+i*HOP-32)%SIZE;jj=(np.arange(PATCH)+j*HOP-32)%SIZE;idx=np.ix_(ii,jj);A[idx]+=D[y:y+PATCH,x:x+PATCH]*win[...,None];B[idx]+=N[y:y+PATCH,x:x+PATCH]*win[...,None];W[idx]+=win
assert W.min()>.15;A/=W[...,None];B/=W[...,None];B/=np.maximum(1e-6,np.linalg.norm(B,axis=2,keepdims=True));C=np.clip(np.rint(A),0,255).astype('uint8');M=np.clip(np.rint((B+1)*127.5),0,255).astype('uint8');Image.fromarray(C).save(out/'asphalt-clean_diff_2k.jpg',quality=88,subsampling=0);Image.fromarray(M).save(out/'asphalt-clean_nor_gl_2k.jpg',quality=90,subsampling=0)
def metrics(rgb):
 im=Image.fromarray(rgb).convert('L');a=np.array(im,dtype=float);blur=np.array(im.filter(ImageFilter.GaussianBlur(2)),dtype=float);mean=np.array(im.filter(ImageFilter.GaussianBlur(22)),dtype=float);line=blur-mean;dark=line<-17;return dict(mean=float(a.mean()),std=float(a.std()),gritRms=float(np.sqrt(((a-blur)**2).mean())),darkLineFraction=float(dark.mean()),maxDarkColumnFraction=float(max(dark.mean(axis=0))),p99DarkColumnFraction=float(np.quantile(dark.mean(axis=0),.99)),seamStepP95=float(np.quantile(abs(a[:,0]-a[:,-1]),.95)),interiorStepP95=float(np.quantile(abs(a[:,1:]-a[:,:-1]),.95)))
# Compare actual full scan vs quilt and physically matched normal gradient intensity.
report={'sourceDiffuseSha256':hashlib.sha256(diff.read_bytes()).hexdigest(),'sourceNormalSha256':hashlib.sha256(nor.read_bytes()).hexdigest(),'sourcePhysicalWidthM':3,'derivedTilePhysicalWidthM':3,'sourceLicense':'Poly Haven Asphalt 02, Rob Tuytel, CC0','source':metrics(D.astype('uint8')),'derived':metrics(np.array(Image.open(out/'asphalt-clean_diff_2k.jpg').convert('RGB'))),'sourceNormalTiltP95':float(np.quantile(np.linalg.norm(N[:,:,:2],axis=2),.95)),'derivedNormalTiltP95':float(np.quantile(np.linalg.norm(B[:,:,:2],axis=2),.95)),'normalUnitLengthMaxError':float(np.max(abs(np.linalg.norm(B,axis=2)-1))),'candidatePoolDarkScoreRange':[pool[0][0],pool[-1][0]],'uniqueSourceCrops':len(set((x,y)for x,y,s in coords)),'quiltWeightMin':float(W.min())};(out/'report.json').write_text(json.dumps(report,indent=2),encoding='utf-8');print(json.dumps(report,indent=2))
