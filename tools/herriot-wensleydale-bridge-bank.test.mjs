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
const samples=makeRoadSamples(roads,h),index=makeRoadIndex(samples),frames=herriotCrossingFrames(samples),frame=frames.find(f=>f.id==='wensley-beck'),site=herriotPlacementSites(samples,frames,manifest).find(s=>s.anchor===frame.id),at=sourceSampler(samples),span=site.asset.bridge.span,first=at(site.segment,site.station-span/2),last=at(site.segment,site.station+span/2);
const natural=(x,z)=>{const raw=herriotRelief(x,z),n=index.nearest(x,z,110);if(!n)return raw;const t=Math.max(0,Math.min(1,(n.d-18)/92)),k=t*t*(3-2*t);return (n.y-.6)*(1-k)+raw*k;};
function terrain(step,phase){
  const n=Math.ceil(1000/step)+2,size=n*step,cx=frame.x+phase*step,cz=frame.z+(.123+phase*.731)*step,origin=-size/2,x0=cx+origin,z0=cz+origin,grid=new Float32Array((n+1)**2);
  for(let z=0;z<=n;z++)for(let x=0;x<=n;x++)grid[z*(n+1)+x]=natural(x0+x*step,z0+z*step);
  fitRoadbed({heights:grid,gridSize:n,worldSize:size,samples:samples.map(p=>({...p,x:p.x-cx,z:p.z-cz}))});
  const coarseHeightAt=(x,z)=>{const fx=(x-x0)/step,fz=(z-z0)/step,ix=Math.min(n-1,Math.max(0,Math.floor(fx))),iz=Math.min(n-1,Math.max(0,Math.floor(fz))),u=Math.max(0,Math.min(1,fx-ix)),v=Math.max(0,Math.min(1,fz-iz));const a=grid[iz*(n+1)+ix],b=grid[(iz+1)*(n+1)+ix],c=grid[(iz+1)*(n+1)+ix+1],d=grid[iz*(n+1)+ix+1];return u+v<=1?a+(d-a)*u+(b-a)*v:c+(b-c)*(1-u)+(d-c)*(1-v);};
  const coarseGeometry=new THREE.BufferGeometry();for(const [name,size] of [['color',3],['aMix',2],['aShade',1]])coarseGeometry.setAttribute(name,new THREE.BufferAttribute(new Float32Array((n+1)**2*size).fill(name==='aMix'?0:1),size));
  const mesh=buildHerriotWaterTerrain({THREE,frames:[frame],pads:HERRIOT_PADS.filter(p=>p.group==='wensley-farm'),coarseGeometry,coarseGrid:{x0,z0,step,nx:n,nz:n},coarseHeightAt,roadHeightAt:(x,z,y)=>shapeHerriotRoadHeight(x,z,y,index.nearest,samples)}),ground=(x,z)=>mesh.heightAt(x,z)??coarseHeightAt(x,z);
  const env={index:new ObjectIndex(),ground,walkGround:ground,water:(x,z)=>herriotWaterProtection(frames,x,z,2)>.03,obstacleAt:()=>false,walkMargin:1.5,roadDistance:(x,z)=>{const n=index.nearest(x,z,50);if(!n)return 100;const a=samples[n.i];return Math.max(0,n.d-(a.roadWidthMeters??2*roadHalfWidthForKind(n.kind))/2);}};
  return {mesh,ground,env};
}

test('long Wensley river abutments satisfy unchanged placement guard across 24 raster phases',()=>{
  assert.equal(span,20.82);assert.equal(site.asset.id,'yorkshire.1940.bridgeRiver');assert.ok(frame.roadWidth<site.asset.bridge.clearWidth);
  let max=0;
  for(const step of [58,100,125,150,180,220])for(const phase of [.137,.293,.471,.619]){
    const {mesh,ground,env}=terrain(step,phase),gaps=[first,last].map(p=>ground(p.x,p.z)-p.y);
    assert.ok(gaps.every(v=>Number.isFinite(v)&&v>-.85&&v<-.25),`${step}/${phase} ${gaps}`);
    assert.ok(ground(frame.x,frame.z)<beckSection(frame,0).waterY-.5,'arch channel filled');
    const q=planHerriotLandscape([site],samples,manifest,env,'summer');assert.equal(q.items.length,1,`${step}/${phase} ${JSON.stringify(q.decisions)}`);
    assert.equal(q.items[0].objectId,JSON.stringify([site.segment,site.anchor]));assert.equal(q.items[0].assetId,'yorkshire.1940.bridgeRiver');
    assert.equal(mesh.audit.bankRefinements,1);max=Math.max(max,mesh.audit.bankRefinementVertices);
  }
  assert.ok(max<18000,`Extra local refinement vertices ${max}`);
});

test('long beck parent and refined bank triangles support continuous terrain at the local perimeter',()=>{
  const {mesh,ground}=terrain(220,.471),scene=new THREE.Scene(),material=new THREE.MeshBasicMaterial({side:THREE.DoubleSide});mesh.mount(scene,material);scene.updateMatrixWorld(true);
  const ray=new THREE.Raycaster(),down=new THREE.Vector3(0,-1,0);let max=0;
  // Probe four strips crossing the cut-cell perimeter and a coarse grid over the central river.
  const points=[];for(let t=-23;t<=23;t+=2.2)for(const d of [17.25,18.75,20.25,22])points.push([d,t],[-d,t],[t,d],[t,-d]);for(let dx=-10;dx<=10;dx+=3)for(let dz=-10;dz<=10;dz+=3)points.push([dx,dz]);
  for(const [dx,dz] of points){const x=frame.x+dx,z=frame.z+dz,y=ground(x,z);ray.set(new THREE.Vector3(x,y+20,z),down);const hit=ray.intersectObjects(scene.children,false)[0];assert.ok(hit,`Terrain seam hole ${dx}/${dz}`);max=Math.max(max,Math.abs(hit.point.y-y));}
  assert.ok(max<.025,`Terrain interpolation vs triangles ${max}`);
  for(const mesh of scene.children)mesh.geometry.dispose();material.dispose();
});

test('long library bridge actual near/far envelope supports 205 road-ribbon sample rays and has no parapet intersections',async()=>{
  const {ground,env}=terrain(220,.471),q=planHerriotLandscape([site],samples,manifest,env,'summer');assert.equal(q.items.length,1);
  const item=q.items[0],edge=roads.find(e=>e.id===item.segment),layout=createWorldRoadLayout(edge,h),surface=createWorldRideSurface(new Map([[edge.id,layout]])),kit=createHerriot();
  try{for(const lod of ['near','far']){
    const model=await kit.make(item.assetId,{variant:item.variant,season:item.season,lod}),root=new THREE.Group();root.add(model);root.position.set(item.x,item.y,item.z);root.rotation.set(0,item.yaw,item.roll,'YXZ');root.updateMatrixWorld(true);
    const ray=new THREE.Raycaster(),down=new THREE.Vector3(0,-1,0);let n=0;for(let m=410;m<=430;m+=.5)for(const lane of [-2.25,-1.15,0,1.15,2.25]){
      const p=surface.sample({id:edge.id,ratio:m/edge.lengthMeters,direction:1},lane,{});assert.ok(p);
      ray.set(new THREE.Vector3(p.x,p.y+3,p.z),down);const hit=ray.intersectObject(root,true)[0];assert.ok(hit,`${lod} road position unsupported ${m}/${lane}`);
      const gap=p.y-hit.point.y;assert.ok(gap>=.15&&gap<.25,`${lod} deck/parapet gap ${gap}`);n++;
    }assert.equal(n,205);
    for(const p of [first,last])assert.ok(ground(p.x,p.z)>item.y-1&&ground(p.x,p.z)<item.y+.1);
  }}finally{kit.dispose();}
});