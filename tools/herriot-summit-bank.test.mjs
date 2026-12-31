import{worldTerrainPatchConfig}from'../assets/world-scenery.js';import{createWorldDetailVisibility}from'../assets/world-detail-visibility.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../assets/vendor/three/0.160.0/build/three.module.js';
import{WORLD_MAP_GRAPH}from'../assets/world-map-graph.js';import{buildWorldRouteGeometry}from'../assets/world-route-geometry.js';import{makeRoadSamples,makeRoadIndex,fitRoadbed}from'../assets/world-roadbed.js';import{createElevationProfileSampler}from'../assets/world-route-runtime.js';import{createWorldRoadLayout,createWorldRideSurface}from'../assets/ride-surface.js';import{HERRIOT_PADS}from'../assets/james-herriot-pads.mjs';import{herriotCrossingFrames,herriotTerrainRegions}from'../assets/james-herriot-water.mjs';import{herriotRelief}from'../assets/james-herriot-terrain.mjs';import{buildHerriotSummitBankTerrain,createHerriotSummitBankSource,withHerriotSummitBankTerrain}from'../assets/james-herriot-summit-bank.mjs';
const geo=buildWorldRouteGeometry(WORLD_MAP_GRAPH),edges=geo.segments.filter(e=>e.id.startsWith('herriot-')),samplers=new Map(),h=(p,m)=>{if(!samplers.has(p))samplers.set(p,createElevationProfileSampler(p));return samplers.get(p)(m)},samples=makeRoadSamples(edges,h),idx=makeRoadIndex(samples),frames=herriotCrossingFrames(samples),source=createHerriotSummitBankSource(samples),pair=edges.filter(e=>e.id.startsWith('herriot-buttertubs-')),surface=createWorldRideSurface(new Map(pair.map(e=>[e.id,createWorldRoadLayout(e,h)])));
function grid(step,phase){const x0=(Math.floor(-18000/step-phase)+phase)*step,z0=(Math.floor(-15700/step-phase)+phase)*step,nx=Math.ceil(3600/step),nz=nx,centerX=x0+nx*step/2,centerZ=z0+nx*step/2,N=(nx+1)**2,heights=new Float32Array(N),natural=(x,z)=>{const raw=herriotRelief(x,z),n=idx.nearest(x,z,110);if(!n)return raw;const t=Math.max(0,Math.min(1,(n.d-18)/92)),k=t*t*(3-2*t);return (n.y-.6)*(1-k)+raw*k;};for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++)heights[j*(nx+1)+i]=natural(x0+i*step,z0+j*step);fitRoadbed({heights,gridSize:nx,worldSize:nx*step,samples:samples.map(p=>({...p,x:p.x-centerX,z:p.z-centerZ}))});const ground=(x,z)=>{let fx=(x-x0)/step,fz=(z-z0)/step,i=Math.min(nx-1,Math.max(0,Math.floor(fx))),j=Math.min(nz-1,Math.max(0,Math.floor(fz))),u=fx-i,v=fz-j,k=j*(nx+1)+i,a=heights[k],b=heights[k+nx+1],c=heights[k+nx+2],d=heights[k+1];return u+v<=1?a+(d-a)*u+(b-a)*v:c+(b-c)*(1-u)+(d-c)*(1-v);};const coarseGeometry=new THREE.BufferGeometry();for(const [name,size] of [['color',3],['aMix',2],['aShade',1]])coarseGeometry.setAttribute(name,new THREE.BufferAttribute(new Float32Array(N*size).fill(.5),size));const cg={x0,z0,step,nx,nz},regions=herriotTerrainRegions(frames,HERRIOT_PADS,cg),protectedHole={contains:(x,z)=>regions.some(r=>x>=r.i0&&x<r.i1&&z>=r.j0&&z<r.j1)};return{cg,ground,coarseGeometry,protectedHole};}

test('real summit source preserves raw relief away from graded roads and is inactive on old South',()=>{
 assert.equal(createHerriotSummitBankSource(samples.filter(p=>p.segmentId!=='herriot-buttertubs-south'||p.segmentProgressMeters<=1245)),null);
 const outside=[-17100,-14700];assert.equal(source.weight(...outside),0);assert.equal(source.ground(...outside),herriotRelief(...outside));
 let maxRelief=0,maxSlope=0;
 for(let z=source.bounds.z0-20;z<=source.bounds.z1+20;z+=2)for(let x=source.bounds.x0-20;x<=source.bounds.x1+20;x+=2){const g=source.ground(x,z),raw=herriotRelief(x,z);maxRelief=Math.max(maxRelief,Math.abs(g-raw));maxSlope=Math.max(maxSlope,Math.abs(source.ground(x+1,z)-g),Math.abs(source.ground(x,z+1)-g));}
 assert.ok(maxRelief<11.3,`Source relief change ${maxRelief}`);assert.ok(maxSlope<1.36,`Local source slope ${maxSlope}`);
});

test('cell-aligned local Buttertubs terrain passes exact road lanes at eight native-like grid phases',()=>{
 let checks=0;
 for(const step of [40,65.2173913043478,95,125])for(const phase of [0,.5]){
  const {cg,ground,coarseGeometry,protectedHole}=grid(step,phase),bank=buildHerriotSummitBankTerrain({THREE,samples,coarseGrid:cg,coarseHeightAt:ground,coarseGeometry,protectedHole});assert.ok(bank,`Missing source terrain at ${step}/${phase}`);
  const a=bank.audit,[i0,i1,j0,j1]=a.cells;assert.ok(a.vertices<125000);assert.ok(a.spacing<=1.8);assert.ok(a.maxSourceChange<11.3);assert.ok(a.maxInteriorReliefChange<11.3);assert.ok(a.maxInteriorSlope<1.45);assert.equal(a.maxPerimeterDelta,0);
  for(let j=j0;j<j1;j++)for(let i=i0;i<i1;i++)assert.equal(protectedHole.contains(i,j),false,'existing historical terrain is not replaced');
  // Shared perimeter is the original triangulated coarse surface. Test exact
  // subdivisions along all four seams, not just corner heights.
  const [x0,x1,z0,z1]=[cg.x0+i0*step,cg.x0+i1*step,cg.z0+j0*step,cg.z0+j1*step];
  for(let k=0;k<=25;k++){const t=k/25,x=x0+(x1-x0)*t,z=z0+(z1-z0)*t;for(const [px,pz] of [[x,z0],[x,z1],[x0,z],[x1,z]]){const hh=bank.heightAt(px,pz);assert.ok(hh!==null&&Math.abs(hh-ground(px,pz))<.001,`Perimeter discontinuity ${px},${pz}`);}}
  for(const e of pair){const north=e.id.endsWith('north'),start=north?2400:0,end=north?e.lengthMeters:900;
   for(let m=start;m<=end;m+=4)for(const lane of [-2.65,-1.35,0,1.35,2.65]){const p=surface.sample({id:e.id,ratio:m/e.lengthMeters,direction:1},lane,{}),y=bank.heightAt(p.x,p.z);assert.notEqual(y,null);const g=p.y-y,old=p.y-ground(p.x,p.z);assert.ok(g>.24,`${e.id} ${m} terrain intersects pavement: ${g}`);
    if(!north||source.weight(p.x,p.z)>.99)assert.ok(g<1.12,`${e.id} ${m} elevated pavement: ${g}`);else assert.ok(g<=Math.max(old,1.12)+.08,`Remote North changed to worse terrain ${m}: ${old} -> ${g}`);checks++;
   }
  }
  if(step===65.2173913043478&&phase===.5){
   for(const [id,m] of [['south',188],['south',199],['south',368],['south',498],['south',561],['south',687],['south',762],['north',2418],['north',2888]]){const e=pair.find(e=>e.id.endsWith(id)),p=surface.sample({id:e.id,ratio:m/e.lengthMeters,direction:1},0,{});assert.ok(p.y-bank.heightAt(p.x,p.z)<1.12,`${id} native witness ${m}`);}
   const pairs=[[[ -16643.011093624624,-14800.587196731512],[-16581.866141387272,-14826.137322499588]], [[-16836.355098471682,-14867.954116729703],[-16861.792842527262,-14908.54410451806]]];
   for(const [p,q] of pairs){let last=null,maxSlope=0,steep=0,run=0,longest=0;const len=Math.hypot(q[0]-p[0],q[1]-p[1]),n=Math.ceil(len);for(let i=0;i<=n;i++){const t=i/n,x=p[0]+(q[0]-p[0])*t,z=p[1]+(q[1]-p[1])*t,y=bank.heightAt(x,z);assert.notEqual(y,null);if(last!==null){const slope=Math.abs(y-last)/(len/n);maxSlope=Math.max(maxSlope,slope);if(slope>1){steep+=len/n;run+=len/n;longest=Math.max(longest,run)}else run=0;}last=y;}console.log("Cross bank",{length:len,maxSlope,steep,longest});assert.ok(maxSlope<1.45,`Inter-road bank slope ${maxSlope}`);assert.ok(longest<12,`Sustained steep artificial bank ${longest}`);}
  }
  // The existing object is still queried first. Old owners, terrain hole and
  // draw calls remain exact; new mesh only covers disjoint coarse cells.
  const untouched={hole:{contains:()=>false},heightAt:()=>null,mount(){},audit:{old:17}},combined=withHerriotSummitBankTerrain(untouched,bank);assert.equal(combined.audit.old,17);assert.equal(combined.heightAt(x0+step/2,z0+step/2),bank.heightAt(x0+step/2,z0+step/2));
  // The moving WORLD mesh is square and may lag up to updateDistance with a
  // snapped center. Suppress through exactly its actual conservative reach;
  // not global or permanent. Existing ticket invalidation stops stale results.
  const cfg=worldTerrainPatchConfig(),r=cfg.halfSize+cfg.snap/2+cfg.updateDistance;
  assert.ok(combined.summitOverlapsDetail(x0-r,z0,cfg));assert.ok(combined.summitOverlapsDetail(x1+r,z1,cfg));assert.equal(combined.summitOverlapsDetail(x1+r+.01,z1,cfg),false);
  assert.equal(combined.summitOverlapsDetail(x0-r-.01,z0,cfg),false);assert.equal(combined.summitOverlapsDetail(x0,z0-r-.01,cfg),false);
  const cut=new THREE.Vector3(),detail=new THREE.Object3D(),visibility=createWorldDetailVisibility(cut,cfg.halfSize-16,cfg.updateDistance),ticket=visibility.ticket();visibility.show(detail,{x:x0-r-1,z:z0});assert.ok(detail.visible);visibility.setSuppressed(combined.summitOverlapsDetail(x0,z0,cfg),detail);assert.equal(detail.visible,false);assert.equal(cut.z,0);assert.equal(visibility.canCommit(ticket),false);visibility.setSuppressed(combined.summitOverlapsDetail(x0-r-1,z0,cfg),detail);assert.ok(visibility.canCommit(visibility.ticket()));
  const scene=new THREE.Scene(),mat=new THREE.MeshBasicMaterial();combined.mount(scene,mat);assert.equal(scene.children.length,1);assert.equal(scene.children[0].userData.placementGround,true);
 }
 assert.ok(checks>14500,`Native-like lane checks ${checks}`);
});
