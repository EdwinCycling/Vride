import fs from 'node:fs';
import * as T from '../assets/vendor/three/0.160.0/build/three.module.js';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {createElevationProfileSampler} from '../assets/world-route-runtime.js';
import {compileWorldCircuit} from '../assets/world-circuits.js';
import {HERRIOT_CIRCUITS} from '../assets/james-herriot-itineraries.mjs';
import {createHerriot} from '../assets/landscape-objects/herriot/index.mjs';
import {COLLIE_PILOT,planCollieRetreat,colliePilotAnchor,applyCollieRetreatFrame} from '../assets/landscape-objects/herriot/collie-retreat.mjs';
import {collieFoot,collieGait} from '../assets/landscape-objects/herriot/collie-gait.mjs';
import {makeRoadSamples,makeRoadIndex,fitRoadbed,roadHalfWidthForKind} from '../assets/world-roadbed.js';
import {createWorldRoadLayout,createWorldRideSurface} from '../assets/ride-surface.js';
import {herriotRelief,shapeHerriotRoadHeight} from '../assets/james-herriot-terrain.mjs';
import {HERRIOT_PADS,herriotPadClearance} from '../assets/james-herriot-pads.mjs';
import {herriotCrossingFrames,herriotWaterProtection,buildHerriotWaterTerrain} from '../assets/james-herriot-water.mjs';
import {buildStelvioRoadSupports} from '../assets/stelvio-road-support.js';
import {createScenePlacementProbe} from '../assets/landscape-objects/scene-placement-probe.mjs';
import {ObjectIndex,overlaps} from '../assets/landscape-objects/placement-engine.mjs';
import {sourceSampler} from '../assets/landscape-objects/placement-context.mjs';
import {herriotPlacementSites,planHerriotLandscape} from '../assets/landscape-objects/herriot-placement.mjs';
import {herriotFieldSites} from '../assets/landscape-objects/herriot-field-sites.mjs';
import {herriotCrossFieldSites} from '../assets/landscape-objects/herriot-cross-field-sites.mjs';
import {herriotPastureBoundarySites,herriotWensleyEnclosureSites} from '../assets/landscape-objects/herriot-pasture-boundary-sites.mjs';
import {herriotFleetMossSites} from '../assets/landscape-objects/herriot-fleet-moss-sites.mjs';
import {createHerriotPrivateMouth,HERRIOT_PRIVATE_MOUTH,HERRIOT_WENSLEY_MOUTH} from '../assets/landscape-objects/herriot-private-road-mouth.mjs';
import {planHerriotPrivateRoads} from '../assets/landscape-objects/herriot-private-roads.mjs';
const manifest=JSON.parse(fs.readFileSync(new URL('../assets/landscape-objects/herriot/manifest.json',import.meta.url))),graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),profiles=new Map(),sampleHeight=(p,m)=>{if(!profiles.has(p))profiles.set(p,createElevationProfileSampler(p));return profiles.get(p)(m)};
const samples=makeRoadSamples(graph.segments,sampleHeight),physical=samples.filter(p=>p.segmentId.startsWith('herriot-')),roads=makeRoadIndex(samples),frames=herriotCrossingFrames(samples),at=sourceSampler(physical),edgeMap=new Map(graph.segments.map(e=>[e.id,e]));
const segments=['herriot-dales-road','herriot-askrigg-road','herriot-wensleydale','herriot-swaledale','herriot-market-road','herriot-upper-dale'],surface=createWorldRideSurface(new Map(segments.map(id=>[id,createWorldRoadLayout(edgeMap.get(id),sampleHeight)])));
const near=(x,z)=>roads.nearest(x,z,60),width=p=>samples[p?.i]?.roadWidthMeters??2*roadHalfWidthForKind(p?.kind);
function roadY(x,z,segment){const n=near(x,z),e=edgeMap.get(segment);if(!n||samples[n.i]?.segmentId!==segment||!e)return NaN;return surface.sample({id:segment,ratio:n.segmentProgressMeters/e.lengthMeters,direction:1},n.side,{})?.y??NaN;}
const natural=(x,z)=>{const raw=herriotRelief(x,z),n=roads.nearest(x,z,110);if(!n)return raw;const t=Math.max(0,Math.min(1,(n.d-18)/92)),k=t*t*(3-2*t);return (n.y-.6)*(1-k)+raw*k;};
const placeSets=[herriotPlacementSites(physical,frames,manifest),herriotFleetMossSites(physical,manifest),herriotFieldSites(physical,manifest),herriotCrossFieldSites(physical,manifest)];
const pastureSites=herriotPastureBoundarySites(physical,manifest),enclosure=herriotWensleyEnclosureSites(physical,manifest);
const privateSpecs=[HERRIOT_PRIVATE_MOUTH,HERRIOT_WENSLEY_MOUTH];
function fixture(segment,s,step,phase){
 const f=at(segment,s),n=Math.ceil(1100/step)+2,size=n*step,cx=f.x+phase*step,cz=f.z+(.123+phase*.731)*step,origin=-size/2,x0=cx+origin,z0=cz+origin,grid=new Float32Array((n+1)**2);for(let z=0;z<=n;z++)for(let x=0;x<=n;x++)grid[z*(n+1)+x]=natural(x0+x*step,z0+z*step);
 fitRoadbed({heights:grid,gridSize:n,worldSize:size,samples:samples.map(p=>({...p,x:p.x-cx,z:p.z-cz}))});
 const coarseHeightAt=(x,z)=>{const fx=(x-x0)/step,fz=(z-z0)/step,ix=Math.min(n-1,Math.max(0,Math.floor(fx))),iz=Math.min(n-1,Math.max(0,Math.floor(fz))),u=Math.max(0,Math.min(1,fx-ix)),v=Math.max(0,Math.min(1,fz-iz));const a=grid[iz*(n+1)+ix],b=grid[(iz+1)*(n+1)+ix],c=grid[(iz+1)*(n+1)+ix+1],d=grid[iz*(n+1)+ix+1];return u+v<=1?a+(d-a)*u+(b-a)*v:c+(b-c)*(1-u)+(d-c)*(1-v);};
 const rel=p=>Math.hypot(p.x-f.x,p.z-f.z)<260,pads=HERRIOT_PADS.filter(rel),fine=frames.filter(rel),refinements=privateSpecs.map(spec=>createHerriotPrivateMouth({samples,pads,nearest:roads.nearest,roadSurfaceY:(x,z,_frame,id)=>roadY(x,z,id),spec})).filter(Boolean);
 const geo=new T.BufferGeometry();for(const [name,size] of [['color',3],['aMix',2],['aShade',1]])geo.setAttribute(name,new T.BufferAttribute(new Float32Array((n+1)**2*size).fill(name==='aMix'?0:1),size));
 const mesh=buildHerriotWaterTerrain({THREE:T,frames:fine,pads,coarseGeometry:geo,coarseGrid:{x0,z0,step,nx:n,nz:n},coarseHeightAt,roadHeightAt:(x,z,y)=>shapeHerriotRoadHeight(x,z,y,roads.nearest,samples),localRefinements:refinements});
 const base=(x,z)=>mesh.heightAt(x,z)??coarseHeightAt(x,z),supports=buildStelvioRoadSupports({samples:physical.filter(p=>Math.hypot(p.x-f.x,p.z-f.z)<450),index:roads,groundHeight:base,dryLandAt:(x,z)=>herriotWaterProtection(frames,x,z,2)<=.03});
 const scene=new T.Scene();for(const support of supports){if(!support.positions.length)continue;const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(support.positions,3));g.setIndex(new T.BufferAttribute(support.indices,1));const m=new T.Mesh(g,new T.MeshBasicMaterial({side:T.DoubleSide}));m.name='Earth and stone road support '+support.segmentId;scene.add(m);}
 const probe=createScenePlacementProbe(T,scene,{areas:[{x:f.x,z:f.z,radius:300}],herriotSupport:true}),walkGround=(x,z)=>{const h=base(x,z);return Math.max(h,probe.supportHeightAt(x,z,h)??h);};
 const env={index:new ObjectIndex(),ground:base,walkGround,water:(x,z)=>herriotWaterProtection(frames,x,z,2)>.03,obstacleAt:(x,z,lo,hi,y)=>probe(x,z,lo,hi,{groundContact:true,groundY:Number.isFinite(y)?y:base(x,z)}),walkMargin:1.5,roadSurfaceY:(x,z,_f,id)=>roadY(x,z,id),roadDistance:(x,z)=>{const n=near(x,z);return n?Math.max(0,n.d-width(n)/2):100}};
 const plans=placeSets.map(sites=>planHerriotLandscape(sites.filter(rel),physical,manifest,env,'autumn')),owners=plans.flatMap(q=>q.items),ownerAllowlist=refinements.map(m=>JSON.stringify([m.segment,m.ownerAnchor])),mouthStationByOwner=Object.fromEntries(refinements.map((m,i)=>[ownerAllowlist[i],m.station]));const privatePaths=ownerAllowlist.length?planHerriotPrivateRoads({samples:physical,pads,owners,manifest,env:{...env,ground:walkGround},ownerAllowlist,mouthStationByOwner}).items:[];
 // Production appends the measured pasture reservations after existing field and private-drive owners.
 const pastures=planHerriotLandscape(pastureSites.filter(s=>s.path.some(rel)),physical,manifest,env,'autumn');
 owners.push(...pastures.items);
 const walls=planHerriotLandscape(enclosure.walls.filter(s=>s.path.some(rel)),physical,manifest,env,'autumn');owners.push(...walls.items);
 if(walls.items.length){const sheep=planHerriotLandscape(enclosure.sheep.filter(rel),physical,manifest,env,'autumn');owners.push(...sheep.items);}
 return {env,owners,base,mesh,privatePaths};
}
function pathAt(f,offset){return {x:f.x-f.tz*offset,z:f.z+f.tx*offset};}
function sight(test,seg,station,target,direction,distance,head){const e=edgeMap.get(seg),s=station-direction*distance;if(s<5||s>e.lengthMeters-5)return false;const eye=surface.sample({id:seg,ratio:s/e.lengthMeters,direction},0,{});if(!eye)return false;const y0=eye.y+1.6,y1=target.y+head;const n=Math.ceil(Math.hypot(target.x-eye.x,target.z-eye.z)/1);for(let i=1;i<n;i++){const t=i/n,x=eye.x+(target.x-eye.x)*t,z=eye.z+(target.z-eye.z)*t,y=y0+(y1-y0)*t;let g=test.base(x,z);const r=near(x,z);if(r&&r.d<=width(r)/2&&samples[r.i]?.segmentId===seg)g=Math.max(g,roadY(x,z,seg));if(!Number.isFinite(g)||g>y-.1||test.owners.some(o=>Number.isFinite(o.height)&&o.height>0&&y>=o.y-.1&&y<=o.y+o.height+.1&&overlaps({x,z,width:.12,depth:.12,yaw:0},{...o,yaw:o.yaw??0},.05)))return false;}return true;}
function measure(test,seg,station,side,kind,startOffset=0){const f=at(seg,station),n=near(f.x,f.z),half=width(n)/2,offsets=kind==='pedestrian'?[-half-2.6,half+2.6]:[side*(half+2.7+startOffset),side*(half+10.7+startOffset)];if(samples[n.i]?.segmentId!==seg)return {reason:'road ownership'};const radius=kind==='pedestrian'?.66:1.25,count=Math.ceil(Math.abs(offsets[1]-offsets[0])/.18),rows=[];let maxGrade=0,minClearance=Infinity,maxCrossfall=0;
 for(let i=0;i<=count;i++){const o=offsets[0]+(offsets[1]-offsets[0])*i/count,p=pathAt(f,o),nr=near(p.x,p.z);if(!nr||samples[nr.i]?.segmentId!==seg)return {reason:'other road'};const on=nr.d<=width(nr)/2,y=on?roadY(p.x,p.z,seg):test.env.walkGround(p.x,p.z),roadClear=Math.max(0,nr.d-width(nr)/2);if(!Number.isFinite(y)||test.env.water(p.x,p.z)||kind==='dog'&&roadClear<radius+1||test.env.obstacleAt(p.x,p.z,y+.08,y+1.6,y))return {reason:'terrain/road/water/support'};
  const box={x:p.x,z:p.z,width:radius*2,depth:radius*2,yaw:0},conflict=test.env.index.conflict(box,.10);if(conflict)return {reason:'owner',conflict};
  const prev=rows.at(-1),d=prev&&Math.hypot(p.x-prev.x,p.z-prev.z);if(prev){maxGrade=Math.max(maxGrade,Math.abs(y-prev.y)/d);if(Math.abs(y-prev.y)>.10||maxGrade>.25)return {reason:'grade/step',maxGrade};}
  for(const s of [-radius,radius]){const xx=p.x+f.tx*s,zz=p.z+f.tz*s,r=near(xx,zz);if(!r||samples[r.i]?.segmentId!==seg)return {reason:'swept other road'};const yy=r.d<=width(r)/2?roadY(xx,zz,seg):test.env.walkGround(xx,zz);if(!Number.isFinite(yy)||test.env.water(xx,zz)||test.env.obstacleAt(xx,zz,yy+.08,yy+1.6,yy))return {reason:'swept terrain/support'};maxCrossfall=Math.max(maxCrossfall,Math.abs(yy-y)/radius);if(maxCrossfall>.22)return {reason:'crossfall',maxCrossfall};}
  if(kind==='dog')for(const tangent of [-radius,0,radius])for(const radial of [-radius,radius]){const xx=p.x+f.tx*tangent-f.tz*radial,zz=p.z+f.tz*tangent+f.tx*radial,r=near(xx,zz);if(!r||samples[r.i]?.segmentId!==seg||r.d-width(r)/2<1)return {reason:'swept road margin'};const yy=test.env.walkGround(xx,zz);if(!Number.isFinite(yy)||test.env.water(xx,zz)||test.env.obstacleAt(xx,zz,yy+.08,yy+.95,yy)||Math.abs(yy-y)/Math.hypot(tangent,radial)>.25)return {reason:'swept corner ground/support'};}
  minClearance=Math.min(minClearance,roadClear);rows.push({...p,y,roadClear});}
 const approach=kind==='pedestrian'?160:70,mid=rows[Math.floor(rows.length/2)];const visible=[1,-1].map(d=>sight(test,seg,station,mid,d,approach,kind==='pedestrian'?1.2:.55));if(!visible.some(Boolean))return {reason:'sight',visible};return {reason:'approved source proxy',path:rows,metrics:{length:Math.abs(offsets[1]-offsets[0]),maxGrade,maxCrossfall,minClearance,approach,visible,half},owners:test.owners.length,nearOwners:test.owners.filter(o=>Math.hypot(o.x-f.x,o.z-f.z)<90).map(o=>o.objectId)};
}
// Optional lane-edge retreat only along a previously accepted existing property access.
// A same-owner access reservation is traversable; all other model/envelope reservations remain solid.
function roadEdgeRetreat(t,spec){
 const seg=spec.segment,s=spec.station,f=at(seg,s),id=JSON.stringify([seg,spec.ownerAnchor]),path=t.privatePaths.find(p=>p.ownerId===id);if(!path)return {reason:'existing measured private path rejected'};
 const a=path.rows[0][Math.floor(path.rows[0].length/2)],b=path.rows.at(-1)[Math.floor(path.rows[0].length/2)],dx=b.x-f.x,dz=b.z-f.z,L=Math.hypot(dx,dz),tx=dx/L,tz=dz/L,yaw=Math.atan2(tx,tz),mouthD=Math.hypot(a.x-f.x,a.z-f.z),n=near(f.x,f.z),half=width(n)/2;
 const start=mouthD-.75,end=mouthD+6.5,num=Math.ceil((end-start)/.18),rows=[];let maxGrade=0,maxStep=0,maxCrossfall=0;
 function groundAt(x,z){const r=near(x,z);if(!r||samples[r.i]?.segmentId!==seg)return null;const on=r.d<=width(r)/2,y=on?roadY(x,z,seg):t.env.walkGround(x,z);if(!Number.isFinite(y)||t.env.water(x,z)||t.env.obstacleAt(x,z,y+.08,y+.95,y))return null;return {x,y,z,clearance:r.d-width(r)/2};}
 for(let i=0;i<=num;i++){const d=start+(end-start)*i/num,p=groundAt(f.x+tx*d,f.z+tz*d);if(!p)return {reason:'physical terrain/scene support',row:i};const q=rows.at(-1);if(q){const step=Math.abs(p.y-q.y),grade=step/Math.hypot(p.x-q.x,p.z-q.z);maxGrade=Math.max(maxGrade,grade);maxStep=Math.max(maxStep,step);if(maxStep>.10||maxGrade>.25)return {reason:'grade/step across true road seam',row:i,maxGrade,maxStep,from:q,to:p};}
  const box={x:p.x,z:p.z,width:1.662,depth:2.636,yaw};const hit=t.env.index.query(box,.1).find(o=>!(o.owner===id&&(o.kind==='herriot-access'||o.kind==='herriot-private-road'))&&overlaps(box,o,.10));if(hit)return {reason:'existing owner envelope',row:i,hit};
  for(const u of [-.831,0,.831])for(const v of [-1.318,0,1.318]){if(!u&&!v)continue;const q=groundAt(p.x-tz*u+tx*v,p.z+tx*u+tz*v);if(!q)return {reason:'swept corner terrain/support',row:i,u,v};const slope=Math.abs(q.y-p.y)/Math.hypot(u,v);if(slope>.25)return {reason:'swept corner grade',row:i,u,v,slope};if(v===0)maxCrossfall=Math.max(maxCrossfall,slope);}
  rows.push(p);
 }
 const sightByDistance=[70,100,130,160].map(distance=>({distance,visible:[1,-1].map(d=>sight(t,seg,s,rows[0],d,distance,.55))}));const clearAt=rows.findIndex(p=>p.clearance>=1.318+.25);return {reason:'approved source proxy',path:rows,metrics:{maxGrade,maxStep,maxCrossfall,clearAt,distanceToClear:clearAt<0?null:(end-start)*clearAt/num,sightByDistance,sourceHalf:half}};
}
if(process.argv.includes('--retreat-ik')){
 const route=compileWorldCircuit(graph,HERRIOT_CIRCUITS.find(x=>x.id===COLLIE_PILOT.routeId)),edge=COLLIE_PILOT.edge,station=COLLIE_PILOT.station,edgeInfo=id=>edgeMap.get(id),anchor=colliePilotAnchor(route,edgeInfo),session={mode:'single',peloton:false,live:false,activity:'free-ride',paused:false};
 const kit=createHerriot();try{
 for(const [gridStep,phase] of [[65.21739130434783,.471],[125,.767]]){
  const t=fixture(edge,1060,gridStep,phase),ground=t.env.walkGround;
  const plan=planCollieRetreat({route,edgeInfo,frameAt:()=>({...at(edge,station),segmentId:edge,roadWidthMeters:2.8*2}),session,ground,roadDistance:t.env.roadDistance,
   ownerAt:(x,z)=>{const n=near(x,z);return n&&samples[n.i]?.segmentId===edge&&n.d>width(n)/2?'terrain:herriot':null;},protectedAt:(x,z)=>t.env.water(x,z)||herriotPadClearance(x,z,0,HERRIOT_PADS),obstacleAt:t.env.obstacleAt,
   conflict:(box,m)=>!!t.env.index.conflict(box,m),viewAt:s=>({lead:anchor-s}),sightClear:(eye,target)=>sight(t,edge,station,target,1,eye.lead,0)});
  if(!plan.ok)throw Error('Current physical collie pilot path: '+plan.reason);
  const actor=await kit.make('collie',{articulated:true,lod:'near',seed:42});let state={},contacts=0,maxContactError=0,minSwing=Infinity,maxPhaseStep=0,maxOffset=0;
  for(let i=0;i<=420;i++){
   const seconds=i*.02,last=state;
   state=applyCollieRetreatFrame({actor,kit,plan,ground,seconds,state});if(!state)throw Error('Measured IK rejected at '+seconds);
   maxPhaseStep=Math.max(maxPhaseStep,state.phase-(last.phase??0));
   maxOffset=Math.max(maxOffset,...Object.values(state.footY).map(Math.abs));
   const g=collieGait(state.speed),axis=new T.Vector3(0,1,0).transformDirection(actor.matrixWorld);
   for(const [j,key] of ['FL','FR','HL','HR'].entries()){
    const paw=actor.getObjectByName('ColliePaw_'+key),p=paw.getWorldPosition(new T.Vector3()),toe=p.clone().addScaledVector(axis,-.025),delta=toe.y-ground(toe.x,toe.z),foot=collieFoot(g,state.phase,j);
    if(!Number.isFinite(delta))throw Error('Toe ground missing');
    if(foot.stance||state.speed===0){contacts++;maxContactError=Math.max(maxContactError,Math.abs(delta));}
    else minSwing=Math.min(minSwing,delta);
   }
  }
  if(!state.done||Math.abs(state.distance-8)>.001||maxContactError>.012||minSwing<-.012)throw Error('Physical toe contact proof exceeds tolerance '+JSON.stringify({maxContactError,minSwing,state}));
  console.log(JSON.stringify({gridStep,phase,route:route.recordKey,anchor,path:plan.length,maxGrade:plan.maxGrade,maxCrossfall:plan.maxCrossfall,minRoadBody:plan.minRoadBody,contacts,maxContactError,minSwing,maxPhaseStep,maxOffset,done:state.done,qualification:'actual authored CPU terrain, not full native scene proof'}));
 }
 }finally{await kit.dispose();}process.exit(0);
}
if(process.argv.includes('--road-edge')){for(const spec of privateSpecs){const fixtures=[[65.21739130434783,.471],[125,.767]].map(([step,phase])=>fixture(spec.segment,spec.station,step,phase));console.log(JSON.stringify({spec,results:fixtures.map(t=>roadEdgeRetreat(t,spec))}));}process.exit(0);}
const allGroups=[{segment:'herriot-dales-road',start:105,end:390,kind:'pedestrian'},{segment:'herriot-dales-road',start:1190,end:1250,kind:'pedestrian'},{segment:'herriot-askrigg-road',start:65,end:145,kind:'pedestrian'},{segment:'herriot-market-road',start:335,end:480,kind:'dog'},{segment:'herriot-wensleydale',start:65,end:185,kind:'dog'},{segment:'herriot-swaledale',start:95,end:210,kind:'dog'},{segment:'herriot-upper-dale',start:1020,end:1100,kind:'dog'}];
const groups=process.argv.includes("--targeted")?[{segment:"herriot-market-road",start:335,end:365,kind:"dog",fixtureCenter:407.5},{segment:"herriot-upper-dale",start:1020,end:1040,kind:"dog",fixtureCenter:1060}]:allGroups;
for(const group of groups){const {segment,start,end,kind}=group,fi=[fixture(segment,group.fixtureCenter??(start+end)/2,65.21739130434783,.471),fixture(segment,group.fixtureCenter??(start+end)/2,125,.767)],out=[],counts={};for(let station=start;station<=end;station+=5){const sides=kind==='pedestrian'?[1]:[1,-1];for(const side of sides)for(const off of kind==='pedestrian'?[0]:[0,2]){const res=fi.map(t=>measure(t,segment,station,side,kind,off));if(res.every(q=>q.reason==='approved source proxy'))out.push({station,side,off,metrics:res.map(q=>q.metrics),nearOwners:res.map(q=>q.nearOwners),path:res[0].path});else for(const r of res)counts[r.reason]=(counts[r.reason]??0)+1;}}const result={group,counts,passed:out.length,results:out};if(process.argv.includes('--verify')){const wanted=segment==='herriot-market-road'?360:segment==='herriot-upper-dale'?1020:null;if(wanted!==null){const candidate=out.find(q=>q.station===wanted&&q.side===1&&q.off===2);if(!candidate||!candidate.metrics.every(m=>m.visible[0]&&(segment!=='herriot-upper-dale'||m.visible[1])))throw Error('Selected physical dog source no longer passes: '+segment);}}console.log(JSON.stringify(result));}
