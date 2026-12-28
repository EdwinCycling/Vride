import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {performance} from 'node:perf_hooks';
import {WORLD_MAP_GRAPH,selectWorldExpeditionGraph} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import * as THREE from '../assets/vendor/three/0.160.0/build/three.module.js';
const html=readFileSync(new URL('../ride.html',import.meta.url),'utf8');
const smooth=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t);};
const worldGraph=buildWorldRouteGeometry(selectWorldExpeditionGraph(WORLD_MAP_GRAPH,new Set()));
const pineTrailSegment=worldGraph.segments.find(s=>s.id==='pine-hollow-mtb'),pineRavineSpec=pineTrailSegment.scenery.ravine;
const frame=new Function(html.slice(html.indexOf('function worldPolylineFrameAt('),html.indexOf('const pineTrailSegment ='))+';return worldPolylineFrameAt')();
const count=Math.max(2,Math.ceil((pineRavineSpec.to-pineRavineSpec.from)*pineTrailSegment.lengthMeters/55)+1);
const pineRavineSamples=Array.from({length:count},(_,i)=>frame(pineTrailSegment.mapPoints,pineRavineSpec.from+(pineRavineSpec.to-pineRavineSpec.from)*i/(count-1)));
const candidate=new Function('pineRavineSpec','pineRavineSamples','pineTrailSegment','smooth',html.slice(html.indexOf('const pineRavineBounds='),html.indexOf('const worldTrailBounds ='))+';return pineRavineRise')(pineRavineSpec,pineRavineSamples,pineTrailSegment,smooth);
function original(x,z){
 let distance=Infinity,routeMeters=pineRavineSpec.from*pineTrailSegment.lengthMeters;
 for(let i=1;i<pineRavineSamples.length;i++){
  const a=pineRavineSamples[i-1],b=pineRavineSamples[i],dx=b.x-a.x,dz=b.z-a.z,span2=dx*dx+dz*dz||1;
  const t=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/span2));
  const ex=x-a.x-dx*t,ez=z-a.z-dz*t,d=Math.hypot(ex,ez);
  if(d<distance){distance=d;routeMeters=a.distance+(b.distance-a.distance)*t;}
 }
 if(distance>pineRavineSpec.wallFadeMeters)return 0;
 const start=pineRavineSpec.from*pineTrailSegment.lengthMeters,end=pineRavineSpec.to*pineTrailSegment.lengthMeters;
 const fade=smooth(start,start+pineRavineSpec.wallFadeMeters,routeMeters)*(1-smooth(end-pineRavineSpec.wallFadeMeters,end,routeMeters));
 const wall=smooth(pineRavineSpec.wallStartMeters,pineRavineSpec.wallPeakMeters,distance)*(1-smooth(pineRavineSpec.wallEndMeters,pineRavineSpec.wallFadeMeters,distance));
 return wall*fade*pineRavineSpec.wallHeightMeters;
}
function grid(fn,half,gridSize){const start=performance.now(),values=new Float32Array((gridSize+1)**2);let n=0;for(let iz=0;iz<=gridSize;iz++)for(let ix=0;ix<=gridSize;ix++)values[n++]=fn(-half+ix*(half*2/gridSize),-half+iz*(half*2/gridSize));return {values,ms:performance.now()-start};}
test('expanded ravine box is exact at every representative whole-world grid vertex, and near the actual wall',()=>{
 const extent=worldGraph.segments.reduce((max,s)=>s.mapPoints.reduce((m,[x,z])=>Math.max(m,Math.abs(x),Math.abs(z)),max),0);
 const half=Math.max(8000,Math.ceil((extent+2000)/1000)*1000),gridSize=700;
 const a=grid(original,half,gridSize),b=grid(candidate,half,gridSize);assert.deepEqual(b.values,a.values);
 for(const p of pineRavineSamples)for(let dx=-220;dx<=220;dx+=17)for(let dz=-220;dz<=220;dz+=17)assert.equal(candidate(p.x+dx,p.z+dz),original(p.x+dx,p.z+dz));
 const active=a.values.filter(v=>v!==0).length;console.log(JSON.stringify({ravineSamples:count,worldSize:half*2,vertices:a.values.length,active,originalMs:Math.round(a.ms),optimizedMs:Math.round(b.ms),bitIdentical:true}));
 assert.ok(active>0,'sample must cover actual ravine');
});
test('exact x and float32-x shoreline cache retains arbitrary and exact grid queries',()=>{
 const src=html.slice(html.indexOf('let worldBootShorelineCache=null;'),html.indexOf('const worldSummitNode')).trim();
 const coast=x=>Math.sin(x/355)*298+1550,farm={shoreline:(x,v)=>v+Math.cos(x/88)*5},pienza={shore:(x,v)=>v+x*.00003};
 const f=new Function('worldCoastline','worldFarmTerrain','pienzaRegion',src+';return {query:worldShorelineZ,setCache:c=>{worldBootShorelineCache=c}};')(coast,farm,pienza);
 const cache=new Map(),orig=new Map();for(let i=0;i<701;i++){const x=-18000+i*(36000/700);for(const q of [x,Math.fround(x)]){orig.set(q,f.query(q));cache.set(q,f.query(q));}}
 f.setCache(cache);for(const [x,v] of orig)assert.equal(f.query(x),v);const query=123.456;assert.equal(f.query(query),pienza.shore(query,farm.shoreline(query,coast(query))));f.setCache(null);assert.equal(f.query(query),pienza.shore(query,farm.shoreline(query,coast(query))));
});
test('color and vertex Float32 buffer assignments match old formulas exactly',()=>{
 const count=1401,old=new Float32Array(count*5),next=new Float32Array(count*5),oldPos=new Float32Array(count*3),nextPos=new Float32Array(count*3),oldUv=new Float32Array(count*2),nextUv=new Float32Array(count*2);
 const gA=new THREE.Color(.8,.95,.7),gB=new THREE.Color(1.3,1.15,.75),white=new THREE.Color(1,1,1),tint=new THREE.Color(1.2,1.08,.82),col=new THREE.Color();
 for(let k=0;k<count;k++){const x=k*17.159-zmag(k),z=k*.739-x*.55,h=123.455+Math.sin(k/9),ny=Math.sin(k*.2),rk=smooth(.86,.66,ny),sn=smooth(800,1200,h)*smooth(.5,.75,ny),mix=smooth(.3,.7,Math.sin(k*.013)*.5+.5),sh=(1-smooth(5,72,Math.abs(18+Math.sin(x/355)*298-z)))*(1-rk);
  oldPos.set([x,h,z],3*k);oldUv.set([x/4,z/4],2*k);nextPos[k*3]=x;nextPos[k*3+1]=h;nextPos[k*3+2]=z;nextUv[k*2]=x/4;nextUv[k*2+1]=z/4;
  col.copy(gA).lerp(gB,mix).lerp(white,rk);col.lerp(new THREE.Color(1.2,1.08,.82),sh);old.set([col.r,col.g,col.b,rk,sn],k*5);
  col.copy(gA).lerp(gB,mix).lerp(white,rk);col.lerp(tint,sh);next[k*5]=col.r;next[k*5+1]=col.g;next[k*5+2]=col.b;next[k*5+3]=rk;next[k*5+4]=sn;
 }
 assert.deepEqual(next,old);assert.deepEqual(nextPos,oldPos);assert.deepEqual(nextUv,oldUv);
 function zmag(k){return Math.sin(k*.337)*14000;}
});
