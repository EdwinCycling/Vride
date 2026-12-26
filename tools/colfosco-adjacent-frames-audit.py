"""Audit actual stationary normal Colfosco frames, not a simulator movement test.
Run on existing browser output: python tools/colfosco-adjacent-frames-audit.py <dir> --detail 75
"""
import argparse,json,pathlib
import numpy as np
from PIL import Image

ROIS={
 'forward':((960,105,1240,305),(675,210,755,300),(405,240,470,300)),
 'reverse':((180,230,325,305),(800,300,945,365)),
}

def main():
 p=argparse.ArgumentParser();p.add_argument('folder',type=pathlib.Path);p.add_argument('--detail',type=int,required=True);p.add_argument('--direction',choices=ROIS,action='append');p.add_argument('--limit',type=float,default=.0025);a=p.parse_args();out=[];bad=False
 for direction in a.direction or list(ROIS):
  stem=f'sim-sellaronda-{direction}-{a.detail}-golden';meta=json.loads((a.folder/(stem+'.json')).read_text());ims=[np.asarray(Image.open(a.folder/(stem+f'-{i}.png')).convert('RGB')).astype(np.int16) for i in range(3)];h,w=ims[0].shape[:2]
  def region(im,roi):x0,y0,x1,y1=roi;return im[round(y0*h/820):round(y1*h/820),round(x0*w/1240):round(x1*w/1240)]
  changes=[]
  for i in [1,2]:
   for j,r in enumerate(ROIS[direction]):
    prev,now=region(ims[i-1],r),region(ims[i],r);delta=np.max(np.abs(prev-now),axis=2);ratio=float((delta>30).mean());changes.append({'pair':[i-1,i],'roi':j,'pixelsOver30':int((delta>30).sum()),'fraction':ratio});bad|=ratio>a.limit
  extreme=[]
  for i,im in enumerate(ims):
   road=region(im,(0,305,1240,550));white=int((road>248).all(2).sum());black=int((road<5).all(2).sum());extreme.append([white,black]);bad|=white>0 or black>0
  out.append({'name':stem,'station':meta['station'],'camera':meta['camera'],'flickerROIs':changes,'p0WhiteBlackByFrame':extreme,'pilot':meta['sourceStats'].get('colfoscoPilot')})
 print(json.dumps(out,indent=2));raise SystemExit(1 if bad else 0)

if __name__=='__main__':main()
