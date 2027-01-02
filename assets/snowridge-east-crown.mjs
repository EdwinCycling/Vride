import {certifySnowridgeTaperAxis} from './snowridge-east-profile-taper.mjs?v=5';
import {CROWN_TERRAIN_WITNESS} from './snowridge-east-crown-terrain-witness.mjs?v=1';
// Existing fictional connector from Snowridge to Crown. Only the two proven
// same-side separation windows change. No recorded road, logical station,
// source incline, middle overpass or neighbouring arm is changed.
import {createPolylineSampler} from './world-scenery.js?v=8';
export const SNOWRIDGE_EAST='sceniclink-snowridge-crown-east',SNOWRIDGE_EAST_LENGTH=7828.159388627261;
const length=p=>p.slice(1).reduce((s,q,i)=>s+Math.hypot(q[0]-p[i][0],q[1]-p[i][1]),0);
const near=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])<.00001;
const clamp=t=>Math.max(0,Math.min(1,t));
const WINDOWS=[
 {from:0,to:34,length:100.61997985400971,start:[-5406.804833913164,-20838.08915930496],end:[-5426.735408855991,-20740.256641627784],offset:(m,L)=>-.325*m*(1-m/L)**2},
 {from:271,to:416,length:424.79507996618327,start:[-5608.217471068043,-20075.977055610943],end:[-5772.607694747543,-19684.34384535406],offset:(m,L)=>-6.75*Math.sin(Math.PI*m/L)**2}
];
function patch(p,w){
 const core=p.slice(w.from,w.to+1),L=length(core);
 if(!near(core[0],w.start)||!near(core.at(-1),w.end)||Math.abs(L-w.length)>1e-5)throw Error('Snowridge east original Crown-side window changed');
 const sample=createPolylineSampler(core),steps=Math.ceil(L/1.5);
 return Array.from({length:steps+1},(_,i)=>{
  if(!i)return core[0];if(i===steps)return core.at(-1);
  const m=L*i/steps,q=sample(m/L),a=sample(clamp((m-.5)/L)),b=sample(clamp((m+.5)/L)),dx=b[0]-a[0],dz=b[1]-a[1],d=Math.hypot(dx,dz),off=w.offset(m,L);
  return[q[0]-dz/d*off,q[1]+dx/d*off];
 });
}
// Authored Snowridge-side split: a local lateral Hermite-like divergence,
// with identical endpoints, point count and physical arc length. The fixed
// coefficient is the CPU-solved root against the existing authored axis.
function axisFingerprint(points){let hash=2166136261;for(const p of points)for(const v of p){if(!Number.isFinite(v))return null;let n=Math.round(v*1000);for(let i=0;i<4;i++){hash=Math.imul(hash^(n&255),16777619)>>>0;n>>=8;}}return hash.toString(16).padStart(8,"0");}
export function shapeSnowridgeEastSnowridgeSide(axis){
 if(axis.length!==2838||axisFingerprint(axis.slice(0,37))!=="3b2d898d")return null;
 const L=length(axis),stations=[0];for(let i=1;i<axis.length;i++)stations.push(stations[i-1]+Math.hypot(axis[i][0]-axis[i-1][0],axis[i][1]-axis[i-1][1]));
 if(Math.abs(L-7828.958306713321)>1e-6)return null;
 const out=axis.map((p,i)=>{const s=stations[i];if(s<=0||s>=105)return p;const a=axis[Math.max(0,i-1)],b=axis[Math.min(axis.length-1,i+1)],dx=b[0]-a[0],dz=b[1]-a[1],d=Math.hypot(dx,dz),offset=.3946149179805707*s*(1-s/105)**2;return [p[0]-dz/d*offset,p[1]+dx/d*offset];});
 if(Math.abs(length(out)-L)>1e-7||axisFingerprint(out.slice(0,37))!=="6e66ce18")return null;return out;
}
export function shapeSnowridgeEastCrown(graph){
 const edge=graph.segments.find(e=>e.id===SNOWRIDGE_EAST);
 if(!edge||Math.abs(edge.lengthMeters-SNOWRIDGE_EAST_LENGTH)>1e-6)return graph;
 const p=[...edge.mapPoints].reverse();
 if(p.length!==2665||edge.from!=='scenicloop-snowridge-n0'||edge.to!=='scenicloop-crown-n0'||edge.scenicOverpass?.from!==2450||edge.scenicOverpass?.to!==3700)throw Error('Snowridge east source topology changed');
 const [a,b]=WINDOWS;
 const crownAxis=[...patch(p,a),...p.slice(a.to+1,b.from),...patch(p,b),...p.slice(b.to+1)].reverse();
 const mapPoints=shapeSnowridgeEastSnowridgeSide(crownAxis);if(!mapPoints)throw Error('Snowridge-side split source anchor or physical length changed');
 if(edge.snowridgeEastCrownProfileTaper&&!certifySnowridgeTaperAxis(mapPoints,createPolylineSampler,CROWN_TERRAIN_WITNESS))throw Error('Crown authored terrain witness no longer matches connector axis');
 return {...graph,segments:graph.segments.map(e=>e!==edge?e:{...e,mapPoints,snowridgeEastCrownSeparated:true,snowridgeEastSnowridgeSplit:true})};
}
