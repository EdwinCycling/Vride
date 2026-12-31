import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as T from '../assets/vendor/three/0.160.0/build/three.module.js';
import {createWorldRoadLayout,createWorldRideSurface} from '../assets/ride-surface.js';
import {buildStelvioRoadSupports} from '../assets/stelvio-road-support.js';
import {createScenePlacementProbe} from '../assets/landscape-objects/scene-placement-probe.mjs';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {createElevationProfileSampler} from '../assets/world-route-runtime.js';
import {makeRoadSamples,makeRoadIndex,roadHalfWidthForKind} from '../assets/world-roadbed.js';
import {herriotRelief,shapeHerriotRoadHeight} from '../assets/james-herriot-terrain.mjs';
import {HERRIOT_PADS} from '../assets/james-herriot-pads.mjs';
import {herriotCrossingFrames,herriotWaterProtection,buildHerriotWaterTerrain} from '../assets/james-herriot-water.mjs';
import {ObjectIndex} from '../assets/landscape-objects/placement-engine.mjs';
import {herriotPlacementSites,planHerriotLandscape} from '../assets/landscape-objects/herriot-placement.mjs';
import {planHerriotPrivateRoads,mountHerriotPrivateRoads} from '../assets/landscape-objects/herriot-private-roads.mjs';
const manifest=JSON.parse(fs.readFileSync(new URL('../assets/landscape-objects/herriot/manifest.json',import.meta.url)));
const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),profiles=new Map(),sampleHeight=(p,m)=>{if(!profiles.has(p))profiles.set(p,createElevationProfileSampler(p));return profiles.get(p)(m)};
const samples=makeRoadSamples(graph.segments,sampleHeight),physical=samples.filter(p=>p.segmentId.startsWith('herriot-')),roads=makeRoadIndex(samples),frames=herriotCrossingFrames(samples);
const edgeMap=new Map(graph.segments.filter(e=>['herriot-market-road','herriot-upper-dale','herriot-dales-road'].includes(e.id)).map(e=>[e.id,e])),surface=createWorldRideSurface(new Map([...edgeMap].map(([id,e])=>[id,createWorldRoadLayout(e,sampleHeight)])));
const targetGroups=['market-farmyard','upper-manor','darrowby'];
const selected=HERRIOT_PADS.filter(p=>targetGroups.includes(p.group));
function terrain(step){
 // Authored source relief grid and production fine-pad triangulation,
 // restricted to a bounded rectangle covering the real source sites. This is a CPU proxy, not the native full terrain.
 const nx=Math.ceil(1900/step),nz=Math.ceil(3200/step),w=nx+1,x0=-15600,z0=-15900,n=w*(nz+1),height=new Float32Array(n);
 for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++)height[j*w+i]=herriotRelief(x0+i*step,z0+j*step);
 const coarseHeightAt=(x,z)=>{const fx=(x-x0)/step,fz=(z-z0)/step,i=Math.max(0,Math.min(nx-1,Math.floor(fx))),j=Math.max(0,Math.min(nz-1,Math.floor(fz))),u=Math.max(0,Math.min(1,fx-i)),v=Math.max(0,Math.min(1,fz-j)),k=j*w+i,a=height[k],b=height[k+w],c=height[k+w+1],d=height[k+1];return u+v<=1?a+(d-a)*u+(b-a)*v:c+(b-c)*(1-u)+(d-c)*(1-v);};
 const geo=new T.BufferGeometry();for(const [name,size] of [['color',3],['aMix',2],['aShade',1]])geo.setAttribute(name,new T.BufferAttribute(new Float32Array(n*size).fill(name==='aMix'?0:1),size));
 const mesh=buildHerriotWaterTerrain({THREE:T,frames:[],pads:selected,coarseGeometry:geo,coarseGrid:{x0,z0,step,nx,nz},coarseHeightAt,roadHeightAt:(x,z,h)=>shapeHerriotRoadHeight(x,z,h,(x,z,d)=>roads.nearest(x,z,d),samples)});
 const base=(x,z)=>mesh.heightAt(x,z)??coarseHeightAt(x,z),supports=buildStelvioRoadSupports({samples:physical.filter(p=>edgeMap.has(p.segmentId)),index:roads,groundHeight:base,dryLandAt:(x,z)=>herriotWaterProtection(frames,x,z,2)<=.03});
 const scene=new T.Scene();for(const support of supports){if(!support.positions.length)continue;const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(support.positions,3));g.setIndex(new T.BufferAttribute(support.indices,1));const m=new T.Mesh(g,new T.MeshBasicMaterial({side:T.DoubleSide}));m.name='Earth and stone road support '+support.segmentId;scene.add(m);}
 const probe=createScenePlacementProbe(T,scene,{areas:selected.map(p=>({x:p.x,z:p.z,radius:100})),herriotSupport:true});
 return (x,z)=>{const h=base(x,z);return Math.max(h,probe.supportHeightAt(x,z,h)??h);};
}
function environment(ground){return {index:new ObjectIndex(),ground,walkGround:ground,water:(x,z)=>herriotWaterProtection(frames,x,z,2)>.03,obstacleAt:()=>false,walkMargin:1.5,roadSurfaceY:(x,z,_road,segment)=>{const n=roads.nearest(x,z,40),e=edgeMap.get(segment);if(!n||!e||samples[n.i].segmentId!==segment)return NaN;return surface.sample({id:segment,ratio:n.segmentProgressMeters/e.lengthMeters,direction:1},n.side,{})?.y??NaN},roadDistance:(x,z)=>{const n=roads.nearest(x,z,50);if(!n)return 100;const a=samples[n.i];return Math.max(0,n.d-(a.roadWidthMeters??2*roadHalfWidthForKind(n.kind))/2)}}}
const existingSites=herriotPlacementSites(physical,[],manifest).filter(s=>['herriot-market-road','herriot-upper-dale','herriot-dales-road'].includes(s.segment)&&!(s.segment==='herriot-dales-road'&&s.station>520));
test('measured existing farm/hall access source and fail closed at actual geometry',()=>{
 for(const step of [58,125]){
  const e=environment(terrain(step)),old=planHerriotLandscape(existingSites,physical,manifest,e),before=structuredClone(e.index.items);
  const result=planHerriotPrivateRoads({samples:physical,pads:HERRIOT_PADS,owners:old.items,manifest,env:e});
  console.log('side roads',step,JSON.stringify(result.decisions.map(d=>[d.ownerId,d.reason,d.evidence?.alternatives?.map(a=>[a.delta,a.reason,a.evidence?.lip??a.evidence?.grade]) ])));
  assert.deepEqual(e.index.items.slice(0,before.length),before);assert.equal(result.items.length,0,'No historically measured connected entrance may be mounted when a physical mouth/grade fails.');assert.ok(result.decisions.every(d=>!d.ok&&['unverified road mouth / grade lip','longitudinal grade'].includes(d.reason)));
  for(const p of result.items){assert.ok(p.visualOnly&&p.length>4);assert.ok(p.rows.flat().every(v=>Math.abs(v.y-e.ground(v.x,v.z))<1e-8));assert.ok(p.rows[0].every(v=>e.roadDistance(v.x,v.z)>=.024&&e.roadDistance(v.x,v.z)<.09));}
 }
});
test('missing physical data or absent approved owner rejects without changing reservations',()=>{
 const e=environment(()=>0),before=e.index.items.length;const result=planHerriotPrivateRoads({samples:physical,pads:HERRIOT_PADS,owners:[],manifest,env:e});assert.equal(result.items.length,0);assert.equal(e.index.items.length,before);
 assert.equal(planHerriotPrivateRoads({samples:physical,pads:HERRIOT_PADS,owners:[],manifest,env:{}}).items.length,0);
});
test('visual mesh is ground-following, disposable, and explicitly not a graph/physics object',()=>{
 const scene=new T.Scene(),p={id:'pilot',ownerId:'owner',length:1,visualOnly:true,rows:[[{x:0,y:1,z:0},{x:1,y:1,z:0}],[{x:0,y:1.1,z:1},{x:1,y:1.1,z:1}]]},m=mountHerriotPrivateRoads(T,scene,[p]);
 assert.equal(m.group.children.length,1);const o=m.group.children[0];assert.equal(o.userData.visualOnly,true);assert.equal(o.geometry.index.count,6);assert.ok(Math.abs(o.geometry.attributes.position.getY(0)-1.018)<1e-6);m.dispose();assert.equal(scene.children.length,0);
});

test('synthetic contract only: safe strip reserves full envelope and other owners fail closed',()=>{
 const segment='herriot-market-road',anchor='market-yard-farmhouse',ownerId=JSON.stringify([segment,anchor]);
 const sample=[{segmentId:segment,segmentProgressMeters:410,x:0,y:0,z:-10,tx:0,tz:1},{segmentId:segment,segmentProgressMeters:430,x:0,y:0,z:10,tx:0,tz:1}];
 const owner={objectId:ownerId,assetId:'yorkshire.1940.farmhouse',kind:'herriot',station:420,x:18,y:0,z:0,yaw:-Math.PI/2};
 const pads=[{anchor,segment,access:{x:0,y:0,z:0}}],index=new ObjectIndex(),env={index,ground:()=>0,roadSurfaceY:()=>0,water:()=>false,obstacleAt:()=>false,roadDistance:x=>Math.max(0,Math.abs(x)-2.3)};
 const own=index.reserve({x:7,z:0,yaw:Math.PI/2,width:2.1,depth:9,kind:'herriot-access',owner:ownerId});
 const args={samples:sample,pads,owners:[owner],manifest,env},result=planHerriotPrivateRoads(args);assert.equal(result.items.length,1,JSON.stringify(result.decisions));assert.deepEqual(index.items[0],own);assert.ok(result.items[0].metrics.maxMouthLip===0);
 const block=new ObjectIndex();block.reserve({...own,owner:'different-owner'});const rejected=planHerriotPrivateRoads({...args,env:{...env,index:block}});assert.equal(rejected.items.length,0);assert.equal(block.items.length,1);
 for(const change of [{water:()=>true},{obstacleAt:()=>true},{ground:x=>x*.5},{roadSurfaceY:()=>.18}]){const e={...env,...change,index:new ObjectIndex()};assert.equal(planHerriotPrivateRoads({...args,env:e}).items.length,0);assert.equal(e.index.items.length,0);}
});
