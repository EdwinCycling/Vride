import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {validateBetaPackage} from './beta-route-preview.mjs';
import {loadSimulatedRoute,loadSimulatedRouteRows,validateSimulatedIndex} from './simulated-routes.mjs';
import {SIMULATED_EXTRA_ROUTES,SIMULATED_CLIMB_PARTS,simulatedClimbParts} from './simulated-route-catalogue.mjs';

import {planSimulatedBridges,planSimulatedCutWidths} from './simulated-road-structures.mjs';
import {planSimulatedSea} from './simulated-coast.mjs';
import {makeSimulatedTerrainAppearance} from './simulated-terrain-cut.mjs';

const read=async url=>JSON.parse(await readFile(url,'utf8'));
const sourceRoot=new URL('./beta-route-packages/',import.meta.url);
const simulationRoot=new URL('./simulated-routes/',import.meta.url);
const regions=['coast','sellaronda','france'];
const fetcher=async url=>({ok:true,json:()=>read(url)});
const sources=(await Promise.all(regions.map(async region=>
 validateBetaPackage(await read(new URL(region+'/manifest.json',sourceRoot)),region).routes))).flat();
const index=validateSimulatedIndex(await read(new URL('index.json',simulationRoot)));

test('all 30 source routes have distinct rideable virtual counterparts and retain their HOLD gates',async()=>{
 const rows=await loadSimulatedRouteRows(sources,{fetcher});
 assert.equal(sources.length,30);assert.equal(rows.length,30+SIMULATED_EXTRA_ROUTES.length+simulatedClimbParts(index).length);

 assert.equal(new Set(rows.map(r=>r.id)).size,rows.length);
 assert(sources.every(r=>r.startable===false));
 assert(rows.every(r=>r.startable&&r.originKey==='simulated-route'&&r.profile.length>=2));
 assert(index.routes.every(r=>rows.some(row=>row.id===r.id&&sources.some(source=>source.id===row.sourceId&&(r.geometryRevision?row.mapParts.length===source.mapParts.length-2:source.mapParts===row.mapParts)))));
 await assert.rejects(loadSimulatedRoute('sim-unknown',{fetcher}),/Onbekende/);
 await assert.rejects(loadSimulatedRoute('../private',{fetcher}),/Onbekende/);
});

test('named long climbs have three adjacent, independently rideable parts',async()=>{
 const rows=await loadSimulatedRouteRows(sources,{fetcher});
 for(const part of SIMULATED_CLIMB_PARTS){
  const parent=rows.find(r=>r.id===part.parentId),row=rows.find(r=>r.id===part.id);
  const course=await loadSimulatedRoute(part.id,{fetcher});
  assert(row?.startable&&row.type==='climb'&&row.name.endsWith((part.index+1)+'e stuk'));
  assert(Math.abs(row.distanceMeters-parent.distanceMeters/3)<1e-6);
  assert.equal(course.name,row.name);assert(course.road.length>2);
  if(part.index<2){
   const next=await loadSimulatedRoute(part.parentId+'-part-'+(part.index+2),{fetcher});
   assert(Math.hypot(...course.road.at(-1).map((v,i)=>v-next.road[0][i]))<1e-6);
  }
 }
});

test('all virtual roads have continuous, grounded-data-compatible axes and bounded grades',async()=>{
 for(const entry of index.routes){
  const course=await loadSimulatedRoute(entry.id,{fetcher}),source=sources.find(r=>r.id===entry.sourceId);
  assert(source);assert.equal(course.road.length,entry.count);
  const segments=[],grid=new Map(),cell=80,key=(x,z)=>x+':'+z;
  let end=null;
  for(const part of source.mapParts){
   if(end)assert(Math.hypot(part[0][0]-end[0],part[0][1]-end[1])<=3.01,entry.id+' source gap');
   for(let i=1;i<part.length;i++){
    const [a,b]=[part[i-1],part[i]],s={a,b};segments.push(s);
    for(let x=Math.floor((Math.min(a[0],b[0])-8)/cell);x<=Math.floor((Math.max(a[0],b[0])+8)/cell);x++)
     for(let z=Math.floor((Math.min(a[1],b[1])-8)/cell);z<=Math.floor((Math.max(a[1],b[1])+8)/cell);z++){
      const k=key(x,z);if(!grid.has(k))grid.set(k,[]);grid.get(k).push(s);
     }
   }
   end=part.at(-1);
  }
  const region=await read(new URL(entry.region+'.json',simulationRoot));
  let distance=0;
  for(let i=0;i<course.road.length;i++){
   const [x,y,z]=course.road[i];
   assert([x,y,z].every(Number.isFinite),entry.id+' invalid point');
   assert(Math.abs(x)<course.size/2&&Math.abs(z)<course.size/2,entry.id+' outside terrain');
   const sx=x+region.centerX,sz=z+region.centerZ;
   const nearby=grid.get(key(Math.floor(sx/cell),Math.floor(sz/cell)))??[];
   let deviation=Infinity;
   for(const {a,b} of nearby){
    const dx=b[0]-a[0],dz=b[1]-a[1],t=Math.max(0,Math.min(1,((sx-a[0])*dx+(sz-a[1])*dz)/(dx*dx+dz*dz||1)));
    deviation=Math.min(deviation,Math.hypot(sx-a[0]-t*dx,sz-a[1]-t*dz));
   }
   assert(deviation<6,entry.id+' exceeds source corridor '+deviation);
   if(i){
    const prev=course.road[i-1],run=Math.hypot(x-prev[0],z-prev[2]);
    assert(run>.1&&run<8.2,entry.id+' discontinuity '+run);
    assert(Math.abs(y-prev[1])/run<.18,entry.id+' steep step');
    distance+=run;
   }
  }
  assert(Math.abs(distance/entry.distanceMeters-1)<.005,entry.id+' station drift');
 }
});

test('virtual bridge spans cover high gaps and remain continuous',()=>{
 const points=Array.from({length:15},(_,i)=>({x:i*8,y:i===7?12:0,z:0}));
 const {bridge,gaps}=planSimulatedBridges(points,()=>0);
 assert.equal(gaps[7],12);
 assert(bridge.slice(5,10).every(Boolean));
 assert.equal(bridge[0],0);assert.equal(bridge.at(-1),0);
});

test('cut slopes widen on hills and avoid nearby sections of road',()=>{
 const points=Array.from({length:5},(_,i)=>({x:i*8,y:0,z:0}));
 const rights=points.map(()=>({x:0,z:1}));
 const flat=planSimulatedCutWidths(points,rights,()=>0,()=>null,32);
 assert(flat.left.every(w=>Math.abs(w-4.05)<.001));
 const hill=planSimulatedCutWidths(points,rights,()=>8,()=>null,32);
 assert(hill.left.every(w=>w>10));
 const guarded=planSimulatedCutWidths(points,rights,()=>8,()=>({segmentProgressMeters:1000,d:0}),32);
 assert(guarded.left.every(w=>w<4.2));
});

test('coastal water stays connected to the western sea',()=>{
 const heights=[-2,2,2, -2,2,-2, -2,2,-2];
 const {wet,sand}=planSimulatedSea(heights,3,60);
 assert.deepEqual([...wet],[1,0,0,1,0,0,1,0,0]);
 assert(sand[0]>sand[2]);
});

test('cut appearance follows the same triangles as the surrounding terrain',()=>{
 const attr=(array,itemSize)=>({array:Float32Array.from(array),itemSize});
 const source={attributes:{color:attr([0,0,0,1,1,1,2,2,2,3,3,3],3),
  aMix:attr([0,0,1,1,2,2,3,3],2),aShade:attr([0,1,2,3],1),aSimSand:attr([0,1,2,3],1)}};
 const sample=makeSimulatedTerrainAppearance(source,{x0:0,z0:0,step:1,nx:1,nz:1});
 assert(Math.abs(sample(.2,.3)[0]-.8)<1e-5);
 assert(Math.abs(sample(.8,.7)[0]-2.2)<1e-5);
});
