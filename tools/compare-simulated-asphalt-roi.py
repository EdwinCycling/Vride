"""Quantify actual paired static asphalt ROI; no picture alterations to code/game assets."""
import argparse,json,pathlib,numpy as np
from PIL import Image,ImageDraw,ImageFilter
p=argparse.ArgumentParser();p.add_argument('baseline',type=pathlib.Path);p.add_argument('candidate',type=pathlib.Path);a=p.parse_args();A=json.loads((a.baseline/'report.json').read_text());B=json.loads((a.candidate/'report.json').read_text());assert A['route']==B['route'] and not A['candidate'] and B['candidate'];out={}
for mode,base in A['results'].items():
 c=B['results'][mode];x=base['static'];y=c['static'];assert abs(x['station']-y['station'])<1e-4;cam=float(np.linalg.norm(np.array(x['camera'])-y['camera']));q=float(np.linalg.norm(np.array(x['quaternion'])-y['quaternion']));assert cam<.001 and q<.001,(mode,cam,q); # <.115deg orientation mismatch after real motion; matched dry poses exact.
 assert x['length']==y['length'] and x['grade']==y['grade'] and x['sourceElevation']==y['sourceElevation'] and x['fov']==y['fov']
 im0=Image.open(a.baseline/(mode+'-static.png')).convert('RGB');im1=Image.open(a.candidate/(mode+'-static.png')).convert('RGB');assert im0.size==im1.size
 def roi(f):
  mask=Image.new('L',im0.size);draw=ImageDraw.Draw(mask)
  for poly in f['trackRoi']:draw.polygon([tuple(z)for z in poly],fill=255)
  return np.asarray(mask.filter(ImageFilter.MinFilter(9)))>0
 # Intersection of both independently projected strict interiors protects the mask even
 # with slight camera orientation differences after an actual moving weather trial.
 m=roi(x)&roi(y);m[int(im0.height*.78):,:]=False
 assert m.sum()>500
 l=lambda im:np.asarray(im.convert('L'),dtype=float)
 def stats(im):
  # Specific localized halo measure: approximate blob shape by differencing
  # 2px blur (reduces gravel speckle) and 12px local-background blur.
  lum=l(im);halo=l(im.convert('L').filter(ImageFilter.GaussianBlur(2)))-l(im.convert('L').filter(ImageFilter.GaussianBlur(12)));return {'lumaMedian':float(np.median(lum[m])),'lumaP95':float(np.quantile(lum[m],.95)),'haloP99':float(np.quantile(halo[m],.99)),'haloPeak':float(halo[m].max()),'haloPixelsAbove8':int((halo[m]>8).sum()),'haloPixelsAbove12':int((halo[m]>12).sum())}
 out[mode]={'route':A['route'],'roadInteriorPixels':int(m.sum()),'staticCameraDifferenceM':cam,'quaternionDifference':q,'baseline':stats(im0),'candidate':stats(im1),'meanAbsoluteLumaChange':float(np.mean(abs(l(im0)-l(im1))[m])),'movingBaselineSamples':len(base['frames']),'movingCandidateSamples':len(c['frames']),'weatherBaseline':x['weather'],'weatherCandidate':y['weather']}
 print(json.dumps({mode:out[mode]},indent=2))
(a.candidate/'paired-asphalt-roi.json').write_text(json.dumps(out,indent=2),encoding='utf-8')
