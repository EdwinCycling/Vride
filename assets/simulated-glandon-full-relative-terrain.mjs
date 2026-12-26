import {GLANDON_FULL_RELATIVE_TERRAIN_SOURCE as source} from './simulated-glandon-full-relative-terrain-source.mjs?v=1';
import {planConnectedRelativeTerrain,mountConnectedRelativeTerrain} from './simulated-connected-relative-terrain.mjs?v=1';

// Public LiDAR-derived relative relief only. Shared source nodes are exact across
// tile boundaries; no absolute source altitude, road representation or source HUD.
const O=source.originEPSG2154,S=source.sampleStepM,T=source.tileSideM,W=source.tileWidth,N=W-1,EPS=1e-7;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const key=(e,n)=>`${e},${n}`,tiles=new Map(source.tiles.map(t=>[key(t.bbox[0],t.bbox[1]),t]));
const cache=new WeakMap();
function decode(t){let d=cache.get(t);if(d)return d;const raw=Uint8Array.from(atob(t.relativeHeights),c=>c.charCodeAt(0)),m=Uint8Array.from(atob(t.protectedMask),c=>c.charCodeAt(0));if(raw.length!==W*W*2||m.length!==Math.ceil(N*N/8))throw Error('Invalid full relative Glandon source packet');const v=new DataView(raw.buffer),h=new Float32Array(W*W);for(let i=0;i<h.length;i++)h[i]=v.getInt16(i*2,true)*source.relativeScaleM;d={h,m};cache.set(t,d);return d;}
function locate(e,n){const x=Math.floor(e/T)*T,y=Math.floor(n/T)*T;for(const [a,b] of [[x,y],[x-T,y],[x,y-T],[x-T,y-T]]){const t=tiles.get(key(a,b));if(t&&e>=a-EPS&&e<=a+T+EPS&&n>=b-EPS&&n<=b+T+EPS)return t;}return null;}
export function glandonFullSourceAt(x,z){const e=O[0]+x,n=O[1]-z,t=locate(e,n);if(!t)return null;const fx=clamp((e-t.bbox[0])/S,0,N),fz=clamp((t.bbox[3]-n)/S,0,N),i=Math.min(N-1,Math.floor(fx)),j=Math.min(N-1,Math.floor(fz)),u=fx-i,v=fz-j,k=j*W+i,{h}=decode(t);return (h[k]*(1-u)+h[k+1]*u)*(1-v)+(h[k+W]*(1-u)+h[k+W+1]*u)*v;}
export function glandonFullProtectedRect(x,z,step){
 // One extra sample at source edges; reject whole cells touching a missing
 // raster or any mapped protected feature tile. No extrapolation across gaps.
 const e0=O[0]+x-S,e1=O[0]+x+step+S,n0=O[1]-z-step-S,n1=O[1]-z+S;
 for(let e=Math.floor(e0/T)*T;e<=Math.floor((e1+EPS)/T)*T;e+=T)for(let n=Math.floor(n0/T)*T;n<=Math.floor((n1+EPS)/T)*T;n+=T){const t=tiles.get(key(e,n));if(!t)return true;const {m}=decode(t),i0=clamp(Math.floor((e0-e)/S),0,N-1),i1=clamp(Math.floor((e1-e)/S),0,N-1),j0=clamp(Math.floor((n+T-n1)/S),0,N-1),j1=clamp(Math.floor((n+T-n0)/S),0,N-1);for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){const k=j*N+i;if(m[k>>3]&(1<<(k&7)))return true;}}
 return false;
}
export function glandonFullTerrainBudget(detail){const n=clamp(Number(detail)||0,0,100);return n<15?{fineTarget:32,maxCells:450,maxVertices:14000,margin:180,fadeStart:135,amplitude:6}:n<45?{fineTarget:24,maxCells:650,maxVertices:26000,margin:250,fadeStart:185,amplitude:8}:n<75?{fineTarget:17,maxCells:1450,maxVertices:72000,margin:420,fadeStart:310,amplitude:10}:n<90?{fineTarget:14,maxCells:2600,maxVertices:100000,maxTriangles:130000,margin:600,fadeStart:450,amplitude:12}:{fineTarget:10,maxCells:2800,maxVertices:155000,margin:650,fadeStart:500,amplitude:12};}
// The active representative water uses base ground. Keep its actual rendered
// extent plus border untouched even if the public source polygon differs.
export function glandonFullWaterBounds(plan,padding=10){if(!plan)return null;if(!Number.isFinite(padding)||padding<0)throw Error('Invalid water margin');let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity;for(const t of plan.triangles??[])for(const p of t){if(!Number.isFinite(p.x)||!Number.isFinite(p.z))throw Error('Invalid protected runtime water');x0=Math.min(x0,p.x);z0=Math.min(z0,p.z);x1=Math.max(x1,p.x);z1=Math.max(z1,p.z);}if(!Number.isFinite(x0)||x1<x0||z1<z0)throw Error('Missing protected runtime water');return [x0-padding,z0-padding,x1+padding,z1+padding];}

const adapter={origin:O,regions:source.tiles.map(t=>{const [e0,n0,e1,n1]=t.bbox;return [e0-O[0],O[1]-n1,e1-O[0],O[1]-n0];}),sourceAt:glandonFullSourceAt,protectedRect:glandonFullProtectedRect,budgetFor:glandonFullTerrainBudget};
export function planSimulatedGlandonFullRelativeTerrain(args){return planConnectedRelativeTerrain(adapter,args);}
export function mountSimulatedGlandonFullRelativeTerrain(THREE,terrain,material,base,plan){return mountConnectedRelativeTerrain(THREE,terrain,material,base,plan,'Glandon');}
