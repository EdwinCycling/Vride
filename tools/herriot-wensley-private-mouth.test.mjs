import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as T from '../assets/vendor/three/0.160.0/build/three.module.js';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {createElevationProfileSampler} from '../assets/world-route-runtime.js';
import {makeRoadSamples,makeRoadIndex,fitRoadbed,roadHalfWidthForKind} from '../assets/world-roadbed.js';
import {createWorldRoadLayout,createWorldRideSurface} from '../assets/ride-surface.js';
import {herriotRelief,shapeHerriotRoadHeight} from '../assets/james-herriot-terrain.mjs';
import {HERRIOT_PADS} from '../assets/james-herriot-pads.mjs';
import {herriotCrossingFrames,herriotWaterProtection,buildHerriotWaterTerrain} from '../assets/james-herriot-water.mjs';
import {buildStelvioRoadSupports} from '../assets/stelvio-road-support.js';
import {createScenePlacementProbe} from '../assets/landscape-objects/scene-placement-probe.mjs';
import {ObjectIndex} from '../assets/landscape-objects/placement-engine.mjs';
import {herriotPlacementSites,planHerriotLandscape} from '../assets/landscape-objects/herriot-placement.mjs';
import {herriotFieldSites} from '../assets/landscape-objects/herriot-field-sites.mjs';
import {createHerriotPrivateMouth,HERRIOT_WENSLEY_MOUTH} from '../assets/landscape-objects/herriot-private-road-mouth.mjs';
import {planHerriotPrivateRoads} from '../assets/landscape-objects/herriot-private-roads.mjs';
const manifest=JSON.parse(fs.readFileSync(new URL('../assets/landscape-objects/herriot/manifest.json',import.meta.url)));
const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),profiles=new Map(),sampleHeight=(p,m)=>{if(!profiles.has(p))profiles.set(p,createElevationProfileSampler(p));return profiles.get(p)(m)};
const samples=makeRoadSamples(graph.segments,sampleHeight),physical=samples.filter(p=>p.segmentId.startsWith('herriot-')),roads=makeRoadIndex(samples),frames=herriotCrossingFrames(samples);
const segment='herriot-wensleydale',edge=graph.segments.find(e=>e.id===segment),surface=createWorldRideSurface(new Map([[edge.id,createWorldRoadLayout(edge,sampleHeight)]]));
function roadSurfaceY(x,z,_road,id){const n=roads.nearest(x,z,40);if(!n||samples[n.i].segmentId!==id||id!==segment)return NaN;return surface.sample({id,ratio:n.segmentProgressMeters/edge.lengthMeters,direction:1},n.side,{})?.y??NaN;}
const mouth=createHerriotPrivateMouth({samples,pads:HERRIOT_PADS,nearest:roads.nearest,roadSurfaceY,spec:HERRIOT_WENSLEY_MOUTH});
const natural=(x,z)=>{const raw=herriotRelief(x,z),n=roads.nearest(x,z,110);if(!n)return raw;const t=Math.max(0,Math.min(1,(n.d-18)/92)),k=t*t*(3-2*t);return (n.y-.6)*(1-k)+raw*k;};
function terrain(step,phase,enabled){
 const n=Math.ceil(1600/step)+2,size=n*step,cx=mouth.x+phase*step,cz=mouth.z+(.123+phase*.731)*step,origin=-size/2,x0=cx+origin,z0=cz+origin,grid=new Float32Array((n+1)**2);
 for(let z=0;z<=n;z++)for(let x=0;x<=n;x++)grid[z*(n+1)+x]=natural(x0+x*step,z0+z*step);
 fitRoadbed({heights:grid,gridSize:n,worldSize:size,samples:samples.map(p=>({...p,x:p.x-cx,z:p.z-cz}))});
 const coarseHeightAt=(x,z)=>{const fx=(x-x0)/step,fz=(z-z0)/step,ix=Math.min(n-1,Math.max(0,Math.floor(fx))),iz=Math.min(n-1,Math.max(0,Math.floor(fz))),u=Math.max(0,Math.min(1,fx-ix)),v=Math.max(0,Math.min(1,fz-iz));const a=grid[iz*(n+1)+ix],b=grid[(iz+1)*(n+1)+ix],c=grid[iz*(n+1)+ix+1],d=grid[(iz+1)*(n+1)+ix+1];return u+v<=1?a+(d-a)*u+(b-a)*v:c+(b-c)*(1-u)+(d-c)*(1-v);};
 const coarseGeometry=new T.BufferGeometry();for(const [name,size] of [['color',3],['aMix',2],['aShade',1]])coarseGeometry.setAttribute(name,new T.BufferAttribute(new Float32Array((n+1)**2*size).fill(name==='aMix'?0:1),size));
 const mesh=buildHerriotWaterTerrain({THREE:T,frames:[],pads:HERRIOT_PADS.filter(p=>p.group==='wensley-farm'),coarseGeometry,coarseGrid:{x0,z0,step,nx:n,nz:n},coarseHeightAt,roadHeightAt:(x,z,y)=>shapeHerriotRoadHeight(x,z,y,roads.nearest,samples),localRefinements:enabled?[mouth]:[]});
 const base=(x,z)=>mesh.heightAt(x,z)??coarseHeightAt(x,z),supports=buildStelvioRoadSupports({samples:physical.filter(p=>p.segmentId===segment),index:roads,groundHeight:base,dryLandAt:(x,z)=>herriotWaterProtection(frames,x,z,2)<=.03});
 const scene=new T.Scene();for(const support of supports){if(!support.positions.length)continue;const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(support.positions,3));g.setIndex(new T.BufferAttribute(support.indices,1));const m=new T.Mesh(g,new T.MeshBasicMaterial({side:T.DoubleSide}));m.name='Earth and stone road support '+support.segmentId;scene.add(m);}
 const probe=createScenePlacementProbe(T,scene,{areas:[{x:mouth.x,z:mouth.z,radius:150}],herriotSupport:true}),walkGround=(x,z)=>{const h=base(x,z);return Math.max(h,probe.supportHeightAt(x,z,h)??h);};
 const env={index:new ObjectIndex(),ground:base,walkGround,water:(x,z)=>herriotWaterProtection(frames,x,z,2)>.03,obstacleAt:(x,z,lo,hi,y)=>probe(x,z,lo,hi,{groundContact:true,groundY:Number.isFinite(y)?y:base(x,z)}),walkMargin:1.5,roadSurfaceY,roadDistance:(x,z)=>{const n=roads.nearest(x,z,50);if(!n)return 100;const a=samples[n.i];return Math.max(0,n.d-(a.roadWidthMeters??2*roadHalfWidthForKind(n.kind))/2)}};
 return {mesh,base,walkGround,env,scene};
}
const existingSites=herriotPlacementSites(physical,[],manifest).filter(s=>s.segment===segment&&Math.hypot(s.x-mouth.x,s.z-mouth.z)<160),fieldSites=herriotFieldSites(physical,manifest).filter(s=>s.segment===segment&&Math.hypot(s.x-mouth.x,s.z-mouth.z)<160);
function plan(t){const old=planHerriotLandscape(existingSites,physical,manifest,t.env),field=planHerriotLandscape(fieldSites,physical,manifest,t.env);return {items:[...old.items,...field.items],decisions:[...old.decisions,...field.decisions]};}
test('bounded Wensleydale barn mouth local physical candidate',()=>{
 assert.ok(mouth);console.log('mouth',JSON.stringify({x:mouth.x,z:mouth.z,side:mouth.side,skew:mouth.skew}));
 for(const [step,phase] of [[58,.137],[65.21739130434783,.471],[125,.767]]){
  const a=terrain(step,phase,false),b=terrain(step,phase,true),old=plan(a),after=plan(b),oldIndex=structuredClone(b.env.index.items);
  const ownerId=JSON.stringify([segment,mouth.ownerAnchor]),result=planHerriotPrivateRoads({samples:physical,pads:HERRIOT_PADS,owners:after.items,manifest,env:{...b.env,ground:b.walkGround},ownerAllowlist:[ownerId],mouthStationByOwner:{[ownerId]:mouth.station}});
  console.log('candidate',step,JSON.stringify({audit:b.mesh.audit,prior:old.items.map(p=>p.objectId),after:after.items.map(p=>p.objectId),new:result.items.map(p=>[p.ownerId,p.mouthStation,p.length,p.metrics]),decisions:result.decisions}));
  assert.deepEqual(b.env.index.items.slice(0,oldIndex.length),oldIndex);
  assert.deepEqual(old.decisions,after.decisions);assert.deepEqual(a.env.index.items,oldIndex);assert.equal(result.items.length,1,JSON.stringify(result.decisions));assert.equal(result.decisions.length,1);assert.equal(result.decisions[0].ok,true);assert.equal(result.items[0].mouthStation,85);
  for(let i=0;i<old.items.length;i++){const p=old.items[i],q=after.items[i];assert.deepEqual({...p,y:0,points:undefined},{...q,y:0,points:undefined});assert.ok(Math.abs(p.y-q.y)<.0002);if(p.points){assert.equal(p.points.length,q.points.length);for(let j=0;j<p.points.length;j++){assert.equal(p.points[j][0],q.points[j][0]);assert.equal(p.points[j][2],q.points[j][2]);assert.ok(Math.abs(p.points[j][1]-q.points[j][1])<.0002);}}}
  const path=result.items[0];assert.ok(path.metrics.maxMouthLip<=.15&&path.metrics.maxGrade<=.18&&path.metrics.maxCrossfall<=.14&&path.metrics.maxTriangleError<=.015);assert.equal(b.mesh.audit.localRefinements,1);assert.ok(b.mesh.audit.localRefinementVertices<10000);
  const mat=new T.MeshBasicMaterial({side:T.DoubleSide});b.mesh.mount(b.scene,mat);b.scene.updateMatrixWorld(true);const ray=new T.Raycaster(),down=new T.Vector3(0,-1,0);let maxRay=0,minSkin=Infinity,maxLift=0;
  for(const i of [0,1,3,7,12,20,30,40,path.rows.length-1])for(const j of [0,Math.floor(path.rows[0].length/2),path.rows[0].length-1]){const p=path.rows[i][j];ray.set(new T.Vector3(p.x,p.y+5,p.z),down);const hit=ray.intersectObjects(b.scene.children,false)[0];assert.ok(hit,'local surface ray absent');maxRay=Math.max(maxRay,Math.abs(hit.point.y-p.y));}
  for(let m=75;m<=95;m+=.5)for(const lane of [-2.4,-1.2,0,1.2,2.4]){const p=surface.sample({id:segment,ratio:m/edge.lengthMeters,direction:1},lane,{});assert.ok(p);minSkin=Math.min(minSkin,p.y-b.base(p.x,p.z));}
  assert.ok(maxRay<.025,`rendered terrain ray ${maxRay}`);assert.ok(minSkin>=.02,`local terrain intrudes into main road ${minSkin}`);
  console.log('contacts',step,maxRay,minSkin);
  for(let dx=-20;dx<=20;dx+=.5)for(let dz=-20;dz<=20;dz+=.5){const x=mouth.x+dx,z=mouth.z+dz,d=b.base(x,z)-a.base(x,z);assert.ok(d>=-.0001&&d<=mouth.maxLift+.0001,`lift ${dx}/${dz} ${d}`);maxLift=Math.max(maxLift,d);if(Math.hypot(dx,dz)>mouth.radius+1)assert.ok(Math.abs(d)<.0001);}console.log('lift',step,maxLift);for(const mesh of b.scene.children){mesh.geometry.dispose();mesh.material.dispose();}
 }
});
