import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from '../assets/vendor/three/0.160.0/build/three.module.js';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {connectStreetFanLevels,createJunctionDeckClipper,pointOnStreetFan,mergeStreetFanPavement} from '../assets/world-junctions.js?v=19';
import {createElevationProfileSampler,createWorldRouteRuntime} from '../assets/world-route-runtime.js';
import {createWorldRoadLayout,createWorldRideSurface} from '../assets/ride-surface.js';
import {makeRoadSamples,makeRoadIndex,roadHalfWidthForKind} from '../assets/world-roadbed.js';
import {herriotRelief,shapeHerriotRoadHeight} from '../assets/james-herriot-terrain.mjs';
import {HERRIOT_PADS,shapeHerriotPadHeight,herriotPavingInfluence,herriotPadClearance} from '../assets/james-herriot-pads.mjs';
import {buildHerriotWaterTerrain} from '../assets/james-herriot-water.mjs';
import {DARROWBY_JUNCTION} from '../assets/james-herriot-darrowby-junction.mjs';
import {DARROWBY_CROSSROADS_SITES,DARROWBY_CROSSROADS_SURFACE} from '../assets/james-herriot-darrowby-crossroads-plan.mjs';
import {herriotPlacementSites,planHerriotLandscape} from '../assets/landscape-objects/herriot-placement.mjs';
import {ObjectIndex,localPoint,overlaps} from '../assets/landscape-objects/placement-engine.mjs';
import {sourceSampler} from '../assets/landscape-objects/placement-context.mjs';

const manifest=JSON.parse(fs.readFileSync(new URL('../assets/landscape-objects/herriot/manifest.json',import.meta.url)));
const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),node=DARROWBY_JUNCTION.node;
const arms=graph.segments.filter(e=>e.from===node||e.to===node);
const profiles=new Map(graph.segments.filter(e=>e.elevationProfile).map(e=>[e.elevationProfile,createElevationProfileSampler(e.elevationProfile)]));
const hubs=connectStreetFanLevels(graph,(p,m)=>profiles.get(p)?.(m)??0);
const samples=makeRoadSamples(graph.segments,(p,m)=>profiles.get(p)?.(m)??0);
const physical=samples.filter(p=>p.segmentId.startsWith('herriot-')),roads=makeRoadIndex(samples);
const sites=herriotPlacementSites(physical,[],manifest),at=sourceSampler(physical);
const out=(e)=>e.from===node?e.mapPoints:[...e.mapPoints].reverse();
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const angle=(a,b)=>Math.atan2(b[1]-a[1],b[0]-a[0]);
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const bearing=e=>{const p=out(e);return angle(p[0],p.find(q=>distance(q,p[0])>=10));};
const expected={
 'herriot-dales-road':{left:'herriot-askrigg-road',straight:'herriot-market-road',right:'herriot-access'},
 'herriot-askrigg-road':{left:'herriot-market-road',straight:'herriot-access',right:'herriot-dales-road'},
 'herriot-market-road':{left:'herriot-access',straight:'herriot-dales-road',right:'herriot-askrigg-road'},
 'herriot-access':{left:'herriot-dales-road',straight:'herriot-askrigg-road',right:'herriot-market-road'}
};

test('four physical arms have the advertised headings, continuous grades and rideable curves',()=>{
 assert.deepEqual(new Set(arms.map(e=>e.id)),new Set(Object.keys(expected)));
 for(const e of arms){
  const p=out(e);assert.ok(distance(p[0],DARROWBY_JUNCTION.center)<.001,e.id);
  assert.ok(Math.abs(wrap(bearing(e)-DARROWBY_JUNCTION.outwardDegrees[e.id]*Math.PI/180))<.015,e.id);
  let length=0;
  for(let i=1;i<p.length-1;i++){
   const a=p[i-1],b=p[i],c=p[i+1],ab=distance(a,b),bc=distance(b,c);length+=ab;
   if(length>175)break;
   const curvature=Math.abs(wrap(angle(b,c)-angle(a,b)))/((ab+bc)/2);
   assert.ok(curvature<1/25,e.id+' radius '+1/curvature);
  }
  for(let i=1;i<e.elevationProfile.length;i++){
   const [m,a]=e.elevationProfile[i-1],[n,b]=e.elevationProfile[i];
   assert.ok(n>m&&Math.abs(b-a)/(n-m)<=.150001,e.id+' grade');
  }
  assert.ok(Math.abs(e.lengthMeters-e.mapPoints.slice(1).reduce((n,p,i)=>n+distance(p,e.mapPoints[i]),0))<.01,e.id);
 }
});

test('free rides take each real turn from every approach, including reverse travel',()=>{
 for(const incoming of arms)for(const [side,target] of Object.entries(expected[incoming.id])){
  const other=incoming.from===node?incoming.to:incoming.from;
  const direction=incoming.from===other?'forward':'reverse';
  const runtime=createWorldRouteRuntime({graph:{...graph,startSegments:{...graph.startSegments,[other]:incoming.id}},startNodeId:other,direction});
  runtime.advance(incoming.lengthMeters-10);
  const state=runtime.getState();assert.equal(state.segmentId,incoming.id);assert.equal(state.junction.id,node);
  assert.deepEqual(Object.fromEntries(state.junction.choices.map(c=>[c.direction,c.edgeId])),expected[incoming.id]);
  const selected=runtime.selectNextBranch(side,node);assert.equal(selected.edgeId,target);
  const step=runtime.advance(15);assert.equal(step.state.segmentId,target);
  assert.ok(step.events.some(e=>e.type==='junction-choice'&&e.segmentId===target));
  assert.ok(step.state.segmentProgressMeters>0&&step.state.segmentProgressMeters<10);
 }
});

test('the four arms share a single level paved deck with clipped ownership',()=>{
 const hub=hubs.get(node),center=graph.nodes.find(n=>n.id===node);
 assert.ok(hub?.shaped&&pointOnStreetFan(hub,center.x,center.y));
 const clipper=createJunctionDeckClipper(hub);
 assert.ok(Number.isFinite(clipper.height(center.x,center.y)));
 for(const e of arms){
  const atStart=e.from===node;
  for(const d of [0,2,6,10]){
   const y=e.surfaceElevation(atStart?d/e.lengthMeters:1-d/e.lengthMeters);
   assert.ok(Math.abs(y+.12-hub.y)<.001,e.id+' deck');
  }
 }
 const y=hub.y;
 assert.equal(clipper.clip([[center.x-.2,y,center.y-.2],[center.x+.2,y,center.y-.2],[center.x,y,center.y+.2]]).length,0);
});

test('all twelve turn trajectories remain on the physical surface and join smoothly in both directions',()=>{
 const layouts=new Map(arms.map(e=>[e.id,createWorldRoadLayout(e,(p,m)=>profiles.get(p)?.(m)??0)]));
 const clippers=new Map(),aprons=new Map([[node,hubs.get(node)]]);
 mergeStreetFanPavement(layouts,aprons,clippers);
 const surface=createWorldRideSurface(layouts,{clippers,aprons}),curves=new Map();
 for(const incoming of arms)for(const [side,target] of Object.entries(expected[incoming.id])){
  const other=incoming.from===node?incoming.to:incoming.from;
  const runtime=createWorldRouteRuntime({graph:{...graph,startSegments:{...graph.startSegments,[other]:incoming.id}},startNodeId:other,direction:incoming.from===other?'forward':'reverse'});
  runtime.advance(incoming.lengthMeters-20);assert.ok(runtime.selectNextBranch(side,node));
  for(const lane of [-1.2,0,1.2]){
   let previous,previousRef;const points=[];
   for(let delta=-15;delta<=15;delta+=.25){
    const ref=runtime.sampleSurfaceAt(incoming.lengthMeters+delta),p=surface.sample(ref,lane,{});
    assert.ok(p&&Number.isFinite(p.y),`${incoming.id} ${side} ${delta}: surface`);
    if(Math.abs(delta)<13.99)assert.ok(p.junctionTurn,`${incoming.id} ${side} ${delta}: curve left paved surface`);
    if(previous){
     const d=Math.hypot(p.x-previous.x,p.z-previous.z),dy=Math.abs(p.y-previous.y);
     assert.ok(d<.40&&dy<.14,`${incoming.id} ${side} ${delta} lane ${lane}: step ${d},${dy} from ${previousRef.id} to ${ref.id}`);
     assert.ok(p.tx*previous.tx+p.tz*previous.tz>.995,`${incoming.id} ${side} ${delta}: heading jump`);
    }
    if(lane===0&&Math.abs(delta)<=14)points.push([p.x,p.z]);
    previous=p;previousRef=ref;
   }
   if(lane===0)curves.set(incoming.id+'>'+target,points);
  }
 }
 for(const [key,points] of curves){
  const [a,b]=key.split('>'),reverse=curves.get(b+'>'+a);assert.ok(reverse,key);
  for(let i=0;i<points.length;i++)assert.ok(distance(points[i],reverse[reverse.length-1-i])<.025,key+' reverse symmetry');
 }
});

function terrainAt(step){
 const x0=-15300,z0=-13450,nx=Math.ceil(550/step),nz=Math.ceil(550/step),w=nx+1,n=w*(nz+1),height=new Float32Array(n);
 for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++)height[j*w+i]=herriotRelief(x0+i*step,z0+j*step);
 const coarseHeightAt=(x,z)=>{const fx=(x-x0)/step,fz=(z-z0)/step,i=Math.max(0,Math.min(nx-1,Math.floor(fx))),j=Math.max(0,Math.min(nz-1,Math.floor(fz))),u=Math.max(0,Math.min(1,fx-i)),v=Math.max(0,Math.min(1,fz-j)),k=j*w+i,a=height[k],b=height[k+w],c=height[k+w+1],d=height[k+1];return u+v<=1?a+(d-a)*u+(b-a)*v:c+(b-c)*(1-u)+(d-c)*(1-v);};
 const geo=new THREE.BufferGeometry();for(const [name,size] of [['color',3],['aMix',2],['aShade',1]])geo.setAttribute(name,new THREE.BufferAttribute(new Float32Array(n*size).fill(name==='aMix'?0:1),size));
 const pads=HERRIOT_PADS.filter(p=>['darrowby','darrowby-crossroads'].includes(p.group));
 const mesh=buildHerriotWaterTerrain({THREE,frames:[],pads,coarseGeometry:geo,coarseGrid:{x0,z0,step,nx,nz},coarseHeightAt,
   roadHeightAt:(x,z,h)=>shapeHerriotRoadHeight(x,z,h,(x,z,d)=>roads.nearest(x,z,d),samples)});
 return {mesh,ground:(x,z)=>mesh.heightAt(x,z)??coarseHeightAt(x,z)};
}
function environment(ground){return {index:new ObjectIndex(),ground,walkGround:ground,water:()=>false,obstacleAt:()=>false,
 roadDistance:(x,z)=>{const n=roads.nearest(x,z,50);return n?Math.max(0,n.d-(samples[n.i].roadWidthMeters??2*roadHalfWidthForKind(n.kind))/2):100;}};}

test('square, connected frontages, residents and walls survive both triangulated ground resolutions',()=>{
 for(const step of [58,125]){
  const {mesh,ground}=terrainAt(step),env=environment(ground);
  const plan=planHerriotLandscape(sites,physical,manifest,env,'summer');
  const decisions=plan.decisions.filter(d=>d.key.includes('darrowby-crossroads-'));
  assert.equal(decisions.length,DARROWBY_CROSSROADS_SITES.length+4);
  assert.ok(decisions.every(d=>d.ok),`${step}: ${JSON.stringify(decisions.filter(d=>!d.ok))}`);
  const items=plan.items.filter(i=>i.objectId.includes('darrowby-crossroads-'));
  assert.equal(items.length,decisions.length);
  for(const item of items.filter(i=>i.kind==='herriot')){
   const asset=manifest.assets.find(a=>a.id===item.assetId),cx=(asset.min[0]+asset.max[0])/2,cz=(asset.min[2]+asset.max[2])/2;
   for(const u of [-.5,0,.5])for(const v of [-.5,0,.5]){
    const q=localPoint(item,cx+u*asset.size[0],cz+v*asset.size[2]);
    assert.ok(env.roadDistance(q.x,q.z)>=1.49,item.objectId+' road clearance');
    // A birch has one root at its origin. Test its entire crown for road
    // clearance above, and the actual trunk footprint for ground contact.
    const foot=item.assetId==='yorkshire.1940.birch'?localPoint(item,u*.38,v*.38):q;
    assert.ok(Math.abs(ground(foot.x,foot.z)-item.y)<.34,item.objectId+' contact');
   }
  }
  const reserved=env.index.items.filter(i=>i.kind==='herriot');
  for(let i=0;i<reserved.length;i++)for(let j=i+1;j<reserved.length;j++)
   assert.equal(overlaps(reserved[i],reserved[j],.19),false,'overlapping buildings or residents');
  const reverse=planHerriotLandscape([...sites].reverse(),[...physical].reverse(),manifest,environment(ground),'summer');
  assert.deepEqual(plan.items.map(i=>[i.objectId,i.variant]),reverse.items.map(i=>[i.objectId,i.variant]));
  assert.ok(mesh.audit.vertices>0);
 }
});

test('the paved square reaches the real verge and preserves the road and sight triangle',()=>{
 const p=DARROWBY_CROSSROADS_SURFACE;
 for(const v of [-3,0,3])for(const u of [-8,-4,0,4,8]){
  const q=localPoint(p,u,v);assert.ok(herriotPavingInfluence(q.x,q.z)>.9);assert.ok(herriotPadClearance(q.x,q.z,0));
  assert.ok(environment(herriotRelief).roadDistance(q.x,q.z)>1.5);
 }
 const road=at('herriot-market-road',935.6502);
 const d=Math.hypot(road.x-p.x,road.z-p.z);
 for(let m=6;m<d-3.5;m+=.5){const x=p.x+(road.x-p.x)*m/d,z=p.z+(road.z-p.z)*m/d;assert.ok(herriotPavingInfluence(x,z)>.5,'square approach');}
 const buildings=DARROWBY_CROSSROADS_SITES.map(p=>{
  const a=manifest.assets.find(a=>a.id==='yorkshire.1940.'+p.asset);
  const c=localPoint(p,(a.min[0]+a.max[0])/2,(a.min[2]+a.max[2])/2);
  return {...p,...c,width:a.clearance[0],depth:a.clearance[1]};
 });
 for(const incoming of arms)for(const outgoing of arms.filter(e=>e!==incoming)){
  const a=out(incoming),b=out(outgoing),u=a.find(q=>distance(q,a[0])>=15),v=b.find(q=>distance(q,b[0])>=15);
  for(let t=0;t<=1;t+=.05){const point={x:u[0]+(v[0]-u[0])*t,z:u[1]+(v[1]-u[1])*t,yaw:0,width:.4,depth:.4};
   assert.ok(!buildings.some(b=>overlaps(point,b,.1)),'blocked junction sight line');}
 }
});

test('the village uses real catalogue assets, unique anchors and all four streets',()=>{
 const list=DARROWBY_CROSSROADS_SITES;
 assert.equal(new Set(list.map(p=>p.anchor)).size,list.length);
 for(const p of list){
   const a=manifest.assets.find(a=>a.id==='yorkshire.1940.'+p.asset);
   assert.ok(a?.habitat.includes(p.habitat),p.anchor);
 }
 assert.equal(new Set(list.filter(p=>p.role==='decor').map(p=>p.segment)).size,4);
 for(const name of ['van','milkDelivery','conversation','wagon','swaledale','lamb','collie','postbox','carrier','bench','lamp','hedge','birch']){
   assert.ok(list.some(p=>p.asset===name),name);
 }
});
