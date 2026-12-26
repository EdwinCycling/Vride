import json,pathlib,numpy as np
from shapely.geometry import shape
r=pathlib.Path('.')
def profile(t,z,step=.25):
 lo=np.floor(t.min()/step)*step;idx=np.floor((t-lo)/step).astype(int);n=idx.max()+1;V=np.full(n,np.nan);groups=np.argsort(idx);idxs=idx[groups];zs=z[groups];starts=np.r_[0,np.flatnonzero(np.diff(idxs))+1];ends=np.r_[starts[1:],len(idxs)]
 for a,b in zip(starts,ends):
  if b-a>=5:V[idxs[a]]=np.median(zs[a:b])
 X=lo+(np.arange(n)+.5)*step;valid=np.isfinite(V)
 if valid.sum()<40:return None
 fill=np.interp(X,X[valid],V[valid]);smooth=np.convolve(np.pad(fill,40,mode='edge'),np.ones(81)/81,mode='valid');sig=fill-smooth
 freqs=np.fft.rfftfreq(len(sig),step);amp=np.abs(np.fft.rfft(sig*np.hanning(len(sig))))*4/len(sig);validP=(freqs>=1/12)&(freqs<=1/2);k=np.argmax(np.where(validP,amp,-1));return {'x':X,'v':V,'period':1/freqs[k],'amplitude':amp[k],'p95Amplitude':np.percentile(amp[validP],95),'signal':sig,'freqs':freqs,'spectral':amp}
def fit_phase(t,z,period,bins=24):
 phase=np.mod(t,period)/period;idx=np.minimum(bins-1,(phase*bins).astype(int));v=np.array([np.median(z[idx==i])if np.any(idx==i)else np.nan for i in range(bins)]);return v
out=[]
fits=json.load(open(r/'westland-greenhouse-source-fit-HOLD.json'))
for f in fits:
 id=f['BAG'];a=np.load(r/f'westland-roof-{id}-HOLD.npz');G=shape(json.load(open(r/f'westland-roof-{id}-geometry-HOLD.json'))['footprint']);x,y=np.meshgrid(a['X'],a['Y']);z=a['DSM'];M=a['roofFinite']&(abs(z-f['roofOfficialNAP'])<1.0);P=np.c_[x[M],y[M]];Y=z[M];box=np.array(G.minimum_rotated_rectangle.exterior.coords)[:4];U=box[1]-box[0];U/=np.linalg.norm(U);V=box[2]-box[1];V/=np.linalg.norm(V);o=np.array(G.centroid.coords[0]);Q=P-o
 options=[]
 for label,tan in [('u',U),('v',V)]:
  axis=tan[::-1]*[-1,1];t=Q@axis;s=Q@tan;pr=profile(t,Y)
  if pr is None:continue
  # Optimize source measured spacing around spectral candidate. Use phase-bin median robust roof cross profile.
  best=None
  for period in np.linspace(pr['period']*.93,pr['period']*1.07,45):
   vals=fit_phase(t,Y,period);pred=np.interp(np.mod(t,period)/period,(np.arange(len(vals))+.5)/len(vals),vals,period=1)
   err=np.median(abs(Y-pred));res=(err,period,vals)
   if best is None or err<best[0]:best=res
  err,period,vals=best;pred=np.interp(np.mod(t,period)/period,(np.arange(len(vals))+.5)/len(vals),vals,period=1)
  phasePieces=[]
  for group in range(3):
   bounds=np.percentile(s,[100*group/3,100*(group+1)/3]);ms=(s>=bounds[0])&(s<=bounds[1]);w=fit_phase(t[ms],Y[ms],period);phasePieces.append({'phaseRangeM':float(np.ptp(w)), 'phaseRMSEM':float(np.sqrt(np.mean((w-vals)**2)))})
  options.append({'axis':label,'roofRidgeDirectionRD':tan.tolist(),'perpendicularRD':axis.tolist(),'sourceOriginRD':o.tolist(),'dominantSpectralPeriodM':pr['period'],'spectralAmplitudeM':pr['amplitude'],'spectralP95AmplitudeM':pr['p95Amplitude'],'fitPeriodM':period,'phaseROOFNAP':vals.tolist(),'phaseHeightRangeM':float(np.ptp(vals)),'profileMedianAbsErrorM':float(err),'profileP95AbsErrorM':float(np.percentile(abs(Y-pred),95)),'flatMedianAbsErrorM':float(np.median(abs(Y-f['roofOfficialNAP']))),'flatP95AbsErrorM':float(np.percentile(abs(Y-f['roofOfficialNAP']),95)),'sectorConsistency':phasePieces})
 print(id,json.dumps(options,indent=2),flush=True);out.append({'BAG':id,'sourceSamples':len(Y),'options':options})
(r/'westland-greenhouse-roof-periodicity-HOLD.json').write_text(json.dumps(out,indent=2))
