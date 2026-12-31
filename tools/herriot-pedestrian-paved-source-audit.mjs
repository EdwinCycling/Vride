import * as T from '../assets/vendor/three/0.160.0/build/three.module.js';
import {fitRoadbed} from '../assets/world-roadbed.js';
import {herriotRelief,shapeHerriotRoadHeight} from '../assets/james-herriot-terrain.mjs';
import {herriotCrossingFrames,herriotWaterProtection,buildHerriotWaterTerrain} from '../assets/james-herriot-water.mjs';
import {buildStelvioRoadSupports} from '../assets/stelvio-road-support.js';
import {createScenePlacementProbe} from '../assets/landscape-objects/scene-placement-probe.mjs';
import {ObjectIndex,overlaps} from '../assets/landscape-objects/placement-engine.mjs';
import {herriotPlacementSites,planHerriotLandscape} from '../assets/landscape-objects/herriot-placement.mjs';
import {herriotFieldSites} from '../assets/landscape-objects/herriot-field-sites.mjs';
import {herriotCrossFieldSites} from '../assets/landscape-objects/herriot-cross-field-sites.mjs';
import {herriotFleetMossSites} from '../assets/landscape-objects/herriot-fleet-moss-sites.mjs';
import {herriotPastureBoundarySites} from '../assets/landscape-objects/herriot-pasture-boundary-sites.mjs';
import {createHerriot} from '../assets/landscape-objects/herriot/index.mjs';
import fs from 'node:fs';
import {MARKET_WALK,marketWalkPose,marketWalkSeconds,marketWalkFeet} from '../assets/landscape-objects/herriot/rare-pedestrian-pilot.mjs';
import {residentGait} from '../assets/landscape-objects/herriot/resident-gait.mjs';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {createElevationProfileSampler} from '../assets/world-route-runtime.js';
import {connectStreetFanLevels,pointOnStreetFan,mergeStreetFanPavement} from '../assets/world-junctions.js';
import {makeRoadSamples,makeRoadIndex,roadHalfWidthForKind} from '../assets/world-roadbed.js';
import {createWorldRoadLayout,createWorldRideSurface} from '../assets/ride-surface.js';
import {HERRIOT_PADS,herriotPavingInfluence,herriotFrontageAt,reethFrontageAt} from '../assets/james-herriot-pads.mjs';
import {sourceSampler} from '../assets/landscape-objects/placement-context.mjs';
const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),profiles=new Map(),sampleHeight=(p,m)=>{if(!profiles.has(p))profiles.set(p,createElevationProfileSampler(p));return profiles.get(p)(m)};
const hubs=connectStreetFanLevels(graph,sampleHeight),samples=makeRoadSamples(graph.segments,sampleHeight),physical=samples.filter(p=>p.segmentId.startsWith('herriot-')),roads=makeRoadIndex(samples),at=sourceSampler(physical),edgeMap=new Map(graph.segments.map(e=>[e.id,e])),ids=['herriot-dales-road','herriot-market-road','herriot-askrigg-road','herriot-access','herriot-swaledale','herriot-moor-return'],layouts=new Map(ids.map(id=>[id,createWorldRoadLayout(edgeMap.get(id),sampleHeight)])),aprons=new Map(['herriot-darrowby','herriot-reeth'].map(id=>[id,hubs.get(id)])),clippers=new Map();mergeStreetFanPavement(layouts,aprons,clippers);const surface=createWorldRideSurface(layouts,{clippers,aprons});
const pads=HERRIOT_PADS.filter(p=>['darrowby','darrowby-crossroads','reeth'].includes(p.group));
const width=n=>samples[n?.i]?.roadWidthMeters??2*roadHalfWidthForKind(n?.kind);
function actualOwner(x,z){for(const [id,fan] of aprons)if(Math.hypot(x-fan.x,z-fan.z)<fan.radius*1.6&&pointOnStreetFan(fan,x,z))return {road:true,id,clearance:0,paved:true,weight:1,y:fan.heightAt(x,z)};const n=roads.nearest(x,z,40);let roadClear=n?Math.max(0,n.d-width(n)/2):40;if(n&&n.d<=width(n)/2+.002){const id=samples[n.i].segmentId,e=edgeMap.get(id);if(layouts.has(id)){const a=surface.sample({id,ratio:n.segmentProgressMeters/e.lengthMeters,direction:1},n.side,{}),y=a&&surface.heightAt(a,x,z,a.y);if(Number.isFinite(y))return {road:true,id,clearance:0,paved:true,weight:1,y};}return {road:true,id,clearance:0,paved:false};}const weight=herriotPavingInfluence(x,z,pads);return {road:false,id:n?samples[n.i].segmentId:null,clearance:roadClear,paved:weight>=.55,weight};}
const point=(seg,s,offset)=>{const f=at(seg,s);return {x:f.x-f.tz*offset,z:f.z+f.tx*offset};};
function probeLine(a,b,swept){const dx=b.x-a.x,dz=b.z-a.z,L=Math.hypot(dx,dz),tx=dx/L,tz=dz/L,n=Math.ceil(L/.20);let minWeight=1,roadsSeen=new Set(),maxUnpaved=0,current=0;for(let i=0;i<=n;i++){const t=i/n;for(const o of swept?[-.62,0,.62]:[0]){const x=a.x+dx*t-tz*o,z=a.z+dz*t+tx*o,p=actualOwner(x,z);if(!p.paved){current+=L/n;maxUnpaved=Math.max(maxUnpaved,current);minWeight=Math.min(minWeight,p.weight??0);}else{current=0;minWeight=Math.min(minWeight,p.weight??1);}if(p.road)roadsSeen.add(p.id);}}return {ok:maxUnpaved===0,minWeight,maxUnpaved,roadsSeen:[...roadsSeen],length:L};}
function candidates(seg,s,range=5){const f=at(seg,s),n=roads.nearest(f.x,f.z,30),half=width(n)/2,ends=[[],[]];for(const [ix,side] of [-1,1].entries())for(let along=-range;along<=range;along+=.5)for(let o=half+1.15;o<=half+4.4;o+=.45){const p=point(seg,s+along,side*o),owner=actualOwner(p.x,p.z);if(!owner.road&&owner.clearance>=1.15&&owner.paved)ends[ix].push({...p,along,o:side*o});}const approaches=[-1,1].map(side=>{const out=[];for(let a=-range;a<=range;a+=.5){const p=point(seg,s+a,side*(half+.35));if(actualOwner(p.x,p.z).paved)out.push(a);}return out;});if(approaches.some(a=>!a.length))return {seg,s,endpointCounts:ends.map(a=>a.length),approaches:approaches.map(a=>a.length),reason:"no continuous paved mouth on one side"};let best=null,centerBest=null;for(const a of ends[0].sort((a,b)=>Math.abs(a.o)+Math.abs(a.along)*.2-Math.abs(b.o)-Math.abs(b.along)*.2).slice(0,12))for(const b of ends[1].sort((a,b)=>Math.abs(a.o)+Math.abs(a.along)*.2-Math.abs(b.o)-Math.abs(b.along)*.2).slice(0,12)){if(Math.abs(a.along-b.along)>6)continue;const l=probeLine(a,b,false);if(l.length>17||!l.roadsSeen.length||l.roadsSeen.some(id=>id!==seg))continue;const info={seg,s,a,b,...l};if(!centerBest||info.maxUnpaved<centerBest.maxUnpaved)centerBest=info;if(!l.ok)continue;const swept=probeLine(a,b,true);if(swept.ok&&(!best||swept.length<best.length))best={...info,swept};}return {seg,s,endpointCounts:ends.map(a=>a.length),best,centerBest};}
const scopes=[['herriot-dales-road',179,179],['herriot-dales-road',271,271],['herriot-dales-road',12,60],['herriot-market-road',edgeMap.get('herriot-market-road').lengthMeters-60,edgeMap.get('herriot-market-road').lengthMeters-12],['herriot-askrigg-road',edgeMap.get('herriot-askrigg-road').lengthMeters-60,edgeMap.get('herriot-askrigg-road').lengthMeters-12],['herriot-access',edgeMap.get('herriot-access').lengthMeters-60,edgeMap.get('herriot-access').lengthMeters-12],['herriot-dales-road',1190,1250]];
const reports=[];for(const [seg,a,b] of scopes){for(let s=a;s<=b+.01;s+=a===b?1:4){const r=candidates(seg,s,3);reports.push(r);}}
const manifest=JSON.parse(fs.readFileSync(new URL('../assets/landscape-objects/herriot/manifest.json',import.meta.url))),frames=herriotCrossingFrames(samples),near=(x,z)=>roads.nearest(x,z,60);function roadY(x,z,segment){const n=near(x,z),e=edgeMap.get(segment);if(!n||samples[n.i]?.segmentId!==segment||!e)return NaN;return surface.sample({id:segment,ratio:n.segmentProgressMeters/e.lengthMeters,direction:1},n.side,{})?.y??NaN;}
const natural=(x,z)=>{const raw=herriotRelief(x,z),n=roads.nearest(x,z,110);if(!n)return raw;const t=Math.max(0,Math.min(1,(n.d-18)/92)),k=t*t*(3-2*t);return (n.y-.6)*(1-k)+raw*k;};
const placeSets=[herriotPlacementSites(physical,frames,manifest),herriotFleetMossSites(physical,manifest),herriotFieldSites(physical,manifest),herriotCrossFieldSites(physical,manifest),herriotPastureBoundarySites(physical,manifest)];
const privateSpecs=[];
function fixture(segment,s,step,phase){
 const f=at(segment,s),n=Math.ceil(1100/step)+2,size=n*step,cx=f.x+phase*step,cz=f.z+(.123+phase*.731)*step,origin=-size/2,x0=cx+origin,z0=cz+origin,grid=new Float32Array((n+1)**2);for(let z=0;z<=n;z++)for(let x=0;x<=n;x++)grid[z*(n+1)+x]=natural(x0+x*step,z0+z*step);
 fitRoadbed({heights:grid,gridSize:n,worldSize:size,samples:samples.map(p=>({...p,x:p.x-cx,z:p.z-cz}))});
 const coarseHeightAt=(x,z)=>{const fx=(x-x0)/step,fz=(z-z0)/step,ix=Math.min(n-1,Math.max(0,Math.floor(fx))),iz=Math.min(n-1,Math.max(0,Math.floor(fz))),u=Math.max(0,Math.min(1,fx-ix)),v=Math.max(0,Math.min(1,fz-iz));const a=grid[iz*(n+1)+ix],b=grid[(iz+1)*(n+1)+ix],c=grid[(iz+1)*(n+1)+ix+1],d=grid[iz*(n+1)+ix+1];return u+v<=1?a+(d-a)*u+(b-a)*v:c+(b-c)*(1-u)+(d-c)*(1-v);};
 const rel=p=>Math.hypot(p.x-f.x,p.z-f.z)<260,pads=HERRIOT_PADS.filter(rel),fine=frames.filter(rel),refinements=[];
 const geo=new T.BufferGeometry();for(const [name,size] of [['color',3],['aMix',2],['aShade',1]])geo.setAttribute(name,new T.BufferAttribute(new Float32Array((n+1)**2*size).fill(name==='aMix'?0:1),size));
 const mesh=buildHerriotWaterTerrain({THREE:T,frames:fine,pads,coarseGeometry:geo,coarseGrid:{x0,z0,step,nx:n,nz:n},coarseHeightAt,roadHeightAt:(x,z,y)=>shapeHerriotRoadHeight(x,z,y,roads.nearest,samples),localRefinements:refinements});
 const base=(x,z)=>mesh.heightAt(x,z)??coarseHeightAt(x,z),supports=buildStelvioRoadSupports({samples:physical.filter(p=>Math.hypot(p.x-f.x,p.z-f.z)<450),index:roads,groundHeight:base,dryLandAt:(x,z)=>herriotWaterProtection(frames,x,z,2)<=.03});
 const scene=new T.Scene();for(const support of supports){if(!support.positions.length)continue;const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(support.positions,3));g.setIndex(new T.BufferAttribute(support.indices,1));const m=new T.Mesh(g,new T.MeshBasicMaterial({side:T.DoubleSide}));m.name='Earth and stone road support '+support.segmentId;scene.add(m);}
 const probe=createScenePlacementProbe(T,scene,{areas:[{x:f.x,z:f.z,radius:300}],herriotSupport:true}),walkGround=(x,z)=>{const h=base(x,z);return Math.max(h,probe.supportHeightAt(x,z,h)??h);};
 const env={index:new ObjectIndex(),ground:base,walkGround,water:(x,z)=>herriotWaterProtection(frames,x,z,2)>.03,obstacleAt:(x,z,lo,hi,y)=>probe(x,z,lo,hi,{groundContact:true,groundY:Number.isFinite(y)?y:base(x,z)}),walkMargin:1.5,roadSurfaceY:(x,z,_f,id)=>roadY(x,z,id),roadDistance:(x,z)=>{const n=near(x,z);return n?Math.max(0,n.d-width(n)/2):100}};
 const plans=placeSets.map(sites=>planHerriotLandscape(sites.filter(rel),physical,manifest,env,'autumn')),owners=plans.flatMap(q=>q.items),ownerAllowlist=refinements.map(m=>JSON.stringify([m.segment,m.ownerAnchor])),mouthStationByOwner=Object.fromEntries(refinements.map((m,i)=>[ownerAllowlist[i],m.station]));const privatePaths=[];
 return {env,owners,base,mesh,privatePaths,scene};
}


const kit=createHerriot();
async function mountPaving(t){const roots=[],walkable=t.owners.filter(o=>['yorkshire.1940.drive','yorkshire.1940.setts'].includes(o.assetId));for(const p of walkable){const root=await kit.make(p.assetId,{variant:p.variant,season:p.season,lod:'near',seed:p.seed});root.position.set(p.x,p.y,p.z);root.rotation.y=p.yaw;t.scene.add(root);roots.push(root);}t.scene.updateMatrixWorld(true);const meshes=[];for(const root of roots)root.traverse(o=>{if(o.isMesh)meshes.push(o)});const ray=new T.Raycaster(),down=new T.Vector3(0,-1,0);function groundAt(x,z){const g=t.env.walkGround(x,z);ray.set(new T.Vector3(x,g+.5,z),down);ray.far=1.5;const hit=ray.intersectObjects(meshes,false)[0];if(hit&&hit.point.y>g+.124)return null;return {y:Math.max(g,hit?.point.y??g),panel:!!hit&&hit.point.y>=g-.02};}
 const allowed=o=>o.kind==='herriot'&&walkable.some(p=>Math.abs(p.x-o.x)<.001&&Math.abs(p.z-o.z)<.001&&Math.abs(p.width-o.width)<.001&&Math.abs(p.depth-o.depth)<.001&&o.height<=.151);
 return {...t,groundAt,allowed,walkable:walkable.map(p=>p.objectId)};
}
function pathProof(t,a,b){const dx=b.x-a.x,dz=b.z-a.z,L=Math.hypot(dx,dz),tx=dx/L,tz=dz/L,yaw=Math.atan2(tx,tz),n=Math.ceil(L/.20),r=.65,rows=[];let maxGrade=0,maxCrossfall=0,minClearance=Infinity,minPaved=1,panelSamples=0;
 function pAt(x,z){const own=actualOwner(x,z);if(own.road||own.clearance<.75||t.env.water(x,z))return null;const p=t.groundAt(x,z);if(!p||!(p.panel||own.weight>=.55)||t.env.obstacleAt(x,z,p.y+.08,p.y+1.9,p.y))return null;return {...p,x,z,clearance:own.clearance,weight:own.weight??0};}
 for(let i=0;i<=n;i++){const p=pAt(a.x+dx*i/n,a.z+dz*i/n);if(!p)return {reason:'unverified paved ground/road',i};const box={x:p.x,z:p.z,width:1.3,depth:1.3,yaw},hit=t.env.index.query(box,.10).find(o=>!t.allowed(o)&&overlaps(box,o,.10));if(hit)return {reason:'existing non-paving owner envelope',i,hit};const q=rows.at(-1);if(q){const step=Math.abs(p.y-q.y),g=step/Math.hypot(p.x-q.x,p.z-q.z);maxGrade=Math.max(maxGrade,g);if(step>.10||g>.25)return {reason:'actual step/grade',i,g,step};}for(const u of [-r,0,r])for(const v of [-r,0,r]){if(!u&&!v)continue;const q=pAt(p.x-tz*u+tx*v,p.z+tx*u+tz*v);if(!q)return {reason:'whole footprint not paved or clear',i,u,v};const g=Math.abs(q.y-p.y)/Math.hypot(u,v);if(u&&v===0)maxCrossfall=Math.max(maxCrossfall,g);if(g>.25||maxCrossfall>.22)return {reason:'body ground slope',i,g,maxCrossfall};}minClearance=Math.min(minClearance,p.clearance);minPaved=Math.min(minPaved,p.panel?1:p.weight);panelSamples+=p.panel?1:0;rows.push(p);}
 return {reason:'approved source paved walkway',length:L,maxGrade,maxCrossfall,minClearance,minPaved,panelSamples,rows};}
function sight(t,seg,station,target,dir,distance){const edge=edgeMap.get(seg),s=station-dir*distance;if(s<5||s>edge.lengthMeters-5)return false;const eye=surface.sample({id:seg,ratio:s/edge.lengthMeters,direction:dir},0,{});if(!eye)return false;const tx=target.x-eye.x,tz=target.z-eye.z,n=Math.ceil(Math.hypot(tx,tz));for(let i=1;i<n;i++){const v=i/n,x=eye.x+tx*v,z=eye.z+tz*v,y=eye.y+1.6+(target.y+1.55-eye.y-1.6)*v,road=actualOwner(x,z),h=Math.max(t.base(x,z),road.road&&Number.isFinite(road.y)?road.y:-Infinity);if(h>y-.1||t.owners.some(o=>o.height>.15&&y>o.y-.1&&y<o.y+o.height+.1&&overlaps({x,z,width:.12,depth:.12,yaw:0},{...o,yaw:o.yaw??0},.05)))return false;}return true;}
let gaitFixtures=[];const walkReports=[];for(const [seg,station] of (process.argv.includes('--targeted')?[['herriot-dales-road',271]]:[['herriot-dales-road',179],['herriot-dales-road',271],['herriot-dales-road',1216]])){const f=at(seg,station),fixtures=[];for(const [step,phase] of [[65.21739130434783,.471],[125,.767]])fixtures.push(await mountPaving(fixture(seg,station,step,phase)));if(station===271)gaitFixtures=fixtures;const passes=[],counts={};
 // Actual same-side painted side street (perpendicular) or village frontage (parallel).
 const queries=[];if(station<300)for(let a=6.5;a<=18;a+=.5)for(const len of [4,6,8])for(const along of [-.7,0,.7])queries.push({kind:'side-lane',a:point(seg,station+along,-a),b:point(seg,station+along,-a-len)});for(const side of [-1,1])for(let a=station-12;a<=station+8;a+=1)for(const len of [4,6])for(const offset of [5.8,6.2,6.6])queries.push({kind:'frontage',a:point(seg,a,side*offset),b:point(seg,a+len,side*offset)});
 if(station<300)for(let offset=7;offset<=22;offset+=.5)for(const mid of [-.5,0,.5])for(const len of [4,5,6])queries.push({kind:'side-lane-cross',a:point(seg,station+mid-len/2,-offset),b:point(seg,station+mid+len/2,-offset)});
 for(const q of queries){const results=fixtures.map(t=>pathProof(t,q.a,q.b));if(results.every(r=>r.reason==='approved source paved walkway')){const views=fixtures.map((t,i)=>{const r=results[i],target=r.rows[Math.floor(r.rows.length/2)];return [1,-1].map(dir=>[40,60].map(distance=>sight(t,seg,station,target,dir,distance)));});if(views.every(v=>v.some(d=>d[0]&&d[1])))passes.push({...q,metrics:results.map(({rows,...r})=>r),views,rows:results[0].rows,walkable:fixtures.map(t=>t.walkable)});else counts.sight=(counts.sight??0)+1;}else for(const r of results)counts[r.reason]=(counts[r.reason]??0)+1;}
 walkReports.push({seg,station,counts,passCount:passes.length,passes:passes.slice(0,12),sideLaneCross:passes.filter(p=>p.kind==='side-lane-cross'),sideLaneCrossCount:passes.filter(p=>p.kind==='side-lane-cross').length,priorOwners:fixtures.map(t=>t.owners.map(o=>o.objectId))});}
const market=walkReports.find(r=>r.station===271),selected=market.sideLaneCross.find(p=>Math.abs(p.a.x+15254.809500707664)<.001&&Math.abs(p.a.z+13112.184063726765)<.001);if(!selected)throw Error('Selected physical off-road side crossing no longer passes');
// CPU inspection of the existing resident gait contract: arms are real pivots, legs are static.
const resident=await kit.make('yorkshire.1940.visitor',{variant:1,seed:271,lod:'near',season:'autumn'}),pivots=[];resident.traverse(o=>{if(/(Arm|Leg|Knee|Foot|Shin)/i.test(o.name))pivots.push(o.name);});const gait={pivots,hasLegPivots:pivots.some(n=>/Leg|Knee|Foot|Shin/i.test(n)),hasArmPivots:pivots.some(n=>/ResidentArm_/.test(n)),rigRequired:true};
// Timing source fixture only. No runtime/personal steering/physics writes.
const walkSpeed=1.25,walkSeconds=selected.metrics[0].length/walkSpeed,buffer=2,accelMax=2,window=walkSeconds+buffer;
function canStart({solo=true,clear=true,seen=false,distance=60,speed}){return solo&&clear&&!seen&&Number.isFinite(speed)&&speed>=0&&Number.isFinite(distance)&&distance>=speed*window+.5*accelMax*window**2;}
const timing={walkSpeed,walkSeconds,buffer,accelMax,sourceTriggerDistance:60,maxInitialSpeed:(60-.5*accelMax*window**2)/window,cases:[{speed:4,eligible:canStart({speed:4})},{speed:6,eligible:canStart({speed:6})},{speed:6.5,eligible:canStart({speed:6.5})},{speed:8,eligible:canStart({speed:8})},{speed:4,solo:false,eligible:canStart({speed:4,solo:false})},{speed:4,clear:false,eligible:canStart({speed:4,clear:false})},{speed:4,seen:true,eligible:canStart({speed:4,seen:true})}]};
if(process.argv.includes('--verify')){if(reports.some(r=>r.best)||!selected.metrics.every(m=>m.minClearance>4.2&&m.minPaved>=.99&&m.maxGrade<=.25&&m.maxCrossfall<=.22)||!selected.views.every(v=>v.every(d=>d.every(Boolean)))||!gait.hasArmPivots||gait.hasLegPivots||!timing.cases[0].eligible||!timing.cases[1].eligible||timing.cases.slice(2).some(c=>c.eligible))throw Error('Source proof or gait/timing contract changed');}
const articulated=[];
if(process.argv.includes('--gait'))for(const [fixtureIdx,t] of gaitFixtures.entries())for(const lod of ['near','far']){
 const whole=pathProof(t,MARKET_WALK.a,MARKET_WALK.b);if(whole.reason!=='approved source paved walkway')throw Error('Revised frontage path failed actual body clearance');
 const observer=whole.rows[Math.floor(whole.rows.length/2)];if(![1,-1].every(d=>[40,60].every(m=>sight(t,MARKET_WALK.edge,MARKET_WALK.station,observer,d,m))))throw Error('Revised source sight failed');
 const actor=await kit.make('visitor',{variant:1,articulated:true,lod,seed:271});let phase=0,previous=0,maxError=0,maxRelief=0,maxLift=0,n=0,failed=null;
 for(let j=0;j<=Math.ceil(marketWalkSeconds*50);j++){
  const time=Math.min(marketWalkSeconds,j/50),p=marketWalkPose(time),g=residentGait(p.speed,false);
  phase+=(p.distance-previous)/g.stride;previous=p.distance;
  const surfaceAt=(x,z)=>{const s=actualOwner(x,z),g=t.groundAt(x,z);return !s.road&&s.clearance>3.5&&g&&(g.panel||s.weight>=.99)?g:null;};
  const feet=marketWalkFeet(p,phase,surfaceAt);if(!feet){failed={time,p,reason:'sole relief or paved contact'};break;}
  actor.position.set(p.x,feet.rootY,p.z);actor.rotation.y=p.yaw;actor.userData.update(time,p.distance,p.mode,{speed:p.speed,phase,footY:feet.footY});actor.updateMatrixWorld(true);
  for(const f of feet.feet){const q=actor.getObjectByName('ResidentAnkle_'+f.key).getWorldPosition(new T.Vector3());maxError=Math.max(maxError,Math.abs(q.y-f.targetY));maxRelief=Math.max(maxRelief,f.soleRelief);maxLift=Math.max(maxLift,Math.abs(feet.footY[f.key]));}
  n++;
 }
 const {rows,...body}=whole;articulated.push({fixtureIdx,lod,n,maxError,maxRelief,maxLift,failed,body});
}
await kit.dispose();console.log(JSON.stringify({reports,walkReports,selected,gait,timing,articulated},null,2));
if(articulated.some(v=>v.failed||v.maxError>.004))process.exitCode=1;





