import fs from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../assets/vendor/three/0.160.0/build/three.module.js';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {createElevationProfileSampler} from '../assets/world-route-runtime.js';
import {makeRoadSamples,makeRoadIndex,fitRoadbed,roadHalfWidthForKind} from '../assets/world-roadbed.js';
import {herriotRelief,shapeHerriotRoadHeight} from '../assets/james-herriot-terrain.mjs';
import {HERRIOT_PADS} from '../assets/james-herriot-pads.mjs';
import {herriotCrossingFrames,herriotWaterProtection,buildHerriotWaterTerrain,beckSection} from '../assets/james-herriot-water.mjs';
import {herriotPlacementSites,planHerriotLandscape} from '../assets/landscape-objects/herriot-placement.mjs';
import {ObjectIndex} from '../assets/landscape-objects/placement-engine.mjs';
import {sourceSampler} from '../assets/landscape-objects/placement-context.mjs';
import {createHerriot} from '../assets/landscape-objects/herriot/index.mjs';
import {createWorldRoadLayout,createWorldRideSurface} from '../assets/ride-surface.js';

const manifest=JSON.parse(fs.readFileSync(new URL('../assets/landscape-objects/herriot/manifest.json',import.meta.url))),g=buildWorldRouteGeometry(WORLD_MAP_GRAPH),roads=g.segments.filter(e=>e.id.startsWith('herriot-')),samplers=new Map();
const h=(p,m)=>{if(!samplers.has(p))samplers.set(p,createElevationProfileSampler(p));return samplers.get(p)(m);};
const samples=makeRoadSamples(roads,h),index=makeRoadIndex(samples),frames=herriotCrossingFrames(samples),frame=frames.find(f=>f.id==='swaledale-beck'),site=herriotPlacementSites(samples,frames,manifest).find(s=>s.anchor===frame.id),at=sourceSampler(samples),span=site.asset.bridge.span,first=at(site.segment,site.station-span/2),last=at(site.segment,site.station+span/2);
const natural=(x,z)=>{const raw=herriotRelief(x,z),n=index.nearest(x,z,110);if(!n)return raw;const t=Math.max(0,Math.min(1,(n.d-18)/92)),k=t*t*(3-2*t);return (n.y-.6)*(1-k)+raw*k;};
function terrain(step,phase){
  const n=Math.ceil(1000/step)+2,size=n*step,cx=frame.x+phase*step,cz=frame.z+(.123+phase*.731)*step,origin=-size/2,x0=cx+origin,z0=cz+origin,grid=new Float32Array((n+1)**2);
  for(let z=0;z<=n;z++)for(let x=0;x<=n;x++)grid[z*(n+1)+x]=natural(x0+x*step,z0+z*step);
  fitRoadbed({heights:grid,gridSize:n,worldSize:size,samples:samples.map(p=>({...p,x:p.x-cx,z:p.z-cz}))});
  const coarseHeightAt=(x,z)=>{const fx=(x-x0)/step,fz=(z-z0)/step,ix=Math.min(n-1,Math.max(0,Math.floor(fx))),iz=Math.min(n-1,Math.max(0,Math.floor(fz))),u=Math.max(0,Math.min(1,fx-ix)),v=Math.max(0,Math.min(1,fz-iz));const a=grid[iz*(n+1)+ix],b=grid[(iz+1)*(n+1)+ix],c=grid[(iz+1)*(n+1)+ix+1],d=grid[iz*(n+1)+ix+1];return u+v<=1?a+(d-a)*u+(b-a)*v:c+(b-c)*(1-u)+(d-c)*(1-v);};
  const coarseGeometry=new THREE.BufferGeometry();for(const [name,size] of [['color',3],['aMix',2],['aShade',1]])coarseGeometry.setAttribute(name,new THREE.BufferAttribute(new Float32Array((n+1)**2*size).fill(name==='aMix'?0:1),size));
  const mesh=buildHerriotWaterTerrain({THREE,frames:[frame],pads:HERRIOT_PADS.filter(p=>p.group==='swale-farm'),coarseGeometry,coarseGrid:{x0,z0,step,nx:n,nz:n},coarseHeightAt,roadHeightAt:(x,z,y)=>shapeHerriotRoadHeight(x,z,y,index.nearest,samples)}),ground=(x,z)=>mesh.heightAt(x,z)??coarseHeightAt(x,z);
  const env={index:new ObjectIndex(),ground,walkGround:ground,water:(x,z)=>herriotWaterProtection(frames,x,z,2)>.03,obstacleAt:()=>false,walkMargin:1.5,roadDistance:(x,z)=>{const n=index.nearest(x,z,50);if(!n)return 100;const a=samples[n.i];return Math.max(0,n.d-(a.roadWidthMeters??2*roadHalfWidthForKind(n.kind))/2);}};
  return {mesh,ground,env};
}

test('short beck banks satisfy the original placement guard over independent terrain phases',()=>{
  assert.equal(span,5.14);assert.equal(site.asset.id,'yorkshire.1940.bridgeBeck');assert.ok(frame.roadWidth<site.asset.bridge.clearWidth);
  assert.ok(Math.abs((last.y-first.y)/span)<.02);
  for(const step of [58,100,125,150,180,220])for(const phase of [.137,.293,.471,.619]){
    const {mesh,ground,env}=terrain(step,phase),gaps=[first,last].map(p=>ground(p.x,p.z)-p.y);
    // Prior 32-subdivision terrain rejected independent phases (some bank
    // gaps below -3m). The existing planner guard remains 1.5m; use a tighter
    // test for actual bank support, rather than weakening approval criteria.
    assert.ok(gaps.every(v=>Number.isFinite(v)&&v>-.7&&v<0),`${step}/${phase} ${gaps}`);
    assert.ok(ground(frame.x,frame.z)<beckSection(frame,0).waterY-.5,'arch channel filled');
    const q=planHerriotLandscape([site],samples,manifest,env,'summer');assert.equal(q.items.length,1,`${step}/${phase} ${JSON.stringify(q.decisions)}`);
    assert.equal(q.items[0].objectId,JSON.stringify([site.segment,site.anchor]));assert.equal(q.items[0].assetId,'yorkshire.1940.bridgeBeck');
    assert.equal(mesh.audit.bankRefinements,1);assert.ok(mesh.audit.vertices<100000,'bounded local fine terrain');
  }
});

test('cell-aligned local terrain patch height agrees with actual terrain triangles through its perimeter',()=>{
  const {mesh,ground}=terrain(220,.471),scene=new THREE.Scene(),material=new THREE.MeshBasicMaterial({side:THREE.DoubleSide});mesh.mount(scene,material);scene.updateMatrixWorld(true);
  const ray=new THREE.Raycaster(),down=new THREE.Vector3(0,-1,0);let max=0;
  for(let dx=-19;dx<=19;dx+=1.13)for(let dz=-19;dz<=19;dz+=1.17){
    const x=frame.x+dx,z=frame.z+dz,y=ground(x,z);ray.set(new THREE.Vector3(x,y+20,z),down);const hit=ray.intersectObjects(scene.children,false)[0];assert.ok(hit,`Terrain seam hole ${dx}/${dz}`);max=Math.max(max,Math.abs(hit.point.y-y));
  }
  assert.ok(max<.025,`Terrain interpolation vs triangles ${max}`);
  for(const mesh of scene.children)mesh.geometry.dispose();material.dispose();
});

test('approved original library bridge carries the real road ribbon in both model detail levels',async()=>{
  const {ground,env}=terrain(220,.471),q=planHerriotLandscape([site],samples,manifest,env,'summer');assert.equal(q.items.length,1);
  const item=q.items[0],edge=roads.find(e=>e.id===item.segment),layout=createWorldRoadLayout(edge,h),surface=createWorldRideSurface(new Map([[edge.id,layout]])),kit=createHerriot();
  try{for(const lod of ['near','far']){
    const model=await kit.make(item.assetId,{variant:item.variant,season:item.season,lod}),root=new THREE.Group();root.add(model);root.position.set(item.x,item.y,item.z);root.rotation.set(0,item.yaw,item.roll,'YXZ');root.updateMatrixWorld(true);
    const ray=new THREE.Raycaster(),down=new THREE.Vector3(0,-1,0);for(const m of [668,669,670,671,672])for(const lane of [-1.1,0,1.1]){
      const p=surface.sample({id:edge.id,ratio:m/edge.lengthMeters,direction:1},lane,{});assert.ok(p);
      ray.set(new THREE.Vector3(p.x,p.y+3,p.z),down);const hit=ray.intersectObject(root,true)[0];assert.ok(hit,`${lod} road position unsupported ${m}/${lane}`);
      const gap=p.y-hit.point.y;assert.ok(gap>=0&&gap<.25,`${lod} deck contact gap ${gap}`);
    }
    // Masonry abutments extend below the reconstructed land banks, while the
    // centre remains water-filled rather than an artificial terrain platform.
    for(const p of [first,last])assert.ok(ground(p.x,p.z)>item.y-1&&ground(p.x,p.z)<item.y+.1);
  }}finally{kit.dispose();}
});
