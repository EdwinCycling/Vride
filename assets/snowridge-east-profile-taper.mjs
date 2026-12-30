// Crown-side source profile taper. Coordinates are deterministic witness points
// along the corrected fictional centreline, not a measured road survey.
// The terrain sample witness is supplied by the existing authored Crown model.
import {createElevationProfileSampler} from './world-route-runtime.js?v=42';
export const SNOWRIDGE_TAPER_LOCK=1060,SNOWRIDGE_TAPER_END=2800;
const ID='sceniclink-snowridge-crown-east',L=7828.159388627261;
const Y0=14.105057973258965,Y1=398.7418358601791;
function hermite(a,b,k0,k1,length,m){
 const t=m/length,t2=t*t,t3=t2*t;
 return (2*t3-3*t2+1)*a+(t3-2*t2+t)*length*k0+(-2*t3+3*t2)*b+(t3-t2)*length*k1;
}
export function taperSnowridgeEastProfile(edge,terrainHeight,witness){
 if(edge.id!==ID||Math.abs(edge.lengthMeters-L)>1e-6)return edge;
 if(typeof terrainHeight!=='function'||witness.length!==107)throw Error('Missing Crown source terrain witness');
 const source=edge.elevationProfile,H=createElevationProfileSampler(source),rev=d=>H(L-d);
 if(Math.abs(rev(0)-Y0)>1e-7||Math.abs(rev(L)-Y1)>1e-7||edge.scenicOverpass?.from!==2450||edge.scenicOverpass?.to!==3700)throw Error('Snowridge east original profile anchors changed');
 const points=[];let previous=rev(0);
 for(const [i,[x,z]] of witness.entries()){
  const y=terrainHeight(x,z,0);
  if(!Number.isFinite(y))throw Error('Missing Crown authored terrain');
  previous=Math.max(previous,y);points.push([i*10,previous]);
 }
 const low=createElevationProfileSampler(points),lock=SNOWRIDGE_TAPER_LOCK,end=SNOWRIDGE_TAPER_END;
 const startY=low(lock),finishY=rev(end),slope0=(low(lock)-low(lock-10))/10,slope1=(rev(end+2)-rev(end-2))/4;
 if(Math.abs(startY-16.740426331101784)>1e-5||Math.abs(finishY-126.53019736515957)>1e-5)throw Error('Crown authored terrain or original return profile changed');
 const height=d=>d<=lock?low(d):hermite(startY,finishY,slope0,slope1,end-lock,d-lock);
 const elevationProfile=[...source.filter(q=>q[0]<L-end),...Array.from({length:561},(_,i)=>{const d=end-i*5;return[L-d,height(d)];})];
 return {...edge,elevationProfile,snowridgeEastCrownProfileTaper:true,snowridgeEastCrownOriginalProfile:source};
}
export function certifySnowridgeTaperAxis(mapPoints,sample,witness){
 const p=sample([...mapPoints].reverse());
 return witness.every(([x,z],i)=>{const c=p(i*10/L);return Math.hypot(c[0]-x,c[1]-z)<.002;});
}
